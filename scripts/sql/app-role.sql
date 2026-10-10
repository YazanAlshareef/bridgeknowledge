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
-- host's secret manager, never in the repository):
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

-- No role can create objects in public by default on Postgres 15 and later.
-- Say so explicitly, so an older default can never widen it.
SELECT format('REVOKE CREATE ON SCHEMA public FROM %I', :'app_role')
\gexec
