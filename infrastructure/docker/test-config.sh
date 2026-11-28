#!/bin/sh
set -eu

cd "$(dirname "$0")"
unset FINSIGHT_POSTGRES_DB FINSIGHT_POSTGRES_USER FINSIGHT_POSTGRES_PASSWORD FINSIGHT_POSTGRES_PORT

docker compose --env-file .env.example config --quiet
FINSIGHT_POSTGRES_DB=finsight_test FINSIGHT_POSTGRES_USER=finsight_test \
    FINSIGHT_POSTGRES_PASSWORD=finsight-test-only \
    docker compose --env-file /dev/null config --quiet

if output=$(docker compose --env-file /dev/null config --quiet 2>&1); then
    echo 'Compose accepted a configuration with no bootstrap values.' >&2
    exit 1
fi
case "$output" in
    *FINSIGHT_POSTGRES_DB*|*FINSIGHT_POSTGRES_USER*|*FINSIGHT_POSTGRES_PASSWORD*) ;;
    *) echo 'Expected a missing bootstrap configuration error.' >&2; exit 1 ;;
esac

for key in FINSIGHT_POSTGRES_DB FINSIGHT_POSTGRES_USER FINSIGHT_POSTGRES_PASSWORD; do
    if output=$(env "$key=" docker compose --env-file .env.example config --quiet 2>&1); then
        printf 'Compose accepted an empty %s.\n' "$key" >&2
        exit 1
    fi
    case "$output" in
        *"$key"*) ;;
        *) printf 'Expected a configuration error for %s.\n' "$key" >&2; exit 1 ;;
    esac
done

echo 'Compose accepts the synthetic example and rejects missing or empty bootstrap configuration.'
