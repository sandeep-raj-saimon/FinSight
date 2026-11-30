package health_test

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/sandeep-raj-saimon/FinSight/services/identity/internal/health"
	"github.com/sandeep-raj-saimon/FinSight/services/identity/internal/session"
)

func TestHealthProbes(t *testing.T) {
	for _, tc := range []struct {
		name         string
		method       string
		path         string
		dependency   error
		status       int
		body         string
		checkCalled  bool
		allowMethods string
	}{
		{"independent liveness", "GET", "/healthz", errors.New("database offline"), 200, `{"status":"ok"}` + "\n", false, ""},
		{"ready", "GET", "/readyz", nil, 200, `{"status":"ok"}` + "\n", true, ""},
		{"generic unavailable", "GET", "/readyz", errors.New("synthetic private database detail"), 503, `{"status":"unavailable"}` + "\n", true, ""},
		{"liveness HEAD", "HEAD", "/healthz", nil, 200, "", false, ""},
		{"readiness HEAD", "HEAD", "/readyz", errors.New("database offline"), 503, "", true, ""},
		{"liveness rejects POST", "POST", "/healthz", nil, 405, "Method Not Allowed\n", false, "GET, HEAD"},
		{"readiness rejects POST", "POST", "/readyz", nil, 405, "Method Not Allowed\n", false, "GET, HEAD"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var checks int
			application := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				t.Error("health probe reached the application handler")
				w.WriteHeader(http.StatusUnauthorized)
			})
			handler := health.WithProbes(application, func(context.Context) error {
				checks++
				return tc.dependency
			})
			request := httptest.NewRequest(tc.method, tc.path, nil)
			response := httptest.NewRecorder()
			handler.ServeHTTP(response, request)
			if response.Code != tc.status || response.Body.String() != tc.body {
				t.Fatalf("response = %d %q, want %d %q", response.Code, response.Body.String(), tc.status, tc.body)
			}
			if response.Header().Get("Cache-Control") != "no-store" || response.Header().Get("Allow") != tc.allowMethods {
				t.Fatalf("unexpected probe headers: %v", response.Header())
			}
			if tc.status != http.StatusMethodNotAllowed && response.Header().Get("Content-Type") != "application/json" {
				t.Fatalf("unexpected content type: %s", response.Header().Get("Content-Type"))
			}
			if checks > 1 || (checks == 1) != tc.checkCalled {
				t.Fatalf("dependency checks = %d, expected check = %t", checks, tc.checkCalled)
			}
		})
	}
}

func TestReadinessHonorsTimeoutAndRequestCancellation(t *testing.T) {
	block := func(ctx context.Context) error {
		deadline, ok := ctx.Deadline()
		if duration := time.Until(deadline); !ok || duration <= 0 || duration > time.Second {
			t.Fatalf("readiness deadline is not bounded to one second: %v", duration)
		}
		<-ctx.Done()
		return ctx.Err()
	}
	handler := health.WithProbes(http.NotFoundHandler(), block)
	for _, cancelled := range []bool{false, true} {
		ctx, cancel := context.WithCancel(context.Background())
		if cancelled {
			cancel()
		}
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequestWithContext(ctx, "GET", "/readyz", nil))
		cancel()
		if response.Code != http.StatusServiceUnavailable {
			t.Fatalf("response = %d after context ended, want 503", response.Code)
		}
	}
}

func TestOtherRoutesReachApplicationUnchanged(t *testing.T) {
	application := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" || r.URL.Path != "/api/v1/session/bootstrap" || r.Header.Get("Authorization") != "Bearer synthetic" {
			t.Fatalf("request was altered by the health wrapper: %s %s", r.Method, r.URL.Path)
		}
		w.WriteHeader(http.StatusCreated)
	})
	handler := health.WithProbes(application, func(context.Context) error {
		t.Fatal("session request ran a readiness probe")
		return nil
	})
	request := httptest.NewRequest("POST", "/api/v1/session/bootstrap", nil)
	request.Header.Set("Authorization", "Bearer synthetic")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusCreated {
		t.Fatalf("response = %d, want 201", response.Code)
	}
}

func TestReadinessWithPostgreSQL(t *testing.T) {
	dsn := os.Getenv("FINSIGHT_IDENTITY_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set FINSIGHT_IDENTITY_TEST_DATABASE_URL to test the migrated PostgreSQL store")
	}
	pool, err := pgxpool.New(t.Context(), dsn)
	if err != nil {
		t.Fatal("create test connection pool")
	}
	t.Cleanup(pool.Close)
	store := session.NewStore(pool)
	handler := health.WithProbes(http.NotFoundHandler(), store.Ready)
	assertStatus := func(path string, expected int) {
		t.Helper()
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest("GET", path, nil))
		if response.Code != expected {
			t.Fatalf("%s = %d, want %d", path, response.Code, expected)
		}
	}
	assertStatus("/readyz", http.StatusOK)
	pool.Close()
	assertStatus("/readyz", http.StatusServiceUnavailable)
	assertStatus("/healthz", http.StatusOK)

	readOnlyConfig, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal("parse read-only test pool configuration")
	}
	readOnlyConfig.ConnConfig.RuntimeParams["default_transaction_read_only"] = "on"
	readOnly, err := pgxpool.NewWithConfig(t.Context(), readOnlyConfig)
	if err != nil {
		t.Fatal("create read-only test connection pool")
	}
	t.Cleanup(readOnly.Close)
	handler = health.WithProbes(http.NotFoundHandler(), session.NewStore(readOnly).Ready)
	assertStatus("/readyz", http.StatusServiceUnavailable)
	assertStatus("/healthz", http.StatusOK)
}
