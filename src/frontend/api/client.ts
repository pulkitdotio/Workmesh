import { browserAuth } from "@/frontend/auth/client";
import { ClientError, responseError } from "./errors";
import type { Input, Operation, Reply, Schema } from "./types";

type Query = Record<string, string | number | undefined>;
const id = (value: string) => encodeURIComponent(value);
const w = (workspace: string) => `/api/workspaces/${id(workspace)}`;
const p = (workspace: string, project: string) =>
  `${w(workspace)}/projects/${id(project)}`;
const t = (workspace: string, project: string, task: string) =>
  `${p(workspace, project)}/tasks/${id(task)}`;
const d = (workspace: string, document: string) =>
  `${w(workspace)}/documents/${id(document)}`;
const proposal = (workspace: string, value: string) =>
  `${w(workspace)}/ai/plan-proposals/${id(value)}`;
export const queryString = (query: Query = {}) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query))
    if (value !== undefined && value !== "") params.set(key, String(value));
  return params.size ? `?${params}` : "";
};

export function createRequester(options: {
  token: () => Promise<string | null>;
  fetcher?: typeof fetch;
  expired?: () => void;
  denied?: (path: string) => void;
}) {
  return async function request<K extends Operation>(
    method: string,
    path: string,
    body?: Input<K>,
    signal?: AbortSignal,
  ): Promise<Reply<K>> {
    if (!path.startsWith("/api/") || path.includes("\\"))
      throw new ClientError(
        "INVALID_PATH",
        "The request destination is invalid.",
      );
    const token = await options.token();
    if (!token) {
      options.expired?.();
      throw new ClientError(
        "UNAUTHENTICATED",
        "Your session has expired. Sign in again.",
        401,
      );
    }
    let response: Response;
    try {
      response = await (options.fetcher ?? fetch)(path, {
        method,
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.any([
          ...(signal ? [signal] : []),
          AbortSignal.timeout(method === "GET" ? 30000 : 130000),
        ]),
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new ClientError(
        "NETWORK_ERROR",
        method === "GET"
          ? "Connection interrupted. Check your connection and try loading again."
          : "Connection interrupted. Check the current record before trying this action again.",
      );
    }
    let result: unknown = null;
    try {
      if (response.headers.get("content-type")?.includes("application/json"))
        result = await response.json();
    } catch {
      /* Platform-owned errors may not be JSON. */
    }
    if (!response.ok) {
      if (response.status === 401) options.expired?.();
      if (response.status === 403) options.denied?.(path);
      throw responseError(
        result,
        response.status,
        response.headers.get("x-request-id"),
      );
    }
    if (!result || typeof result !== "object" || !("data" in result))
      throw new ClientError(
        "INVALID_RESPONSE",
        "The service returned an unexpected response.",
      );
    return result as Reply<K>;
  };
}

const request = createRequester({
  token: async () => {
    const { data, error } = await browserAuth().auth.getSession();
    if (error)
      throw new ClientError(
        "AUTH_UNAVAILABLE",
        "Your session could not be refreshed. Try signing in again.",
      );
    return data.session?.access_token ?? null;
  },
  expired: () => {
    if (typeof window !== "undefined")
      window.dispatchEvent(new Event("workmesh:session-expired"));
  },
  denied: (path) => {
    const workspaceId = /^\/api\/workspaces\/([^/]+)\//.exec(path)?.[1];
    if (workspaceId && typeof window !== "undefined")
      window.dispatchEvent(
        new CustomEvent("workmesh:permission-denied", {
          detail: { workspaceId },
        }),
      );
  },
});

// Every method below maps directly to the checked, generated OpenAPI operation.
// No endpoint can select another origin; credentials are never put into URLs.
export const api = {
  me: (signal?: AbortSignal) =>
    request<"get__api_me">("GET", "/api/me", undefined, signal),
  workspaces: (query?: Query, signal?: AbortSignal) =>
    request<"get__api_workspaces">(
      "GET",
      `/api/workspaces${queryString(query)}`,
      undefined,
      signal,
    ),
  createWorkspace: (body: Schema<"WorkspaceInput">) =>
    request<"post__api_workspaces">("POST", "/api/workspaces", body),
  workspace: (wid: string, signal?: AbortSignal) =>
    request<"get__api_workspaces_workspaceId_">(
      "GET",
      w(wid),
      undefined,
      signal,
    ),
  updateWorkspace: (wid: string, body: Schema<"WorkspaceInput">) =>
    request<"patch__api_workspaces_workspaceId_">("PATCH", w(wid), body),
  deleteWorkspace: (wid: string) =>
    request<"delete__api_workspaces_workspaceId_">("DELETE", w(wid)),
  members: (wid: string, query?: Query, signal?: AbortSignal) =>
    request<"get__api_workspaces_workspaceId_members">(
      "GET",
      `${w(wid)}/members${queryString(query)}`,
      undefined,
      signal,
    ),
  updateMember: (wid: string, uid: string, body: Schema<"MemberRoleInput">) =>
    request<"patch__api_workspaces_workspaceId_members_userId_">(
      "PATCH",
      `${w(wid)}/members/${id(uid)}`,
      body,
    ),
  removeMember: (wid: string, uid: string) =>
    request<"delete__api_workspaces_workspaceId_members_userId_">(
      "DELETE",
      `${w(wid)}/members/${id(uid)}`,
    ),
  invitations: (wid: string, query?: Query, signal?: AbortSignal) =>
    request<"get__api_workspaces_workspaceId_invitations">(
      "GET",
      `${w(wid)}/invitations${queryString(query)}`,
      undefined,
      signal,
    ),
  invite: (wid: string, body: Schema<"InvitationInput">) =>
    request<"post__api_workspaces_workspaceId_invitations">(
      "POST",
      `${w(wid)}/invitations`,
      body,
    ),
  revokeInvitation: (wid: string, iid: string) =>
    request<"delete__api_workspaces_workspaceId_invitations_invitationId_">(
      "DELETE",
      `${w(wid)}/invitations/${id(iid)}`,
    ),
  acceptInvitation: (body: Schema<"AcceptInvitationInput">) =>
    request<"post__api_invitations_accept">(
      "POST",
      "/api/invitations/accept",
      body,
    ),
  projects: (wid: string, query?: Query, signal?: AbortSignal) =>
    request<"get__api_workspaces_workspaceId_projects">(
      "GET",
      `${w(wid)}/projects${queryString(query)}`,
      undefined,
      signal,
    ),
  createProject: (wid: string, body: Schema<"ProjectInput">) =>
    request<"post__api_workspaces_workspaceId_projects">(
      "POST",
      `${w(wid)}/projects`,
      body,
    ),
  project: (wid: string, pid: string, signal?: AbortSignal) =>
    request<"get__api_workspaces_workspaceId_projects_projectId_">(
      "GET",
      p(wid, pid),
      undefined,
      signal,
    ),
  updateProject: (wid: string, pid: string, body: Schema<"ProjectPatch">) =>
    request<"patch__api_workspaces_workspaceId_projects_projectId_">(
      "PATCH",
      p(wid, pid),
      body,
    ),
  deleteProject: (wid: string, pid: string) =>
    request<"delete__api_workspaces_workspaceId_projects_projectId_">(
      "DELETE",
      p(wid, pid),
    ),
  tasks: (wid: string, pid: string, query?: Query, signal?: AbortSignal) =>
    request<"get__api_workspaces_workspaceId_projects_projectId_tasks">(
      "GET",
      `${p(wid, pid)}/tasks${queryString(query)}`,
      undefined,
      signal,
    ),
  createTask: (wid: string, pid: string, body: Schema<"TaskInput">) =>
    request<"post__api_workspaces_workspaceId_projects_projectId_tasks">(
      "POST",
      `${p(wid, pid)}/tasks`,
      body,
    ),
  task: (wid: string, pid: string, tid: string, signal?: AbortSignal) =>
    request<"get__api_workspaces_workspaceId_projects_projectId_tasks_taskId_">(
      "GET",
      t(wid, pid, tid),
      undefined,
      signal,
    ),
  updateTask: (
    wid: string,
    pid: string,
    tid: string,
    body: Schema<"TaskPatch">,
  ) =>
    request<"patch__api_workspaces_workspaceId_projects_projectId_tasks_taskId_">(
      "PATCH",
      t(wid, pid, tid),
      body,
    ),
  deleteTask: (wid: string, pid: string, tid: string) =>
    request<"delete__api_workspaces_workspaceId_projects_projectId_tasks_taskId_">(
      "DELETE",
      t(wid, pid, tid),
    ),
  comments: (
    wid: string,
    pid: string,
    tid: string,
    query?: Query,
    signal?: AbortSignal,
  ) =>
    request<"get__api_workspaces_workspaceId_projects_projectId_tasks_taskId_comments">(
      "GET",
      `${t(wid, pid, tid)}/comments${queryString(query)}`,
      undefined,
      signal,
    ),
  comment: (
    wid: string,
    pid: string,
    tid: string,
    body: Schema<"CommentInput">,
  ) =>
    request<"post__api_workspaces_workspaceId_projects_projectId_tasks_taskId_comments">(
      "POST",
      `${t(wid, pid, tid)}/comments`,
      body,
    ),
  dependencies: (
    wid: string,
    pid: string,
    query?: Query,
    signal?: AbortSignal,
  ) =>
    request<"get__api_workspaces_workspaceId_projects_projectId_dependencies">(
      "GET",
      `${p(wid, pid)}/dependencies${queryString(query)}`,
      undefined,
      signal,
    ),
  addDependency: (wid: string, pid: string, body: Schema<"DependencyInput">) =>
    request<"post__api_workspaces_workspaceId_projects_projectId_dependencies">(
      "POST",
      `${p(wid, pid)}/dependencies`,
      body,
    ),
  removeDependency: (wid: string, pid: string, eid: string) =>
    request<"delete__api_workspaces_workspaceId_projects_projectId_dependencies_dependencyId_">(
      "DELETE",
      `${p(wid, pid)}/dependencies/${id(eid)}`,
    ),
  risks: (wid: string, pid: string, signal?: AbortSignal) =>
    request<"get__api_workspaces_workspaceId_projects_projectId_risks">(
      "GET",
      `${p(wid, pid)}/risks`,
      undefined,
      signal,
    ),
  summary: (wid: string, pid: string) =>
    request<"post__api_workspaces_workspaceId_projects_projectId_ai_summary">(
      "POST",
      `${p(wid, pid)}/ai-summary`,
      {},
    ),
  proposals: (wid: string, query?: Query, signal?: AbortSignal) =>
    request<"get__api_workspaces_workspaceId_ai_plan_proposals">(
      "GET",
      `${w(wid)}/ai/plan-proposals${queryString(query)}`,
      undefined,
      signal,
    ),
  generatePlan: (wid: string, body: Schema<"ProposalInput">) =>
    request<"post__api_workspaces_workspaceId_ai_plan_proposals">(
      "POST",
      `${w(wid)}/ai/plan-proposals`,
      body,
    ),
  proposal: (wid: string, iid: string, signal?: AbortSignal) =>
    request<"get__api_workspaces_workspaceId_ai_plan_proposals_proposalId_">(
      "GET",
      proposal(wid, iid),
      undefined,
      signal,
    ),
  approve: (wid: string, iid: string) =>
    request<"post__api_workspaces_workspaceId_ai_plan_proposals_proposalId_approve">(
      "POST",
      `${proposal(wid, iid)}/approve`,
      {},
    ),
  reject: (wid: string, iid: string) =>
    request<"post__api_workspaces_workspaceId_ai_plan_proposals_proposalId_reject">(
      "POST",
      `${proposal(wid, iid)}/reject`,
      {},
    ),
  documents: (wid: string, query?: Query, signal?: AbortSignal) =>
    request<"get__api_workspaces_workspaceId_documents">(
      "GET",
      `${w(wid)}/documents${queryString(query)}`,
      undefined,
      signal,
    ),
  createDocument: (wid: string, body: Schema<"DocumentInput">) =>
    request<"post__api_workspaces_workspaceId_documents">(
      "POST",
      `${w(wid)}/documents`,
      body,
    ),
  document: (wid: string, did: string, signal?: AbortSignal) =>
    request<"get__api_workspaces_workspaceId_documents_documentId_">(
      "GET",
      d(wid, did),
      undefined,
      signal,
    ),
  updateDocument: (wid: string, did: string, body: Schema<"DocumentPatch">) =>
    request<"patch__api_workspaces_workspaceId_documents_documentId_">(
      "PATCH",
      d(wid, did),
      body,
    ),
  deleteDocument: (wid: string, did: string) =>
    request<"delete__api_workspaces_workspaceId_documents_documentId_">(
      "DELETE",
      d(wid, did),
    ),
  reindex: (wid: string, did: string) =>
    request<"post__api_workspaces_workspaceId_documents_documentId_reindex">(
      "POST",
      `${d(wid, did)}/reindex`,
      {},
    ),
  search: (wid: string, body: Schema<"SearchInput">) =>
    request<"post__api_workspaces_workspaceId_search">(
      "POST",
      `${w(wid)}/search`,
      body,
    ),
  ask: (wid: string, body: Schema<"AskInput">) =>
    request<"post__api_workspaces_workspaceId_ai_ask">(
      "POST",
      `${w(wid)}/ai/ask`,
      body,
    ),
  activity: (wid: string, query?: Query, signal?: AbortSignal) =>
    request<"get__api_workspaces_workspaceId_audit_events">(
      "GET",
      `${w(wid)}/audit-events${queryString(query)}`,
      undefined,
      signal,
    ),
};
