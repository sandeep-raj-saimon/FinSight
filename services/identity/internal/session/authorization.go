package session

import (
	"context"
	"crypto/rand"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/sandeep-raj-saimon/FinSight/services/identity/internal/authn"
)

type tokenValidator interface {
	Validate(context.Context, string) (authn.Principal, error)
}

type workspaceLookup interface {
	Lookup(context.Context, string, string) (Session, error)
}

type workspaceContextKey struct{}

// WorkspaceFromContext returns the active workspace and user resolved for the request.
func WorkspaceFromContext(ctx context.Context) (Session, bool) {
	workspace, ok := ctx.Value(workspaceContextKey{}).(Session)
	return workspace, ok
}

// Authorization gates HTTP handlers on validated identity and active workspace membership.
type Authorization struct {
	validator  tokenValidator
	workspaces workspaceLookup
	logger     *slog.Logger
}

func NewAuthorization(validator tokenValidator, workspaces workspaceLookup) *Authorization {
	return &Authorization{validator: validator, workspaces: workspaces, logger: slog.Default()}
}

// RequireWorkspace supplies trusted workspace context. The resource owner uses its
// workspace ID to scope resource reads and writes.
func (a *Authorization) RequireWorkspace(scope string, next http.Handler) http.Handler {
	return a.requirePrincipal(scope, func(w http.ResponseWriter, r *http.Request, principal authn.Principal) {
		workspace, err := a.workspaces.Lookup(r.Context(), principal.Issuer, principal.Subject)
		switch {
		case errors.Is(err, ErrAccessDenied):
			a.workspaceDenied(w)
		case errors.Is(err, ErrNotProvisioned):
			a.recordFailure(w, "workspace_not_provisioned")
			writeError(w, http.StatusConflict, "SESSION_NOT_PROVISIONED", "The workspace has not been provisioned.")
		case err != nil:
			a.recordFailure(w, "workspace_lookup_unavailable")
			unavailable(w)
		default:
			ctx := context.WithValue(r.Context(), workspaceContextKey{}, workspace)
			next.ServeHTTP(w, r.WithContext(ctx))
		}
	})
}

// ResourceNotFound replies uniformly when a workspace-scoped lookup finds no match.
func (a *Authorization) ResourceNotFound(w http.ResponseWriter) {
	a.recordFailure(w, "resource_not_found")
	writeError(w, http.StatusNotFound, "RESOURCE_NOT_FOUND", "Resource not found.")
}

func (a *Authorization) requirePrincipal(scope string, next func(http.ResponseWriter, *http.Request, authn.Principal)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		privateResponse(w)
		ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
		defer cancel()
		values := r.Header.Values("Authorization")
		if len(values) == 0 {
			a.credentialsDenied(w, false)
			return
		}
		if len(values) != 1 {
			a.credentialsDenied(w, true)
			return
		}
		fields := strings.Fields(values[0])
		if len(fields) != 2 || !strings.EqualFold(fields[0], "Bearer") {
			a.credentialsDenied(w, true)
			return
		}
		principal, err := a.validator.Validate(ctx, fields[1])
		if errors.Is(err, authn.ErrUnavailable) {
			a.recordFailure(w, "token_validation_unavailable")
			unavailable(w)
			return
		}
		if err != nil {
			a.credentialsDenied(w, true)
			return
		}
		if !principal.Scopes[scope] {
			a.recordFailure(w, "insufficient_scope")
			w.Header().Set("WWW-Authenticate", `Bearer error="insufficient_scope"`)
			writeError(w, http.StatusForbidden, "INSUFFICIENT_SCOPE", "The token lacks the required permission.")
			return
		}
		next(w, r.WithContext(ctx), principal)
	}
}

func (a *Authorization) workspaceDenied(w http.ResponseWriter) {
	a.recordFailure(w, "workspace_access_denied")
	writeError(w, http.StatusForbidden, "ACCESS_DENIED", "Workspace access is denied.")
}

func (a *Authorization) credentialsDenied(w http.ResponseWriter, invalid bool) {
	classification := "missing_credentials"
	if invalid {
		classification = "invalid_credentials"
	}
	a.recordFailure(w, classification)
	unauthenticated(w, invalid)
}

func (a *Authorization) recordFailure(w http.ResponseWriter, classification string) {
	requestID := rand.Text()
	w.Header().Set("X-Request-ID", requestID)
	a.logger.Warn("authorization failure", "classification", classification, "request_id", requestID)
}
