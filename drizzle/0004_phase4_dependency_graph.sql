CREATE TABLE "task_dependencies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"prerequisite_task_id" uuid NOT NULL,
	"dependent_task_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dependencies_no_self" CHECK ("task_dependencies"."prerequisite_task_id" <> "task_dependencies"."dependent_task_id")
);
--> statement-breakpoint
ALTER TABLE "task_dependencies" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "task_dependencies" ADD CONSTRAINT "task_dependencies_created_by_profiles_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_dependencies" ADD CONSTRAINT "dependencies_prerequisite_scope_fk" FOREIGN KEY ("workspace_id","project_id","prerequisite_task_id") REFERENCES "public"."tasks"("workspace_id","project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_dependencies" ADD CONSTRAINT "dependencies_dependent_scope_fk" FOREIGN KEY ("workspace_id","project_id","dependent_task_id") REFERENCES "public"."tasks"("workspace_id","project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "dependencies_edge_unique" ON "task_dependencies" USING btree ("project_id","prerequisite_task_id","dependent_task_id");--> statement-breakpoint
CREATE INDEX "dependencies_outgoing_idx" ON "task_dependencies" USING btree ("workspace_id","project_id","prerequisite_task_id","dependent_task_id");--> statement-breakpoint
CREATE INDEX "dependencies_incoming_idx" ON "task_dependencies" USING btree ("workspace_id","project_id","dependent_task_id","prerequisite_task_id");--> statement-breakpoint
CREATE INDEX "dependencies_scope_id_idx" ON "task_dependencies" USING btree ("workspace_id","project_id","id");--> statement-breakpoint
CREATE INDEX "dependencies_created_by_idx" ON "task_dependencies" USING btree ("created_by");
--> statement-breakpoint
REVOKE ALL ON TABLE public.task_dependencies FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE FUNCTION public.ai_dependency_identity()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF NEW IS DISTINCT FROM OLD THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'dependency_immutable';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER dependencies_identity_immutable BEFORE UPDATE ON public.task_dependencies
FOR EACH ROW EXECUTE FUNCTION public.ai_dependency_identity();
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.ai_dependency_identity() FROM PUBLIC, anon, authenticated;
