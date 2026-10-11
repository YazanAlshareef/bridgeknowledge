-- Hand-written (D-0038 review). An approval only moves forward: pending can be
-- decided or cancelled, an approved one can be spent or cancelled, nothing else
-- moves, and once decided it can no longer be pointed at another execution or
-- action or given a longer life. The application already behaves this way;
-- this makes a stray UPDATE unable to re-arm a spent approval.
CREATE FUNCTION "ai_agent_approvals_forward_only"() RETURNS trigger AS $$
BEGIN
  IF NEW.agent_id IS DISTINCT FROM OLD.agent_id
     OR NEW.execution_id IS DISTINCT FROM OLD.execution_id
     OR NEW.action_key IS DISTINCT FROM OLD.action_key THEN
    RAISE EXCEPTION 'ai_agent_approvals: agent, execution and action cannot change'
      USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.status <> 'pending' AND NEW.expires_at IS DISTINCT FROM OLD.expires_at THEN
    RAISE EXCEPTION 'ai_agent_approvals: a decided approval keeps its expiry'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'pending' AND NEW.status IN ('approved', 'rejected', 'cancelled'))
    OR (OLD.status = 'approved' AND NEW.status IN ('consumed', 'cancelled'))
  ) THEN
    RAISE EXCEPTION 'ai_agent_approvals: cannot go from % to %', OLD.status, NEW.status
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "ai_agent_approvals_forward_only"
  BEFORE UPDATE ON "ai_agent_approvals"
  FOR EACH ROW EXECUTE FUNCTION "ai_agent_approvals_forward_only"();
