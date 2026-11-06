CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" varchar(160) NOT NULL,
	"description" text,
	"status" text DEFAULT 'planned' NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "projects_name_valid" CHECK (length(btrim("projects"."name")) between 1 and 160),
	CONSTRAINT "projects_description_valid" CHECK ("projects"."description" is null or length("projects"."description") <= 4000),
	CONSTRAINT "projects_status_valid" CHECK ("projects"."status" in ('planned', 'active', 'on_hold', 'completed'))
);
--> statement-breakpoint
ALTER TABLE "projects" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "task_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "comments_body_valid" CHECK (length(btrim("task_comments"."body")) between 1 and 2000)
);
--> statement-breakpoint
ALTER TABLE "task_comments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"title" varchar(200) NOT NULL,
	"description" text,
	"status" text DEFAULT 'todo' NOT NULL,
	"priority" text DEFAULT 'medium' NOT NULL,
	"due_at" timestamp with time zone,
	"assignee_id" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "tasks_title_valid" CHECK (length(btrim("tasks"."title")) between 1 and 200),
	CONSTRAINT "tasks_description_valid" CHECK ("tasks"."description" is null or length("tasks"."description") <= 4000),
	CONSTRAINT "tasks_status_valid" CHECK ("tasks"."status" in ('todo', 'in_progress', 'blocked', 'done')),
	CONSTRAINT "tasks_priority_valid" CHECK ("tasks"."priority" in ('low', 'medium', 'high', 'urgent')),
	CONSTRAINT "tasks_completion_valid" CHECK (("tasks"."status" = 'done') = ("tasks"."completed_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "tasks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- Referenced unique indexes must exist before composite foreign keys are added.
CREATE UNIQUE INDEX "projects_workspace_id_unique" ON "projects" USING btree ("workspace_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "tasks_scope_id_unique" ON "tasks" USING btree ("workspace_id","project_id","id");--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_created_by_profiles_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_comments" ADD CONSTRAINT "task_comments_author_id_profiles_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_comments" ADD CONSTRAINT "comments_task_scope_fk" FOREIGN KEY ("workspace_id","project_id","task_id") REFERENCES "public"."tasks"("workspace_id","project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_created_by_profiles_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_project_scope_fk" FOREIGN KEY ("workspace_id","project_id") REFERENCES "public"."projects"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assignee_membership_fk" FOREIGN KEY ("workspace_id","assignee_id") REFERENCES "public"."workspace_memberships"("workspace_id","user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "projects_workspace_updated_idx" ON "projects" USING btree ("workspace_id","updated_at");--> statement-breakpoint
CREATE INDEX "projects_workspace_status_id_idx" ON "projects" USING btree ("workspace_id","status","id");--> statement-breakpoint
CREATE INDEX "projects_created_by_idx" ON "projects" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "comments_scope_created_idx" ON "task_comments" USING btree ("workspace_id","project_id","task_id","created_at","id");--> statement-breakpoint
CREATE INDEX "comments_author_idx" ON "task_comments" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "tasks_scope_status_due_idx" ON "tasks" USING btree ("workspace_id","project_id","status","due_at");--> statement-breakpoint
CREATE INDEX "tasks_scope_priority_id_idx" ON "tasks" USING btree ("workspace_id","project_id","priority","id");--> statement-breakpoint
CREATE INDEX "tasks_assignee_status_idx" ON "tasks" USING btree ("assignee_id","status");--> statement-breakpoint
CREATE INDEX "tasks_created_by_idx" ON "tasks" USING btree ("created_by");
--> statement-breakpoint
REVOKE ALL ON TABLE public.projects, public.tasks, public.task_comments FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE FUNCTION public.ai_work_item_identity()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
    OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'work_item_identity_immutable';
  END IF;
  IF TG_TABLE_NAME = 'task_comments' THEN
    IF NEW.project_id IS DISTINCT FROM OLD.project_id OR NEW.task_id IS DISTINCT FROM OLD.task_id
      OR NEW.author_id IS DISTINCT FROM OLD.author_id THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'comment_identity_immutable';
    END IF;
  ELSE
    IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'creator_immutable';
    END IF;
    IF TG_TABLE_NAME = 'tasks' THEN
      IF NEW.project_id IS DISTINCT FROM OLD.project_id THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'task_project_immutable';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER projects_identity_immutable BEFORE UPDATE ON public.projects
FOR EACH ROW EXECUTE FUNCTION public.ai_work_item_identity();
--> statement-breakpoint
CREATE TRIGGER tasks_identity_immutable BEFORE UPDATE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.ai_work_item_identity();
--> statement-breakpoint
CREATE TRIGGER comments_identity_immutable BEFORE UPDATE ON public.task_comments
FOR EACH ROW EXECUTE FUNCTION public.ai_work_item_identity();
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.ai_work_item_identity() FROM PUBLIC, anon, authenticated;
