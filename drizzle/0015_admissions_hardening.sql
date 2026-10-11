ALTER TABLE "admissions_enquiries" ADD CONSTRAINT "admissions_enquiries_sent_has_approval" CHECK ("admissions_enquiries"."sent_at" IS NULL OR "admissions_enquiries"."approved_at" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "admissions_enquiries" ADD CONSTRAINT "admissions_enquiries_subject_one_line" CHECK (position(chr(10) in "admissions_enquiries"."subject") = 0 AND position(chr(13) in "admissions_enquiries"."subject") = 0);
--> statement-breakpoint
-- Hand-written (D-0040). Replaces the freeze trigger of 0014, which a single
-- UPDATE could get around: it only blocked a text change while approved_at stayed
-- the same. Now: while an approval stands the text cannot change, whatever else
-- the statement does to approved_at (the only way through is to clear the
-- approval, which the CHECKs then make an unapproved state), and once an enquiry
-- has been marked sent its text can never change, even after it is closed.
CREATE OR REPLACE FUNCTION "admissions_enquiries_freeze_approved"() RETURNS trigger AS $$
BEGIN
  IF (NEW.subject IS DISTINCT FROM OLD.subject OR NEW.body IS DISTINCT FROM OLD.body) THEN
    IF OLD.sent_at IS NOT NULL THEN
      RAISE EXCEPTION 'a sent enquiry cannot be edited'
        USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.approved_at IS NOT NULL AND NEW.approved_at IS NOT NULL THEN
      RAISE EXCEPTION 'an approved enquiry cannot be edited; withdraw the approval first'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
