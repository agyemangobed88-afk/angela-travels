#!/usr/bin/env bash
# Runs every test against a fresh local database. Needs PostgreSQL running, PostgREST and Node.
# PGHOST, PGPORT and PGUSER choose the database server. POSTGREST is the path to the program.
set -euo pipefail
cd "$(dirname "$0")"
export PGHOST="${PGHOST:-localhost}" PGPORT="${PGPORT:-5432}" PGUSER="${PGUSER:-postgres}"
psql -q -d postgres -c "drop database if exists at with (force)" -c "drop role if exists authenticator, anon, authenticated, service_role" -c "create database at"
psql -q -v ON_ERROR_STOP=1 -d at -f local-auth.sql
for f in ../supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d at -f "$f"; done
PGRST_DB_URI="host=$PGHOST port=$PGPORT dbname=at user=authenticator password=local" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon \
PGRST_JWT_SECRET=local-test-secret-that-is-at-least-32-chars PGRST_SERVER_PORT=4001 PGRST_LOG_LEVEL=crit "${POSTGREST:-postgrest}" >/tmp/postgrest.log 2>&1 & A=$!
node server.mjs & B=$!
trap 'kill $A $B 2>/dev/null || true' EXIT
sleep 3
node rules.test.mjs
node "${SITE_TEST:-site.test.mjs}"
