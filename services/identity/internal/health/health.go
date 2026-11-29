package health

import (
	"context"
	"io"
	"net/http"
	"time"
)

const readinessTimeout = time.Second

// WithProbes adds public health probes and forwards other requests to the application.
func WithProbes(application http.Handler, ready func(context.Context) error) http.Handler {
	liveness := probe(nil)
	readiness := probe(ready)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/healthz":
			liveness(w, r)
		case "/readyz":
			readiness(w, r)
		default:
			application.ServeHTTP(w, r)
		}
	})
}

func probe(check func(context.Context) error) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
			return
		}

		status := http.StatusOK
		body := `{"status":"ok"}`
		if check != nil {
			ctx, cancel := context.WithTimeout(r.Context(), readinessTimeout)
			defer cancel()
			if err := check(ctx); err != nil || ctx.Err() != nil {
				status = http.StatusServiceUnavailable
				body = `{"status":"unavailable"}`
			}
		}
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.WriteHeader(status)
		if r.Method == http.MethodGet {
			_, _ = io.WriteString(w, body+"\n")
		}
	}
}
