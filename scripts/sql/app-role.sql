-- Least-privilege runtime role for Bridge Knowledge (D-0041).
--
-- WHY: the website only ever reads and writes rows. It never creates, alters
-- or drops a table, so the account it connects as should not be able to. If a
-- bug or an injected query reaches the database, the damage is then limited to
-- rows, not the schema.
--
-- HOW: paste this WHOLE file into the database's SQL editor (Neon: your project,
-- SQL Editor) while connected as the OWNER, after the first migration has run.
-- Before running, change the two values marked EDIT below. It is safe to run
-- again; running it again with a new password changes the password.
--
-- THEN: point the site's DATABASE_URL at this role, and keep the owner's direct
-- connection in DATABASE_URL_UNPOOLED so the deploy build step (which migrates)
-- keeps running as the owner. The password is a secret: keep it in the host's
-- environment variables, never in the repository or a chat.
--
-- If the editor refuses CREATE ROLE, create the role in the provider's console
-- (Neon: Roles) with a password, then run this file anyway: it skips creation
-- when the role exists and only grants.

DO $$
DECLARE
  app_role     text := 'bridgeknowledge_app';       -- EDIT (optional): the role's name
  app_password text := 'CHANGE-ME-TO-A-LONG-RANDOM-PASSWORD';  -- EDIT: a long random password
BEGIN
  IF app_password LIKE 'CHANGE-ME%' THEN
    RAISE EXCEPTION 'Set app_password at the top of this file before running it.';
  END IF;

  -- Create the role if it is missing: can sign in, but is not a superuser and
  -- cannot create databases or roles. Otherwise just set the password.
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = app_role) THEN
    EXECUTE format(
      'CREATE ROLE %I LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT',
      app_role, app_password);
  ELSE
    EXECUTE format('ALTER ROLE %I WITH LOGIN PASSWORD %L', app_role, app_password);
  END IF;

  EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), app_role);

  -- The application's tables: rows only. No TRUNCATE, no REFERENCES, no TRIGGER.
  EXECUTE format('GRANT USAGE ON SCHEMA public TO %I', app_role);
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO %I', app_role);
  EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO %I', app_role);

  -- The audit trails are append-only for the application: it can add history
  -- but not rewrite it.
  IF to_regclass('public.application_status_events') IS NOT NULL THEN
    EXECUTE format('REVOKE UPDATE, DELETE ON public.application_status_events FROM %I', app_role);
  END IF;
  IF to_regclass('public.document_access_log') IS NOT NULL THEN
    EXECUTE format('REVOKE UPDATE, DELETE ON public.document_access_log FROM %I', app_role);
  END IF;

  -- The agent, complaint, admissions and knowledge histories are append-only
  -- for the application too. Their database triggers stop an UPDATE, but a
  -- trigger can be switched off by the session that runs it (the agent event
  -- log has a purge switch for the test suite) and several do not stop a
  -- DELETE. A revoked privilege cannot be switched off from inside the app.
  -- No service updates or deletes these tables.
  IF to_regclass('public.ai_agent_events') IS NOT NULL THEN
    EXECUTE format('REVOKE UPDATE, DELETE ON public.ai_agent_events FROM %I', app_role);
  END IF;
  IF to_regclass('public.complaint_events') IS NOT NULL THEN
    EXECUTE format('REVOKE UPDATE, DELETE ON public.complaint_events FROM %I', app_role);
  END IF;
  IF to_regclass('public.admissions_events') IS NOT NULL THEN
    EXECUTE format('REVOKE UPDATE, DELETE ON public.admissions_events FROM %I', app_role);
  END IF;
  IF to_regclass('public.knowledge_article_versions') IS NOT NULL THEN
    EXECUTE format('REVOKE UPDATE, DELETE ON public.knowledge_article_versions FROM %I', app_role);
  END IF;
  IF to_regclass('public.ai_integration_checks') IS NOT NULL THEN
    EXECUTE format('REVOKE UPDATE, DELETE ON public.ai_integration_checks FROM %I', app_role);
  END IF;

  -- The price-change, student-care and marketing histories (D-0047, D-0048,
  -- D-0050), for the same reason. No service updates or deletes them. Deleting
  -- a parent row still removes them: a foreign key cascade runs as the table's
  -- owner, not as this role.
  IF to_regclass('public.price_change_events') IS NOT NULL THEN
    EXECUTE format('REVOKE UPDATE, DELETE ON public.price_change_events FROM %I', app_role);
  END IF;
  IF to_regclass('public.care_task_events') IS NOT NULL THEN
    EXECUTE format('REVOKE UPDATE, DELETE ON public.care_task_events FROM %I', app_role);
  END IF;
  IF to_regclass('public.marketing_draft_events') IS NOT NULL THEN
    EXECUTE format('REVOKE UPDATE, DELETE ON public.marketing_draft_events FROM %I', app_role);
  END IF;
  -- What agents decided and why (D-0051): history, never rewritten.
  IF to_regclass('public.ai_agent_decisions') IS NOT NULL THEN
    EXECUTE format('REVOKE UPDATE, DELETE ON public.ai_agent_decisions FROM %I', app_role);
  END IF;

  -- The administrator sign-in audit trail (D-0052), for the same reason.
  IF to_regclass('public.admin_audit_events') IS NOT NULL THEN
    EXECUTE format('REVOKE UPDATE, DELETE ON public.admin_audit_events FROM %I', app_role);
  END IF;

  -- Tables a later migration creates are covered too, provided the same owner
  -- creates them (the deploy build step does).
  EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I', app_role);
  EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO %I', app_role);

  -- /api/v1/health counts the applied migrations. Read-only, and only that.
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'drizzle') THEN
    EXECUTE format('GRANT USAGE ON SCHEMA drizzle TO %I', app_role);
  END IF;
  IF to_regclass('drizzle.__drizzle_migrations') IS NOT NULL THEN
    EXECUTE format('GRANT SELECT ON drizzle.__drizzle_migrations TO %I', app_role);
  END IF;

  -- Postgres 15 and later (required by this project) does not let ordinary
  -- roles create objects in public. This removes any direct grant as well.
  EXECUTE format('REVOKE CREATE ON SCHEMA public FROM %I', app_role);

  RAISE NOTICE 'Role % is ready.', app_role;
END
$$;
