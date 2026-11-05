-- Custom SQL migration file, put your code below! --
-- Narrow Phase 1 Data API surface: all application access is through the backend.
-- RLS is enabled in 0000, with no policies. Revoke default Supabase table grants too.
REVOKE ALL ON TABLE public.profiles, public.workspaces,
  public.workspace_memberships, public.audit_events FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE FUNCTION public.ai_work_assert_owner(target_workspace uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE creator uuid;
BEGIN
  -- Serializes checks against the workspace; deletion cascades are allowed.
  SELECT created_by INTO creator FROM public.workspaces
    WHERE id = target_workspace FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.workspace_memberships
    WHERE workspace_id = target_workspace AND user_id = creator AND role = 'owner'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'workspace_owner_required';
  END IF;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION public.ai_work_check_owner()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF TG_TABLE_NAME = 'workspaces' THEN
    PERFORM public.ai_work_assert_owner(NEW.id);
  ELSE
    IF TG_OP <> 'INSERT' THEN PERFORM public.ai_work_assert_owner(OLD.workspace_id); END IF;
    IF TG_OP <> 'DELETE' THEN PERFORM public.ai_work_assert_owner(NEW.workspace_id); END IF;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER workspaces_owner_required
AFTER INSERT OR UPDATE ON public.workspaces DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION public.ai_work_check_owner();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER memberships_owner_required
AFTER INSERT OR UPDATE OR DELETE ON public.workspace_memberships DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION public.ai_work_check_owner();
--> statement-breakpoint
CREATE FUNCTION public.ai_work_immutable_identity()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF TG_TABLE_NAME = 'workspaces' THEN
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'workspace_identity_immutable';
    END IF;
  ELSE
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'membership_identity_immutable';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER workspaces_identity_immutable BEFORE UPDATE ON public.workspaces
FOR EACH ROW EXECUTE FUNCTION public.ai_work_immutable_identity();
--> statement-breakpoint
CREATE TRIGGER memberships_identity_immutable BEFORE UPDATE ON public.workspace_memberships
FOR EACH ROW EXECUTE FUNCTION public.ai_work_immutable_identity();
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.ai_work_assert_owner(uuid), public.ai_work_check_owner(),
  public.ai_work_immutable_identity() FROM PUBLIC, anon, authenticated;
