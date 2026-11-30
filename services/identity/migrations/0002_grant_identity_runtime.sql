BEGIN;

REVOKE ALL PRIVILEGES ON SCHEMA identity
    FROM PUBLIC, finsight_identity_runtime, finsight_web_owner, finsight_web_runtime;
REVOKE ALL PRIVILEGES ON TABLE identity.users, identity.tenants, identity.memberships
    FROM PUBLIC, finsight_identity_runtime, finsight_web_owner, finsight_web_runtime;

GRANT USAGE ON SCHEMA identity TO finsight_identity_runtime;
GRANT SELECT, INSERT ON TABLE identity.users, identity.tenants, identity.memberships
    TO finsight_identity_runtime;

COMMIT;
