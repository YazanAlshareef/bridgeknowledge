CREATE TABLE "admin_audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_type" text NOT NULL,
	"outcome" text NOT NULL,
	"user_id" uuid,
	"attribution" text DEFAULT 'account' NOT NULL,
	"fingerprint" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_audit_events_type_known" CHECK ("admin_audit_events"."event_type" IN ('challenge_created', 'password_failed', 'totp_failed', 'recovery_code_used', 'sign_in_succeeded', 'sign_out', 'enrolment_completed', 'bootstrap_used', 'password_changed', 'two_factor_reset', 'throttled', 'bootstrap_failed', 'enrolment_code_issued', 'enrolment_code_failed')),
	CONSTRAINT "admin_audit_events_outcome_known" CHECK ("admin_audit_events"."outcome" IN ('success', 'failure')),
	CONSTRAINT "admin_audit_events_attribution_known" CHECK ("admin_audit_events"."attribution" IN ('account', 'unattributed')),
	CONSTRAINT "admin_audit_events_unattributed_has_no_user" CHECK ("admin_audit_events"."attribution" <> 'unattributed' OR "admin_audit_events"."user_id" IS NULL),
	CONSTRAINT "admin_audit_events_fingerprint_shape" CHECK ("admin_audit_events"."fingerprint" IS NULL OR "admin_audit_events"."fingerprint" ~ '^[0-9a-f]{12}$')
);
--> statement-breakpoint
CREATE TABLE "admin_credentials" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"totp_secret_enc" text NOT NULL,
	"enrolled_at" timestamp with time zone,
	"last_totp_step" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_credentials_step_after_enrolment" CHECK ("admin_credentials"."last_totp_step" IS NULL OR "admin_credentials"."enrolled_at" IS NOT NULL),
	CONSTRAINT "admin_credentials_step_nonnegative" CHECK ("admin_credentials"."last_totp_step" IS NULL OR "admin_credentials"."last_totp_step" >= 0)
);
--> statement-breakpoint
CREATE TABLE "admin_enrolment_codes" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"code_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_enrolment_codes_hash_shape" CHECK ("admin_enrolment_codes"."code_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "admin_enrolment_codes_short_lived" CHECK ("admin_enrolment_codes"."expires_at" > "admin_enrolment_codes"."created_at" AND "admin_enrolment_codes"."expires_at" <= "admin_enrolment_codes"."created_at" + interval '48 hours')
);
--> statement-breakpoint
CREATE TABLE "admin_login_challenges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"enrol_authorised" boolean DEFAULT false NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_login_challenges_attempts_bounded" CHECK ("admin_login_challenges"."attempts" BETWEEN 0 AND 5),
	CONSTRAINT "admin_login_challenges_short_lived" CHECK ("admin_login_challenges"."expires_at" > "admin_login_challenges"."created_at" AND "admin_login_challenges"."expires_at" <= "admin_login_challenges"."created_at" + interval '10 minutes')
);
--> statement-breakpoint
CREATE TABLE "admin_recovery_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"code_hash" text NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_recovery_codes_hash_shape" CHECK ("admin_recovery_codes"."code_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "two_factor_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "admin_audit_events" ADD CONSTRAINT "admin_audit_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_credentials" ADD CONSTRAINT "admin_credentials_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_enrolment_codes" ADD CONSTRAINT "admin_enrolment_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_login_challenges" ADD CONSTRAINT "admin_login_challenges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_recovery_codes" ADD CONSTRAINT "admin_recovery_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_audit_events_user_idx" ON "admin_audit_events" USING btree ("user_id","occurred_at");--> statement-breakpoint
CREATE INDEX "admin_audit_events_time_idx" ON "admin_audit_events" USING btree ("occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "admin_login_challenges_token_hash_unique" ON "admin_login_challenges" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "admin_login_challenges_user_idx" ON "admin_login_challenges" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "admin_recovery_codes_code_hash_unique" ON "admin_recovery_codes" USING btree ("code_hash");--> statement-breakpoint
CREATE INDEX "admin_recovery_codes_user_idx" ON "admin_recovery_codes" USING btree ("user_id");--> statement-breakpoint
-- The audit trail is append-only. The one allowed change is the foreign key
-- nulling user_id when an account is erased (ON DELETE SET NULL), with
-- everything else, attribution included, unchanged. Anything else, every
-- row removal and every table wipe is refused, naming admin_audit_events_append_only.
CREATE FUNCTION "admin_audit_events_no_update"() RETURNS trigger AS $$
BEGIN
  IF NEW.user_id IS NULL AND OLD.user_id IS NOT NULL
     AND NEW.id = OLD.id AND NEW.event_type = OLD.event_type
     AND NEW.outcome = OLD.outcome
     AND NEW.attribution = OLD.attribution
     AND NEW.fingerprint IS NOT DISTINCT FROM OLD.fingerprint
     AND NEW.occurred_at = OLD.occurred_at THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'admin_audit_events is history and cannot be updated'
    USING ERRCODE = 'check_violation', CONSTRAINT = 'admin_audit_events_append_only';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "admin_audit_events_no_update"
  BEFORE UPDATE ON "admin_audit_events"
  FOR EACH ROW EXECUTE FUNCTION "admin_audit_events_no_update"();
--> statement-breakpoint
CREATE FUNCTION "admin_audit_events_no_remove"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'admin_audit_events is history and cannot be removed'
    USING ERRCODE = 'check_violation', CONSTRAINT = 'admin_audit_events_append_only';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "admin_audit_events_no_remove_row"
  BEFORE DELETE ON "admin_audit_events"
  FOR EACH ROW EXECUTE FUNCTION "admin_audit_events_no_remove"();
--> statement-breakpoint
CREATE TRIGGER "admin_audit_events_no_remove_all"
  BEFORE TRUNCATE ON "admin_audit_events"
  FOR EACH STATEMENT EXECUTE FUNCTION "admin_audit_events_no_remove"();
--> statement-breakpoint
-- A change of role ends the account's sessions, whoever or whatever made it
-- (the promote script, the bootstrap, or a hand-written UPDATE). Without this a
-- demoted-then-promoted account would revive a session from before.
CREATE FUNCTION "users_role_change_revokes_sessions"() RETURNS trigger AS $$
BEGIN
  UPDATE sessions SET revoked_at = now()
   WHERE user_id = NEW.id AND revoked_at IS NULL;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "users_role_change_revokes_sessions"
  AFTER UPDATE OF "role" ON "users"
  FOR EACH ROW WHEN (OLD."role" IS DISTINCT FROM NEW."role")
  EXECUTE FUNCTION "users_role_change_revokes_sessions"();
