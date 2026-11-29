package session

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrNotProvisioned = errors.New("session not provisioned")
	ErrAccessDenied   = errors.New("workspace access denied")
)

type User struct {
	ID string `json:"id"`
}

type Workspace struct {
	ID   string `json:"id"`
	Kind string `json:"kind"`
	Role string `json:"role"`
}

type Session struct {
	User      User      `json:"user"`
	Workspace Workspace `json:"workspace"`
}

type Store struct {
	pool *pgxpool.Pool
}

func NewStore(pool *pgxpool.Pool) *Store {
	return &Store{pool: pool}
}

// Ready checks the database and runtime grants required by lookup and bootstrap.
func (s *Store) Ready(ctx context.Context) error {
	var ready bool
	err := s.pool.QueryRow(ctx, `
		SELECT current_setting('transaction_read_only') = 'off'
			AND has_schema_privilege('identity', 'USAGE')
			AND bool_and(relation_id IS NOT NULL
				AND has_table_privilege(relation_id, 'SELECT')
				AND has_table_privilege(relation_id, 'INSERT'))
		FROM (
			SELECT to_regclass(name) AS relation_id
			FROM (VALUES ('identity.users'), ('identity.tenants'), ('identity.memberships')) AS required(name)
		) AS required_tables`).Scan(&ready)
	if err != nil {
		return err
	}
	if !ready {
		return errors.New("identity database does not meet runtime requirements")
	}
	return nil
}

type queryer interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

func (s *Store) Lookup(ctx context.Context, issuer, subject string) (Session, error) {
	return lookup(ctx, s.pool, issuer, subject)
}

func lookup(ctx context.Context, db queryer, issuer, subject string) (Session, error) {
	var session Session
	var userStatus string
	var workspaceID, workspaceKind, workspaceStatus, membershipRole, membershipStatus *string
	err := db.QueryRow(ctx, `
		SELECT u.id::text, u.status, t.id::text, t.kind, t.status, m.role, m.status
		FROM identity.users u
		LEFT JOIN identity.tenants t ON t.owner_user_id = u.id
		LEFT JOIN identity.memberships m ON m.tenant_id = t.id AND m.user_id = u.id
		WHERE u.issuer = $1 AND u.subject = $2`, issuer, subject).
		Scan(&session.User.ID, &userStatus, &workspaceID, &workspaceKind, &workspaceStatus, &membershipRole, &membershipStatus)
	if errors.Is(err, pgx.ErrNoRows) {
		return Session{}, ErrNotProvisioned
	}
	if err != nil {
		return Session{}, err
	}
	if userStatus != "active" || workspaceStatus == nil || *workspaceStatus != "active" ||
		membershipStatus == nil || *membershipStatus != "active" {
		return Session{}, ErrAccessDenied
	}
	session.Workspace = Workspace{ID: *workspaceID, Kind: *workspaceKind, Role: *membershipRole}
	return session, nil
}

func (s *Store) Bootstrap(ctx context.Context, issuer, subject string) (Session, bool, error) {
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return Session{}, false, err
	}
	defer tx.Rollback(ctx)

	var userID string
	err = tx.QueryRow(ctx, `
		INSERT INTO identity.users (issuer, subject) VALUES ($1, $2)
		ON CONFLICT (issuer, subject) DO NOTHING RETURNING id::text`, issuer, subject).Scan(&userID)
	created := err == nil
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return Session{}, false, err
	}
	if created {
		var tenantID string
		if err := tx.QueryRow(ctx, `INSERT INTO identity.tenants (owner_user_id) VALUES ($1) RETURNING id::text`, userID).Scan(&tenantID); err != nil {
			return Session{}, false, err
		}
		if _, err := tx.Exec(ctx, `INSERT INTO identity.memberships (tenant_id, user_id) VALUES ($1, $2)`, tenantID, userID); err != nil {
			return Session{}, false, err
		}
	}

	// After a uniqueness conflict, this new statement sees the winning committed transaction.
	result, err := lookup(ctx, tx, issuer, subject)
	if err != nil {
		return Session{}, false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Session{}, false, err
	}
	return result, created, nil
}
