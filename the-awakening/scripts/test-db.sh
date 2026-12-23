#!/usr/bin/env bash
# Applies the migrations to a throwaway database and runs the security tests.
# Usage: DATABASE_URL=postgresql://postgres@localhost:5432/postgres npm run test:db
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL to a disposable PostgreSQL 15+ server}"
DB="awakening_test_$$"
psql "$DATABASE_URL" -qc "create database $DB"
URL="${DATABASE_URL%/*}/$DB"
trap 'psql "$DATABASE_URL" -qc "drop database if exists $DB"' EXIT
run() { psql "$URL" -q -v ON_ERROR_STOP=1 -f "$1" >/dev/null; }
run supabase/tests/00_auth_stub.sql
for f in supabase/migrations/*.sql; do echo "migrate: $f"; run "$f"; done
run supabase/tests/20_rls_test.sql
