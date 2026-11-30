package session

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/sandeep-raj-saimon/FinSight/services/identity/internal/authn"
)

type validatorFunc func(context.Context, string) (authn.Principal, error)

func (f validatorFunc) Validate(ctx context.Context, raw string) (authn.Principal, error) {
	return f(ctx, raw)
}

type stubStore struct {
	calls             int
	err               error
	bootstrapExisting bool
}

func (s *stubStore) Lookup(_ context.Context, issuer, subject string) (Session, error) {
	s.calls++
	if issuer != "issuer" || subject != "verified-user" {
		return Session{}, errors.New("unexpected identity")
	}
	return Session{User: User{ID: "user-id"}, Workspace: Workspace{ID: "workspace-id", Kind: "personal", Role: "owner"}}, s.err
}

func (s *stubStore) Bootstrap(ctx context.Context, issuer, subject string) (Session, bool, error) {
	result, err := s.Lookup(ctx, issuer, subject)
	return result, !s.bootstrapExisting, err
}

func TestSessionResponses(t *testing.T) {
	for _, test := range []struct {
		name, method, path, authorization, body, scope, code, challenge string
		validateErr, storeErr                                           error
		status, storeCalls                                              int
		bootstrapExisting                                               bool
	}{
		{name: "missing", method: "GET", path: "/api/v1/session", status: 401, code: "UNAUTHENTICATED", challenge: "Bearer"},
		{name: "invalid", method: "GET", path: "/api/v1/session", authorization: "Bearer bad", validateErr: authn.ErrInvalidToken, status: 401, code: "UNAUTHENTICATED", challenge: `Bearer error="invalid_token"`},
		{name: "failed verification", method: "GET", path: "/api/v1/session", authorization: "Bearer token", validateErr: authn.ErrUnavailable, status: 503, code: "SERVICE_UNAVAILABLE"},
		{name: "write scope required", method: "POST", path: "/api/v1/session/bootstrap", authorization: "Bearer token", scope: "read:session", status: 403, code: "INSUFFICIENT_SCOPE", challenge: `Bearer error="insufficient_scope"`},
		{name: "scope checked before body", method: "POST", path: "/api/v1/session/bootstrap", authorization: "Bearer token", scope: "read:session", body: "{}", status: 403, code: "INSUFFICIENT_SCOPE", challenge: `Bearer error="insufficient_scope"`},
		{name: "body rejected", method: "POST", path: "/api/v1/session/bootstrap", authorization: "Bearer token", scope: "write:session", body: "{}", status: 400, code: "INVALID_REQUEST"},
		{name: "create", method: "POST", path: "/api/v1/session/bootstrap", authorization: "Bearer token", scope: "write:session", status: 201, storeCalls: 1},
		{name: "repeat bootstrap", method: "POST", path: "/api/v1/session/bootstrap", authorization: "Bearer token", scope: "write:session", bootstrapExisting: true, status: 200, storeCalls: 1},
		{name: "lookup", method: "GET", path: "/api/v1/session", authorization: "Bearer token", scope: "read:session", status: 200, storeCalls: 1},
		{name: "unprovisioned", method: "GET", path: "/api/v1/session", authorization: "Bearer token", scope: "read:session", storeErr: ErrNotProvisioned, status: 409, code: "SESSION_NOT_PROVISIONED", storeCalls: 1},
		{name: "denied", method: "GET", path: "/api/v1/session", authorization: "Bearer token", scope: "read:session", storeErr: ErrAccessDenied, status: 403, code: "ACCESS_DENIED", storeCalls: 1},
		{name: "unavailable", method: "GET", path: "/api/v1/session", authorization: "Bearer token", scope: "read:session", storeErr: errors.New("synthetic internal detail"), status: 503, code: "SERVICE_UNAVAILABLE", storeCalls: 1},
	} {
		t.Run(test.name, func(t *testing.T) {
			store := &stubStore{err: test.storeErr, bootstrapExisting: test.bootstrapExisting}
			auth := validatorFunc(func(_ context.Context, _ string) (authn.Principal, error) {
				return authn.Principal{Issuer: "issuer", Subject: "verified-user", Scopes: map[string]bool{test.scope: true}}, test.validateErr
			})
			request := httptest.NewRequest(test.method, test.path+"?tenant=untrusted", strings.NewReader(test.body))
			request.Header.Set("X-Tenant-ID", "untrusted-workspace")
			if test.authorization != "" {
				request.Header.Set("Authorization", test.authorization)
			}
			result := httptest.NewRecorder()
			Handler(auth, store).ServeHTTP(result, request)
			if result.Code != test.status || store.calls != test.storeCalls {
				t.Fatalf("status %d and %d calls, want %d and %d calls", result.Code, store.calls, test.status, test.storeCalls)
			}
			if result.Header().Get("Cache-Control") != "no-store" || result.Header().Get("WWW-Authenticate") != test.challenge {
				t.Fatalf("unexpected security headers: %v", result.Header())
			}
			if result.Code == http.StatusCreated && result.Header().Get("Location") != "/api/v1/session" {
				t.Fatal("missing session location")
			}
			if result.Code != http.StatusCreated && result.Header().Get("Location") != "" {
				t.Fatal("session location appeared outside first bootstrap")
			}
			body := result.Body.String()
			if test.code != "" {
				if !strings.Contains(body, test.code) || strings.Contains(body, "workspace-id") || strings.Contains(body, "synthetic internal detail") {
					t.Fatalf("unexpected error body: %s", body)
				}
			} else if !strings.Contains(body, "workspace-id") || strings.Contains(body, "untrusted") {
				t.Fatalf("unexpected session: %s", body)
			}
		})
	}
}
