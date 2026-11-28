BEGIN;

CREATE SCHEMA identity;

CREATE TABLE identity.users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    issuer text COLLATE "C" NOT NULL,
    subject text COLLATE "C" NOT NULL,
    status text NOT NULL DEFAULT 'active',
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT users_issuer_subject_key UNIQUE (issuer, subject),
    CONSTRAINT users_issuer_nonblank CHECK (btrim(issuer) <> ''),
    CONSTRAINT users_subject_nonblank CHECK (btrim(subject) <> ''),
    CONSTRAINT users_status_check CHECK (status IN ('active', 'disabled'))
);

CREATE TABLE identity.tenants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id uuid NOT NULL REFERENCES identity.users (id),
    kind text NOT NULL DEFAULT 'personal',
    status text NOT NULL DEFAULT 'active',
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT tenants_owner_key UNIQUE (owner_user_id),
    CONSTRAINT tenants_id_owner_key UNIQUE (id, owner_user_id),
    CONSTRAINT tenants_kind_check CHECK (kind = 'personal'),
    CONSTRAINT tenants_status_check CHECK (status IN ('active', 'archived'))
);

CREATE TABLE identity.memberships (
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    role text NOT NULL DEFAULT 'owner',
    status text NOT NULL DEFAULT 'active',
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT memberships_pkey PRIMARY KEY (tenant_id, user_id),
    CONSTRAINT memberships_tenant_owner_fk FOREIGN KEY (tenant_id, user_id)
        REFERENCES identity.tenants (id, owner_user_id),
    CONSTRAINT memberships_role_check CHECK (role = 'owner'),
    CONSTRAINT memberships_status_check CHECK (status IN ('active', 'revoked'))
);

COMMIT;
