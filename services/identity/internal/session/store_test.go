package session

import (
	"context"
	"errors"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPostgreSQLSessionLifecycle(t *testing.T) {
	dsn := os.Getenv("FINSIGHT_IDENTITY_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set FINSIGHT_IDENTITY_TEST_DATABASE_URL to a migrated disposable database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal("create test connection pool")
	}
	defer pool.Close()
	fixturePool := pool
	if fixtureDSN := os.Getenv("FINSIGHT_IDENTITY_TEST_FIXTURE_DATABASE_URL"); fixtureDSN != "" {
		fixturePool, err = pgxpool.New(ctx, fixtureDSN)
		if err != nil {
			t.Fatal("create fixture connection pool")
		}
		defer fixturePool.Close()
	}
	store := NewStore(pool)
	issuer := "https://identity-test.invalid/"
	subject := fmt.Sprintf("auth0|test-%d", time.Now().UnixNano())
	if _, err := store.Lookup(ctx, issuer, subject); !errors.Is(err, ErrNotProvisioned) {
		t.Fatalf("initial lookup: %v", err)
	}

	type response struct {
		session Session
		created bool
		err     error
	}
	responses := make(chan response, 2)
	ready := make(chan struct{})
	for range 2 {
		go func() {
			<-ready
			session, created, err := store.Bootstrap(ctx, issuer, subject)
			responses <- response{session, created, err}
		}()
	}
	close(ready)
	first, second := <-responses, <-responses
	if first.err != nil || second.err != nil || first.created == second.created || first.session != second.session {
		t.Fatalf("concurrent bootstrap: %+v and %+v", first, second)
	}
	result, err := store.Lookup(ctx, issuer, subject)
	if err != nil || result != first.session || result.Workspace.ID == "" || result.Workspace.Role != "owner" {
		t.Fatalf("lookup after bootstrap: %+v, %v", result, err)
	}
	other, _, err := store.Bootstrap(ctx, issuer, subject+"-other")
	if err != nil || other.User.ID == result.User.ID || other.Workspace.ID == result.Workspace.ID {
		t.Fatalf("second identity did not get a separate workspace: %+v, %v", other, err)
	}
	if _, err := fixturePool.Exec(ctx, "UPDATE identity.memberships SET status = 'revoked' WHERE user_id = $1", result.User.ID); err != nil {
		t.Fatalf("revoke test membership: %v", err)
	}
	if _, err := store.Lookup(ctx, issuer, subject); !errors.Is(err, ErrAccessDenied) {
		t.Fatalf("lookup of revoked membership: %v", err)
	}
	if _, _, err := store.Bootstrap(ctx, issuer, subject); !errors.Is(err, ErrAccessDenied) {
		t.Fatalf("bootstrap of revoked membership: %v", err)
	}
	for _, inactive := range []struct {
		name  string
		query string
	}{
		{"disabled user", "UPDATE identity.users SET status = 'disabled' WHERE id = $1"},
		{"archived workspace", "UPDATE identity.tenants SET status = 'archived' WHERE owner_user_id = $1"},
	} {
		t.Run(inactive.name, func(t *testing.T) {
			testSubject := subject + "-" + inactive.name
			fixture, _, err := store.Bootstrap(ctx, issuer, testSubject)
			if err != nil {
				t.Fatalf("provision synthetic session: %v", err)
			}
			if _, err := fixturePool.Exec(ctx, inactive.query, fixture.User.ID); err != nil {
				t.Fatalf("make synthetic session inactive: %v", err)
			}
			if _, err := store.Lookup(ctx, issuer, testSubject); !errors.Is(err, ErrAccessDenied) {
				t.Fatalf("lookup of inactive session: %v", err)
			}
			if _, _, err := store.Bootstrap(ctx, issuer, testSubject); !errors.Is(err, ErrAccessDenied) {
				t.Fatalf("bootstrap of inactive session: %v", err)
			}
		})
	}
}
