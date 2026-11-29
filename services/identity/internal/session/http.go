package session

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/sandeep-raj-saimon/FinSight/services/identity/internal/authn"
)

type tokenValidator interface {
	Validate(context.Context, string) (authn.Principal, error)
}

type sessionStore interface {
	Lookup(context.Context, string, string) (Session, error)
	Bootstrap(context.Context, string, string) (Session, bool, error)
}

func Handler(auth tokenValidator, store sessionStore) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/session", route(auth, store, "read:session", false))
	mux.HandleFunc("POST /api/v1/session/bootstrap", route(auth, store, "write:session", true))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		mux.ServeHTTP(w, r)
	})
}

func route(auth tokenValidator, store sessionStore, scope string, bootstrap bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
		defer cancel()
		values := r.Header.Values("Authorization")
		if len(values) == 0 {
			unauthenticated(w, false)
			return
		}
		if len(values) != 1 {
			unauthenticated(w, true)
			return
		}
		fields := strings.Fields(values[0])
		if len(fields) != 2 || !strings.EqualFold(fields[0], "Bearer") {
			unauthenticated(w, true)
			return
		}
		principal, err := auth.Validate(ctx, fields[1])
		if errors.Is(err, authn.ErrUnavailable) {
			unavailable(w)
			return
		}
		if err != nil {
			unauthenticated(w, true)
			return
		}
		if !principal.Scopes[scope] {
			w.Header().Set("WWW-Authenticate", `Bearer error="insufficient_scope"`)
			writeError(w, http.StatusForbidden, "INSUFFICIENT_SCOPE", "The token lacks the required permission.")
			return
		}

		var result Session
		status := http.StatusOK
		if bootstrap {
			if _, err := io.CopyN(io.Discard, r.Body, 1); !errors.Is(err, io.EOF) {
				writeError(w, http.StatusBadRequest, "INVALID_REQUEST", "This operation does not accept a request body.")
				return
			}
			var created bool
			result, created, err = store.Bootstrap(ctx, principal.Issuer, principal.Subject)
			if created {
				status = http.StatusCreated
			}
		} else {
			result, err = store.Lookup(ctx, principal.Issuer, principal.Subject)
		}
		switch {
		case errors.Is(err, ErrAccessDenied):
			writeError(w, http.StatusForbidden, "ACCESS_DENIED", "Workspace access is denied.")
		case errors.Is(err, ErrNotProvisioned) && !bootstrap:
			writeError(w, http.StatusConflict, "SESSION_NOT_PROVISIONED", "The workspace has not been provisioned.")
		case err != nil:
			unavailable(w)
		default:
			if status == http.StatusCreated {
				w.Header().Set("Location", "/api/v1/session")
			}
			writeJSON(w, status, result)
		}
	}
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
