-- Run with psql as the provisioner, connected to the FinSight database.
BEGIN;

DO $$
DECLARE
    existing pg_roles%ROWTYPE;
BEGIN
    SELECT * INTO existing FROM pg_roles WHERE rolname = 'finsight_documents_owner';
    IF NOT FOUND THEN
        CREATE ROLE finsight_documents_owner NOLOGIN;
    ELSIF existing.rolcanlogin OR existing.rolsuper OR existing.rolcreatedb
          OR existing.rolcreaterole OR existing.rolreplication OR existing.rolbypassrls
          OR EXISTS (
              SELECT 1 FROM pg_auth_members WHERE member = existing.oid OR roleid = existing.oid
          )
          OR EXISTS (SELECT 1 FROM pg_database WHERE datname = current_database()
                     AND datdba = existing.oid) THEN
        RAISE EXCEPTION 'Existing role finsight_documents_owner is incompatible with the FinSight isolation policy';
    END IF;
END
$$;

GRANT CREATE ON DATABASE :"DBNAME" TO finsight_documents_owner;

COMMIT;
