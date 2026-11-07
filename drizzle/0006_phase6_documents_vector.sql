CREATE SCHEMA IF NOT EXISTS extensions;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname='vector' AND n.nspname='extensions') THEN
    RAISE EXCEPTION 'vector extension must be installed in extensions';
  END IF;
END $$;
--> statement-breakpoint
CREATE TABLE "document_chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"document_version" integer NOT NULL,
	"document_hash" varchar(64) NOT NULL,
	"index_id" uuid NOT NULL,
	"chunk_index" integer NOT NULL,
	"chunk_text" text NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"embedding" extensions.vector(768) NOT NULL,
	"embedding_provider" text NOT NULL,
	"embedding_model" varchar(120) NOT NULL,
	"embedding_space" varchar(200) NOT NULL,
	"dimensions" integer DEFAULT 768 NOT NULL,
	"chunker_version" varchar(40) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chunks_text_valid" CHECK (length(btrim("document_chunks"."chunk_text")) between 1 and 900 and octet_length("document_chunks"."chunk_text")<=1800 and "document_chunks"."chunk_index" between 0 and 31),
	CONSTRAINT "chunks_hash_valid" CHECK ("document_chunks"."content_hash"=encode(sha256(convert_to("document_chunks"."chunk_text",'UTF8')),'hex')),
	CONSTRAINT "chunks_vector_valid" CHECK ("document_chunks"."dimensions"=768 and extensions.vector_dims("document_chunks"."embedding")=768 and extensions.vector_norm("document_chunks"."embedding") between 0.999 and 1.001),
	CONSTRAINT "chunks_profile_valid" CHECK ((("document_chunks"."embedding_provider"='mock' and "document_chunks"."embedding_model"='mock-token-hash-v1') or ("document_chunks"."embedding_provider"='gemini' and "document_chunks"."embedding_model"='gemini-embedding-001')) and "document_chunks"."embedding_space"="document_chunks"."embedding_provider"||':'||"document_chunks"."embedding_model"||':768:retrieval-v1:l2-v1' and "document_chunks"."chunker_version"='paragraph-v1')
);
--> statement-breakpoint
ALTER TABLE "document_chunks" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"project_id" uuid,
	"title" varchar(180) NOT NULL,
	"body" text NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"content_version" integer DEFAULT 1 NOT NULL,
	"index_status" text DEFAULT 'pending' NOT NULL,
	"index_error_code" varchar(64),
	"index_token" uuid,
	"index_lease_expires_at" timestamp with time zone,
	"indexed_token" uuid,
	"index_provider" text,
	"index_model" varchar(120),
	"index_space" varchar(200),
	"chunker_version" varchar(40),
	"indexed_chunk_count" integer DEFAULT 0 NOT NULL,
	"indexed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documents_title_valid" CHECK (length(btrim("documents"."title")) between 1 and 180),
	CONSTRAINT "documents_body_valid" CHECK (length(btrim("documents"."body")) between 1 and 20000 and octet_length("documents"."body")<=40000),
	CONSTRAINT "documents_hash_valid" CHECK ("documents"."content_hash"=encode(sha256(convert_to("documents"."body",'UTF8')),'hex') and "documents"."content_version">=1),
	CONSTRAINT "documents_index_profile_valid" CHECK (("documents"."index_provider" is null and "documents"."index_model" is null and "documents"."index_space" is null and "documents"."chunker_version" is null) or ("documents"."index_provider" is not null and "documents"."index_model" is not null and "documents"."index_space" is not null and "documents"."chunker_version" is not null and (("documents"."index_provider"='mock' and "documents"."index_model"='mock-token-hash-v1') or ("documents"."index_provider"='gemini' and "documents"."index_model"='gemini-embedding-001')) and "documents"."index_space"="documents"."index_provider"||':'||"documents"."index_model"||':768:retrieval-v1:l2-v1' and "documents"."chunker_version"='paragraph-v1')),
	CONSTRAINT "documents_index_state_valid" CHECK (
    ("documents"."index_status"='pending' and "documents"."index_error_code" is null and "documents"."index_token" is null and "documents"."index_lease_expires_at" is null and "documents"."indexed_token" is null and "documents"."indexed_at" is null and "documents"."indexed_chunk_count"=0 and "documents"."index_provider" is null) or
    ("documents"."index_status"='indexing' and "documents"."index_error_code" is null and "documents"."index_token" is not null and "documents"."index_lease_expires_at" is not null and "documents"."indexed_token" is null and "documents"."indexed_at" is null and "documents"."indexed_chunk_count"=0 and "documents"."index_provider" is not null) or
    ("documents"."index_status"='indexed' and "documents"."index_error_code" is null and "documents"."index_token" is null and "documents"."index_lease_expires_at" is null and "documents"."indexed_token" is not null and "documents"."indexed_at" is not null and "documents"."indexed_chunk_count" between 1 and 32 and "documents"."index_provider" is not null) or
    ("documents"."index_status"='failed' and "documents"."index_error_code" is not null and "documents"."index_error_code" ~ '^[A-Z_]{1,64}$' and "documents"."index_token" is null and "documents"."index_lease_expires_at" is null and "documents"."indexed_token" is null and "documents"."indexed_at" is null and "documents"."indexed_chunk_count"=0))
);
--> statement-breakpoint
ALTER TABLE "documents" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE TABLE "embedding_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"document_id" uuid,
	"content_version" integer,
	"content_hash" varchar(64),
	"provider" text NOT NULL,
	"model" varchar(120) NOT NULL,
	"space" varchar(200) NOT NULL,
	"units" integer NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"error_code" varchar(64),
	CONSTRAINT "embedding_kind_valid" CHECK (("embedding_attempts"."kind"='search' and "embedding_attempts"."document_id" is null and "embedding_attempts"."content_version" is null and "embedding_attempts"."content_hash" is null and "embedding_attempts"."units"=1) or ("embedding_attempts"."kind"='index' and "embedding_attempts"."document_id" is not null and "embedding_attempts"."content_version" is not null and "embedding_attempts"."content_hash" is not null and "embedding_attempts"."content_version">=1 and "embedding_attempts"."content_hash" ~ '^[0-9a-f]{64}$')),
	CONSTRAINT "embedding_provider_valid" CHECK ((("embedding_attempts"."provider"='mock' and "embedding_attempts"."model"='mock-token-hash-v1') or ("embedding_attempts"."provider"='gemini' and "embedding_attempts"."model"='gemini-embedding-001')) and "embedding_attempts"."space"="embedding_attempts"."provider"||':'||"embedding_attempts"."model"||':768:retrieval-v1:l2-v1'),
	CONSTRAINT "embedding_units_valid" CHECK ("embedding_attempts"."units" between 1 and 32),
	CONSTRAINT "embedding_lease_valid" CHECK ("embedding_attempts"."expires_at">"embedding_attempts"."created_at" and "embedding_attempts"."expires_at"<="embedding_attempts"."created_at"+interval '120 seconds'),
	CONSTRAINT "embedding_result_valid" CHECK (("embedding_attempts"."status"='reserved' and "embedding_attempts"."finished_at" is null and "embedding_attempts"."error_code" is null) or ("embedding_attempts"."status"='succeeded' and "embedding_attempts"."finished_at" is not null and "embedding_attempts"."error_code" is null) or ("embedding_attempts"."status"='failed' and "embedding_attempts"."finished_at" is not null and "embedding_attempts"."error_code" is not null and "embedding_attempts"."error_code" ~ '^[A-Z_]{1,64}$'))
);
--> statement-breakpoint
ALTER TABLE "embedding_attempts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE UNIQUE INDEX "chunks_version_index_unique" ON "document_chunks" USING btree ("document_id","document_version","chunk_index");
--> statement-breakpoint
CREATE INDEX "chunks_workspace_document_idx" ON "document_chunks" USING btree ("workspace_id","document_id");
--> statement-breakpoint
CREATE INDEX "chunks_attempt_idx" ON "document_chunks" USING btree ("workspace_id","index_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "documents_workspace_id_unique" ON "documents" USING btree ("workspace_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "documents_version_unique" ON "documents" USING btree ("workspace_id","id","content_version","content_hash");
--> statement-breakpoint
CREATE INDEX "documents_workspace_id_idx" ON "documents" USING btree ("workspace_id","id");
--> statement-breakpoint
CREATE INDEX "documents_project_idx" ON "documents" USING btree ("workspace_id","project_id");
--> statement-breakpoint
CREATE INDEX "documents_creator_idx" ON "documents" USING btree ("created_by");
--> statement-breakpoint
CREATE INDEX "documents_updater_idx" ON "documents" USING btree ("updated_by");
--> statement-breakpoint
CREATE INDEX "documents_active_token_idx" ON "documents" USING btree ("workspace_id","index_token");
--> statement-breakpoint
CREATE INDEX "documents_indexed_token_idx" ON "documents" USING btree ("workspace_id","indexed_token");
--> statement-breakpoint
CREATE UNIQUE INDEX "embedding_workspace_id_unique" ON "embedding_attempts" USING btree ("workspace_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "embedding_one_reserved_workspace_idx" ON "embedding_attempts" USING btree ("workspace_id") WHERE "embedding_attempts"."status"='reserved';
--> statement-breakpoint
CREATE INDEX "embedding_workspace_created_idx" ON "embedding_attempts" USING btree ("workspace_id","created_at");
--> statement-breakpoint
CREATE INDEX "embedding_actor_created_idx" ON "embedding_attempts" USING btree ("actor_user_id","created_at");
--> statement-breakpoint
ALTER TABLE "document_chunks" ADD CONSTRAINT "chunks_document_version_fk" FOREIGN KEY ("workspace_id","document_id","document_version","document_hash") REFERENCES "public"."documents"("workspace_id","id","content_version","content_hash") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_chunks" ADD CONSTRAINT "chunks_attempt_scope_fk" FOREIGN KEY ("workspace_id","index_id") REFERENCES "public"."embedding_attempts"("workspace_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_created_by_profiles_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_updated_by_profiles_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_project_scope_fk" FOREIGN KEY ("workspace_id","project_id") REFERENCES "public"."projects"("workspace_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_active_attempt_fk" FOREIGN KEY ("workspace_id","index_token") REFERENCES "public"."embedding_attempts"("workspace_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_indexed_attempt_fk" FOREIGN KEY ("workspace_id","indexed_token") REFERENCES "public"."embedding_attempts"("workspace_id","id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "embedding_attempts" ADD CONSTRAINT "embedding_attempts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "embedding_attempts" ADD CONSTRAINT "embedding_attempts_actor_user_id_profiles_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
REVOKE ALL ON public.documents, public.document_chunks, public.embedding_attempts FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE FUNCTION public.ai_document_identity() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF TG_TABLE_NAME='document_chunks' THEN
    IF NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'immutable document chunk' USING ERRCODE='23514'; END IF;
  ELSE
    IF ROW(NEW.id,NEW.workspace_id,NEW.created_by,NEW.created_at) IS DISTINCT FROM ROW(OLD.id,OLD.workspace_id,OLD.created_by,OLD.created_at) THEN RAISE EXCEPTION 'immutable document identity' USING ERRCODE='23514'; END IF;
    IF NEW.body IS DISTINCT FROM OLD.body THEN
      IF NEW.content_version<>OLD.content_version+1 OR NEW.index_status<>'pending' THEN RAISE EXCEPTION 'content change must invalidate index' USING ERRCODE='23514'; END IF;
    ELSIF ROW(NEW.content_version,NEW.content_hash) IS DISTINCT FROM ROW(OLD.content_version,OLD.content_hash) THEN RAISE EXCEPTION 'immutable content version' USING ERRCODE='23514'; END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER document_identity BEFORE UPDATE ON public.documents FOR EACH ROW EXECUTE FUNCTION public.ai_document_identity();
--> statement-breakpoint
CREATE TRIGGER chunk_identity BEFORE UPDATE ON public.document_chunks FOR EACH ROW EXECUTE FUNCTION public.ai_document_identity();
--> statement-breakpoint
CREATE FUNCTION public.ai_embedding_identity() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF ROW(NEW.id,NEW.workspace_id,NEW.actor_user_id,NEW.kind,NEW.document_id,NEW.content_version,NEW.content_hash,NEW.provider,NEW.model,NEW.space,NEW.units,NEW.created_at,NEW.expires_at)
    IS DISTINCT FROM ROW(OLD.id,OLD.workspace_id,OLD.actor_user_id,OLD.kind,OLD.document_id,OLD.content_version,OLD.content_hash,OLD.provider,OLD.model,OLD.space,OLD.units,OLD.created_at,OLD.expires_at)
    OR OLD.status<>'reserved' OR NEW.status NOT IN ('succeeded','failed') THEN RAISE EXCEPTION 'immutable embedding attempt' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER embedding_identity BEFORE UPDATE ON public.embedding_attempts FOR EACH ROW EXECUTE FUNCTION public.ai_embedding_identity();
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.ai_document_identity(),public.ai_embedding_identity() FROM PUBLIC,anon,authenticated;
