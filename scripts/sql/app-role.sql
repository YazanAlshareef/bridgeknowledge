-- Least-privilege runtime role for Bridge Knowledge (D-0036).
--
-- WHY: the website only ever reads and writes rows. It never creates, alters
-- or drops a table, so the account it connects as should not be able to. If a
-- bug or an injected query reaches the database, the damage is then limited to
-- rows, not the schema, and never to other databases or roles.
--
-- WHEN: once per environment (production, and staging if there is one), run by
-- the database OWNER, after the first migration has been applied. It is safe
-- to run again: it only adds grants.
--
-- HOW (psql, as the owner; the password is a value you choose and keep in the
-- host's secret manager, never in the repository). Note that `-v` puts the
-- password on the command line, where other users of the machine can see it and
-- shell history keeps it: run this from a machine you alone use, or start psql
-- without `-v app_password` and `\set app_password '...'` at its prompt.
--
--   psql "$OWNER_DATABASE_URL" \
--     -v app_role=bridgeknowledge_app \
--     -v app_password='<a long random password>' \
--     -f scripts/sql/app-role.sql
--
-- THEN: point the site's DATABASE_URL at this role, and keep the owner's
-- direct connection in DATABASE_URL_UNPOOLED. Migrations (the deploy build
-- step) use the unpooled URL when there is one, so they keep running as the
-- owner and the site runs as this role. See docs/DATABASE.md.

-- Create the role if it is missing. Not a superuser, cannot create databases,
-- roles or objects, and inherits nothing.
SELECT format(
  'CREATE ROLE %I LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT',
  :'app_role', :'app_password'
)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_role')
\gexec

-- A repeat run with a new password rotates it.
SELECT format('ALTER ROLE %I WITH PASSWORD %L', :'app_role', :'app_password')
\gexec

SELECT format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), :'app_role')
\gexec

-- The application's tables: rows only. No TRUNCATE, no REFERENCES, no TRIGGER.
SELECT format('GRANT USAGE ON SCHEMA public TO %I', :'app_role')
\gexec
SELECT format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO %I', :'app_role')
\gexec
SELECT format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO %I', :'app_role')
\gexec

-- The audit trails are append-only for the application. If the site were
-- compromised it could add history but not rewrite it.
SELECT format('REVOKE UPDATE, DELETE ON application_status_events, document_access_log FROM %I', :'app_role')
WHERE to_regclass('public.application_status_events') IS NOT NULL
  AND to_regclass('public.document_access_log') IS NOT NULL
\gexec

-- Tables a later migration creates are covered too, because the owner creates
-- them. Without this, every new table would need this script run again.
SELECT format('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I', :'app_role')
\gexec
SELECT format('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO %I', :'app_role')
\gexec

-- /api/v1/health counts the applied migrations. Read-only, and only that.
SELECT format('GRANT USAGE ON SCHEMA drizzle TO %I', :'app_role')
WHERE EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'drizzle')
\gexec
SELECT format('GRANT SELECT ON drizzle.__drizzle_migrations TO %I', :'app_role')
WHERE to_regclass('drizzle.__drizzle_migrations') IS NOT NULL
\gexec

-- Postgres 15 and later (this project requires it, D-0010) does not let
-- ordinary roles create objects in public. This revokes any direct grant to the
-- role; on an older server a grant to PUBLIC would also need revoking.
SELECT format('REVOKE CREATE ON SCHEMA public FROM %I', :'app_role')
\gexec
