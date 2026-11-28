#!/bin/sh
set -eu

cd "$(dirname "$0")"

project="finsight-postgres-test-$(date +%s)-$$"
export FINSIGHT_POSTGRES_DB=finsight_test
export FINSIGHT_POSTGRES_USER=finsight_test
export FINSIGHT_POSTGRES_PASSWORD=finsight-test-only
export FINSIGHT_POSTGRES_PORT=0

compose() {
    docker compose --env-file .env.example --project-name "$project" "$@"
}

cleanup() {
    compose down --volumes >&2
}

query() {
    compose exec -T postgres sh -ec '
        PGPASSWORD="$POSTGRES_PASSWORD" psql -w -X -h 127.0.0.1 \
            -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -Atc "$1"
    ' sh "$1"
}

trap cleanup 0
trap 'exit 130' INT
trap 'exit 143' TERM

compose up --wait --wait-timeout 90

case "$(compose port postgres 5432)" in
    127.0.0.1:*) ;;
    *) echo 'PostgreSQL must publish its port on loopback.' >&2; exit 1 ;;
esac

query 'CREATE TABLE persistence_probe (value integer NOT NULL); INSERT INTO persistence_probe VALUES (42);'

if error=$(compose exec -T postgres sh -ec '
    LC_ALL=C PGPASSWORD=incorrect-test-value psql -w -X -h 127.0.0.1 \
        -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT 1"
' 2>&1); then
    echo 'PostgreSQL accepted an incorrect password.' >&2
    exit 1
fi

case "$error" in
    *'password authentication failed'*) ;;
    *) printf 'Expected password rejection, got: %s\n' "$error" >&2; exit 1 ;;
esac

compose down
compose up --wait --wait-timeout 90

if [ "$(query 'SELECT value FROM persistence_probe;')" != 42 ]; then
    echo 'PostgreSQL did not retain the test row across container recreation.' >&2
    exit 1
fi

echo 'PostgreSQL startup, loopback binding, password rejection and volume persistence passed.'
