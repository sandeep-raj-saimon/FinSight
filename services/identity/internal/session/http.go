package session

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"github.com/sandeep-raj-saimon/FinSight/services/identity/internal/authn"
)

type sessionStore interface {
	workspaceLookup
	Bootstrap(context.Context, string, string) (Session, bool, error)
}

func Handler(auth tokenValidator, store sessionStore) http.Handler {
	mux := http.NewServeMux()
	authorization := NewAuthorization(auth, store)
	mux.Handle("GET /api/v1/session", authorization.RequireWorkspace("read:session", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		workspace, _ := WorkspaceFromContext(r.Context())
		writeJSON(w, http.StatusOK, workspace)
	})))
	mux.Handle("POST /api/v1/session/bootstrap", authorization.requirePrincipal("write:session", func(w http.ResponseWriter, r *http.Request, principal authn.Principal) {
		if _, err := io.CopyN(io.Discard, r.Body, 1); !errors.Is(err, io.EOF) {
			writeError(w, http.StatusBadRequest, "INVALID_REQUEST", "This operation does not accept a request body.")
			return
		}
		result, created, err := store.Bootstrap(r.Context(), principal.Issuer, principal.Subject)
		switch {
		case errors.Is(err, ErrAccessDenied):
			authorization.workspaceDenied(w)
		case err != nil:
			authorization.recordFailure(w, "workspace_bootstrap_unavailable")
			unavailable(w)
		case created:
			w.Header().Set("Location", "/api/v1/session")
			writeJSON(w, http.StatusCreated, result)
		default:
			writeJSON(w, http.StatusOK, result)
		}
	}))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		privateResponse(w)
		mux.ServeHTTP(w, r)
	})
}

func privateResponse(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
}

func unauthenticated(w http.ResponseWriter, invalid bool) {
	challenge := "Bearer"
	if invalid {
		challenge = `Bearer error="invalid_token"`
	}
	w.Header().Set("WWW-Authenticate", challenge)
	writeError(w, http.StatusUnauthorized, "UNAUTHENTICATED", "A valid access token is required.")
}

func unavailable(w http.ResponseWriter) {
	writeError(w, http.StatusServiceUnavailable, "SERVICE_UNAVAILABLE", "The session service is temporarily unavailable.")
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, struct {
		Code    string `json:"code"`
		Message string `json:"message"`
	}{code, message})
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
