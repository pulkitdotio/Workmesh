ALTER TABLE "ai_generation_attempts" ADD COLUMN "operation" text DEFAULT 'plan' NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_generation_attempts" ADD CONSTRAINT "generation_operation_valid" CHECK ("ai_generation_attempts"."operation" in ('plan','health','ask'));
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.ai_generation_identity()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
    OR NEW.actor_user_id IS DISTINCT FROM OLD.actor_user_id OR NEW.provider IS DISTINCT FROM OLD.provider
    OR NEW.model IS DISTINCT FROM OLD.model OR NEW.operation IS DISTINCT FROM OLD.operation
    OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.expires_at IS DISTINCT FROM OLD.expires_at THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'generation_identity_immutable';
  END IF;
  IF NEW IS NOT DISTINCT FROM OLD THEN RETURN NEW; END IF;
  IF OLD.status <> 'reserved' OR NEW.status NOT IN ('succeeded','failed') THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'generation_transition_invalid';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.ai_generation_identity() FROM PUBLIC, anon, authenticated;
