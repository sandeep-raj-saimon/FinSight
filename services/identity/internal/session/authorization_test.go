package session

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/sandeep-raj-saimon/FinSight/services/identity/internal/authn"
)

type lookupFunc func(context.Context, string, string) (Session, error)

func (f lookupFunc) Lookup(ctx context.Context, issuer, subject string) (Session, error) {
	return f(ctx, issuer, subject)
}

func TestWorkspaceAuthorizationScopesResources(t *testing.T) {
	const issuer = "synthetic-issuer"
	const scope = "read:documents"
	workspaces := map[string]Session{
		"synthetic-first-subject":  {User: User{ID: "synthetic-first-user"}, Workspace: Workspace{ID: "synthetic-first-workspace", Kind: "personal", Role: "owner"}},
		"synthetic-second-subject": {User: User{ID: "synthetic-second-user"}, Workspace: Workspace{ID: "synthetic-second-workspace", Kind: "personal", Role: "owner"}},
	}
	validated := validatorFunc(func(_ context.Context, raw string) (authn.Principal, error) {
		switch raw {
		case "synthetic-first-token":
			return authn.Principal{Issuer: issuer, Subject: "synthetic-first-subject", Scopes: map[string]bool{scope: true}}, nil
		case "synthetic-second-token":
			return authn.Principal{Issuer: issuer, Subject: "synthetic-second-subject", Scopes: map[string]bool{scope: true}}, nil
		case "synthetic-no-scope-token":
			return authn.Principal{Issuer: issuer, Subject: "synthetic-first-subject"}, nil
		default:
			return authn.Principal{}, authn.ErrInvalidToken
		}
	})
	lookups := 0
	lookup := lookupFunc(func(_ context.Context, tokenIssuer, subject string) (Session, error) {
		lookups++
		if tokenIssuer != issuer {
			return Session{}, errors.New("synthetic incorrect issuer")
		}
		if workspace, ok := workspaces[subject]; ok {
			return workspace, nil
		}
		return Session{}, ErrAccessDenied
	})
	authorization := NewAuthorization(validated, lookup)
	var logs bytes.Buffer
	authorization.logger = slog.New(slog.NewJSONHandler(&logs, nil))
	resources := map[string]map[string]string{
		"synthetic-first-workspace":  {"synthetic-first-resource": "synthetic-first-content"},
		"synthetic-second-workspace": {"synthetic-second-resource": "synthetic-second-content"},
	}
	mux := http.NewServeMux()
	mux.Handle("GET /documents/{id}", authorization.RequireWorkspace(scope, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		workspace, ok := WorkspaceFromContext(r.Context())
		if !ok || workspace.Workspace.Role != "owner" {
			t.Fatal("handler did not receive the server-resolved workspace and role")
		}
		resource, ok := resources[workspace.Workspace.ID][r.PathValue("id")]
		if !ok {
			authorization.ResourceNotFound(w)
			return
		}
		writeJSON(w, http.StatusOK, resource)
	})))
	if _, ok := WorkspaceFromContext(context.Background()); ok {
		t.Fatal("workspace context appeared without authorization")
	}

	type result struct {
		code      int
		body      string
		requestID string
	}
	request := func(token, resource string) result {
		t.Helper()
		req := httptest.NewRequest(http.MethodGet, "/documents/"+resource+"?tenant=synthetic-untrusted-query", nil)
		req.Header.Set("Authorization", "Bearer "+token)
		req.Header.Set("X-Tenant-ID", "synthetic-second-workspace")
		req.Header.Set("X-User-ID", "synthetic-second-user")
		req.Header.Set("X-Role", "synthetic-untrusted-role")
		req.Header.Set("X-Request-ID", "synthetic-untrusted-request-id")
		res := httptest.NewRecorder()
		mux.ServeHTTP(res, req)
		if res.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("response is cacheable")
		}
		return result{res.Code, res.Body.String(), res.Header().Get("X-Request-ID")}
	}

	first := request("synthetic-first-token", "synthetic-first-resource")
	second := request("synthetic-second-token", "synthetic-second-resource")
	if first.code != http.StatusOK || second.code != http.StatusOK ||
		!strings.Contains(first.body, "synthetic-first-content") || !strings.Contains(second.body, "synthetic-second-content") {
		t.Fatal("the workspace owner could not access its resource")
	}
	foreign := request("synthetic-first-token", "synthetic-second-resource")
	missing := request("synthetic-first-token", "synthetic-missing-resource")
	if foreign.code != http.StatusNotFound || missing.code != http.StatusNotFound || foreign.body != missing.body {
		t.Fatal("the response distinguishes cross-tenant access from a nonexistent resource")
	}
	delete(workspaces, "synthetic-first-subject")
	revoked := request("synthetic-first-token", "synthetic-first-resource")
	noScope := request("synthetic-no-scope-token", "synthetic-first-resource")
	if revoked.code != http.StatusForbidden || !strings.Contains(revoked.body, "ACCESS_DENIED") ||
		noScope.code != http.StatusForbidden || !strings.Contains(noScope.body, "INSUFFICIENT_SCOPE") {
		t.Fatal("the revoked membership or missing scope was accepted")
	}
	if lookups != 5 {
		t.Fatalf("workspace lookups = %d, want one per scope-authorized request", lookups)
	}

	logText := logs.String()
	if strings.Contains(logText, "synthetic-") {
		t.Fatal("authorization logs contain request or resource data")
	}
	decoder := json.NewDecoder(&logs)
	for _, expected := range []struct {
		response       result
		classification string
	}{
		{foreign, "resource_not_found"},
		{missing, "resource_not_found"},
		{revoked, "workspace_access_denied"},
		{noScope, "insufficient_scope"},
	} {
		var event struct {
			Classification string `json:"classification"`
			RequestID      string `json:"request_id"`
		}
		if err := decoder.Decode(&event); err != nil || len(event.RequestID) < 16 ||
			event.RequestID != expected.response.requestID || event.Classification != expected.classification {
			t.Fatal("authorization failure did not have the expected safe classification and correlation ID")
		}
	}
	if foreign.requestID == missing.requestID {
		t.Fatal("different requests received the same correlation ID")
	}
}
