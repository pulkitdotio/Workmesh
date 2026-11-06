CREATE TABLE "ai_generation_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"model" varchar(120) NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"error_code" varchar(64),
	CONSTRAINT "generation_status_valid" CHECK ("ai_generation_attempts"."status" in ('reserved','succeeded','failed')),
	CONSTRAINT "generation_provider_valid" CHECK ("ai_generation_attempts"."provider" in ('mock','gemini') and "ai_generation_attempts"."model" ~ '^[a-z0-9][a-z0-9._-]{0,119}$'),
	CONSTRAINT "generation_lease_valid" CHECK ("ai_generation_attempts"."expires_at" > "ai_generation_attempts"."created_at" and "ai_generation_attempts"."expires_at" <= "ai_generation_attempts"."created_at" + interval '120 seconds'),
	CONSTRAINT "generation_result_valid" CHECK (("ai_generation_attempts"."status"='reserved' and "ai_generation_attempts"."finished_at" is null and "ai_generation_attempts"."error_code" is null) or ("ai_generation_attempts"."status"='succeeded' and "ai_generation_attempts"."finished_at" >= "ai_generation_attempts"."created_at" and "ai_generation_attempts"."finished_at" is not null and "ai_generation_attempts"."error_code" is null) or ("ai_generation_attempts"."status"='failed' and "ai_generation_attempts"."finished_at" >= "ai_generation_attempts"."created_at" and "ai_generation_attempts"."finished_at" is not null and "ai_generation_attempts"."error_code" ~ '^[A-Z_]{1,64}$' and "ai_generation_attempts"."error_code" is not null))
);
--> statement-breakpoint
ALTER TABLE "ai_generation_attempts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "plan_proposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"target_project_id" uuid,
	"created_by" uuid NOT NULL,
	"brief" text NOT NULL,
	"proposed_plan" jsonb,
	"status" text DEFAULT 'pending' NOT NULL,
	"provider" text NOT NULL,
	"model" varchar(120) NOT NULL,
	"schema_version" varchar(40) NOT NULL,
	"prompt_version" varchar(40) NOT NULL,
	"error_code" varchar(64),
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"rejected_by" uuid,
	"rejected_at" timestamp with time zone,
	"created_resource_map" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proposals_new_project_only" CHECK ("plan_proposals"."target_project_id" is null),
	CONSTRAINT "proposals_brief_valid" CHECK (length(btrim("plan_proposals"."brief")) between 1 and 5000),
	CONSTRAINT "proposals_status_valid" CHECK ("plan_proposals"."status" in ('pending','approved','rejected','failed')),
	CONSTRAINT "proposals_provider_valid" CHECK ("plan_proposals"."provider" in ('mock','gemini') and "plan_proposals"."model" ~ '^[a-z0-9][a-z0-9._-]{0,119}$'),
	CONSTRAINT "proposals_versions_valid" CHECK ("plan_proposals"."schema_version" ~ '^[a-z0-9-]{1,40}$' and "plan_proposals"."prompt_version" ~ '^[a-z0-9-]{1,40}$'),
	CONSTRAINT "proposals_plan_valid" CHECK (("plan_proposals"."status" = 'failed' and "plan_proposals"."proposed_plan" is null and "plan_proposals"."error_code" is not null) or ("plan_proposals"."status" <> 'failed' and jsonb_typeof("plan_proposals"."proposed_plan") = 'object' and "plan_proposals"."proposed_plan" is not null and "plan_proposals"."error_code" is null and octet_length("plan_proposals"."proposed_plan"::text) <= 131072)),
	CONSTRAINT "proposals_decision_valid" CHECK (("plan_proposals"."status" = 'approved' and "plan_proposals"."approved_by" is not null and "plan_proposals"."approved_at" is not null and "plan_proposals"."approved_at" >= "plan_proposals"."created_at" and "plan_proposals"."rejected_by" is null and "plan_proposals"."rejected_at" is null and "plan_proposals"."created_resource_map" is not null and jsonb_typeof("plan_proposals"."created_resource_map") = 'object' and octet_length("plan_proposals"."created_resource_map"::text) <= 16384) or ("plan_proposals"."status" = 'rejected' and "plan_proposals"."rejected_by" is not null and "plan_proposals"."rejected_at" is not null and "plan_proposals"."rejected_at" >= "plan_proposals"."created_at" and "plan_proposals"."approved_by" is null and "plan_proposals"."approved_at" is null and "plan_proposals"."created_resource_map" is null) or ("plan_proposals"."status" in ('pending','failed') and "plan_proposals"."approved_by" is null and "plan_proposals"."approved_at" is null and "plan_proposals"."rejected_by" is null and "plan_proposals"."rejected_at" is null and "plan_proposals"."created_resource_map" is null))
);
--> statement-breakpoint
ALTER TABLE "plan_proposals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ai_generation_attempts" ADD CONSTRAINT "ai_generation_attempts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_generation_attempts" ADD CONSTRAINT "ai_generation_attempts_actor_user_id_profiles_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_proposals" ADD CONSTRAINT "plan_proposals_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_proposals" ADD CONSTRAINT "plan_proposals_created_by_profiles_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_proposals" ADD CONSTRAINT "plan_proposals_approved_by_profiles_user_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_proposals" ADD CONSTRAINT "plan_proposals_rejected_by_profiles_user_id_fk" FOREIGN KEY ("rejected_by") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_proposals" ADD CONSTRAINT "proposals_target_scope_fk" FOREIGN KEY ("workspace_id","target_project_id") REFERENCES "public"."projects"("workspace_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "generation_one_reserved_workspace_idx" ON "ai_generation_attempts" USING btree ("workspace_id") WHERE "ai_generation_attempts"."status" = 'reserved';--> statement-breakpoint
CREATE INDEX "generation_workspace_created_idx" ON "ai_generation_attempts" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "generation_workspace_actor_created_idx" ON "ai_generation_attempts" USING btree ("workspace_id","actor_user_id","created_at");--> statement-breakpoint
CREATE INDEX "generation_actor_idx" ON "ai_generation_attempts" USING btree ("actor_user_id");--> statement-breakpoint
CREATE INDEX "proposals_workspace_id_idx" ON "plan_proposals" USING btree ("workspace_id","id");--> statement-breakpoint
CREATE INDEX "proposals_workspace_status_id_idx" ON "plan_proposals" USING btree ("workspace_id","status","id");--> statement-breakpoint
CREATE INDEX "proposals_target_idx" ON "plan_proposals" USING btree ("workspace_id","target_project_id");--> statement-breakpoint
CREATE INDEX "proposals_creator_idx" ON "plan_proposals" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "proposals_approver_idx" ON "plan_proposals" USING btree ("approved_by");--> statement-breakpoint
CREATE INDEX "proposals_rejecter_idx" ON "plan_proposals" USING btree ("rejected_by");
--> statement-breakpoint
REVOKE ALL ON TABLE public.plan_proposals, public.ai_generation_attempts FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE FUNCTION public.ai_proposal_identity()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
    OR NEW.target_project_id IS DISTINCT FROM OLD.target_project_id OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.brief IS DISTINCT FROM OLD.brief OR NEW.proposed_plan IS DISTINCT FROM OLD.proposed_plan
    OR NEW.provider IS DISTINCT FROM OLD.provider OR NEW.model IS DISTINCT FROM OLD.model
    OR NEW.schema_version IS DISTINCT FROM OLD.schema_version OR NEW.prompt_version IS DISTINCT FROM OLD.prompt_version
    OR NEW.error_code IS DISTINCT FROM OLD.error_code OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'proposal_identity_immutable';
  END IF;
  IF NEW IS NOT DISTINCT FROM OLD THEN RETURN NEW; END IF;
  IF OLD.status <> 'pending' OR NEW.status NOT IN ('approved','rejected') OR NEW.updated_at < OLD.updated_at THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'proposal_transition_invalid';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER proposals_identity_immutable BEFORE UPDATE ON public.plan_proposals
FOR EACH ROW EXECUTE FUNCTION public.ai_proposal_identity();
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.ai_proposal_identity() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE FUNCTION public.ai_generation_identity()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
    OR NEW.actor_user_id IS DISTINCT FROM OLD.actor_user_id OR NEW.provider IS DISTINCT FROM OLD.provider
    OR NEW.model IS DISTINCT FROM OLD.model OR NEW.created_at IS DISTINCT FROM OLD.created_at
    OR NEW.expires_at IS DISTINCT FROM OLD.expires_at THEN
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
CREATE TRIGGER generation_identity_immutable BEFORE UPDATE ON public.ai_generation_attempts
FOR EACH ROW EXECUTE FUNCTION public.ai_generation_identity();
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.ai_generation_identity() FROM PUBLIC, anon, authenticated;
