-- Approved copy is frozen in the database, not only in the service (D-0050).
-- Once a draft is approved, published or rejected its title and body can no
-- longer change, whoever writes to the table. Moving a draft out of `draft`
-- (approve, reject) is unaffected: the trigger only looks at text changes on a
-- row whose OLD status is not `draft`.
CREATE FUNCTION "marketing_drafts_freeze_copy"() RETURNS trigger AS $$
BEGIN
  IF OLD.status <> 'draft'
     AND (NEW.title IS DISTINCT FROM OLD.title
          OR NEW.body IS DISTINCT FROM OLD.body) THEN
    RAISE EXCEPTION 'marketing_drafts copy is frozen once a draft is no longer a draft'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "marketing_drafts_freeze_copy"
  BEFORE UPDATE ON "marketing_drafts"
  FOR EACH ROW EXECUTE FUNCTION "marketing_drafts_freeze_copy"();
