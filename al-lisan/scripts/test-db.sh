#!/usr/bin/env bash
# Applies all migrations + seed to a throwaway PostgreSQL database and runs RLS tests.
# Usage: DATABASE_URL=postgres://postgres@localhost:5432/postgres npm run test:db
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL to a disposable PostgreSQL 15+ server}"
DB="allisan_test_$$"
ADMIN_URL="$DATABASE_URL"
psql "$ADMIN_URL" -qc "create database $DB" >/dev/null
TEST_URL="${ADMIN_URL%/*}/$DB"
trap 'psql "$ADMIN_URL" -qc "drop database if exists $DB" >/dev/null' EXIT
run() { psql "$TEST_URL" -q -v ON_ERROR_STOP=1 -f "$1"; }
run supabase/tests/00_auth_stub.sql
for f in supabase/migrations/*.sql; do echo "migrate: $f"; run "$f"; done
run supabase/seed.sql
run supabase/tests/10_grants.sql
run supabase/tests/20_rls_test.sql
