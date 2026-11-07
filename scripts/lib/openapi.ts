import { z } from "zod";
import { getTableColumns } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import * as tables from "../../src/lib/db/schema";
import {
  createWorkspaceSchema,
  workspaceListSchema,
  memberRoleSchema,
} from "../../src/modules/workspaces/schemas";
import {
  createInvitationSchema,
  acceptInvitationSchema,
} from "../../src/modules/invitations/schemas";
import {
  createProjectSchema,
  updateProjectSchema,
  projectListSchema,
} from "../../src/modules/projects/schemas";
import {
  createTaskSchema,
  updateTaskSchema,
  taskListSchema,
} from "../../src/modules/tasks/schemas";
import { createCommentSchema } from "../../src/modules/comments/schemas";
import {
  createDependencySchema,
  dependencyListSchema,
} from "../../src/modules/dependency-graph/schemas";
import {
  proposalInputSchema,
  proposalListSchema,
  planSchema,
  resourceMapSchema,
} from "../../src/modules/ai/schemas";
import {
  createDocumentSchema,
  updateDocumentSchema,
  documentListSchema,
  searchSchema,
  searchResultSchema,
} from "../../src/modules/documents/schemas";
import { askSchema, summarySchema } from "../../src/modules/grounded/schemas";
import { timePageSchema } from "../../src/lib/api/cursor";
type Schema = Record<string, unknown>;
const str = (maxLength?: number): Schema => ({
  type: "string",
  ...(maxLength ? { maxLength } : {}),
});
const uuid: Schema = { type: "string", format: "uuid" },
  date: Schema = { type: "string", format: "date-time" },
  integer: Schema = { type: "integer", minimum: 0 },
  bool: Schema = { type: "boolean" },
  nil: Schema = { type: "null" };
const enumeration = (...values: string[]): Schema => ({
  type: "string",
  enum: values,
});
const nullable = (schema: Schema): Schema => ({ anyOf: [schema, nil] });
const array = (items: Schema, maxItems?: number): Schema => ({
  type: "array",
  items,
  ...(maxItems ? { maxItems } : {}),
});
const object = (
  properties: Record<string, Schema>,
  required = Object.keys(properties),
): Schema => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
const ref = (name: string): Schema => ({
  $ref: `#/components/schemas/${name}`,
});
const success = (schema: Schema): Schema => object({ data: schema });
function fromZod(schema: z.ZodType): Schema {
  const result = z.toJSONSchema(schema, {
    io: "input",
    unrepresentable: "any",
  }) as Schema;
  delete result.$schema;
  return result;
}
function fromTable(table: PgTable): Schema {
  const properties: Record<string, Schema> = {};
  for (const [name, column] of Object.entries(getTableColumns(table))) {
    const sqlType = column.getSQLType();
    let value: Schema;
    if (sqlType === "uuid") value = uuid;
    else if (column.dataType === "date") value = date;
    else if (column.dataType === "number") value = { type: "integer" };
    else if (column.dataType === "boolean") value = bool;
    else if (column.dataType === "json") value = {};
    else value = str();
    if (
      "enumValues" in column &&
      Array.isArray(column.enumValues) &&
      column.enumValues.length
    )
      value = { type: "string", enum: column.enumValues };
    const length = /varchar\((\d+)\)/.exec(sqlType);
    if (length) value = { ...value, maxLength: Number(length[1]) };
    properties[name] = column.notNull ? value : nullable(value);
  }
  return object(properties);
}
function pick(schema: Schema, names: string[]) {
  const all = schema.properties as Record<string, Schema>;
  return object(
    Object.fromEntries(
      names.map((name) => {
        if (!(name in all)) throw new Error("Unknown API projection field");
        return [name, all[name]!];
      }),
    ),
  );
}
const page = (schema: Schema): Schema =>
  object({
    data: array(schema, 50),
    pagination: object({
      limit: { type: "integer", minimum: 1, maximum: 50 },
      nextCursor: nullable(str(160)),
    }),
  });
export function buildOpenAPI() {
  const schemas: Record<string, Schema> = {};
  const inputs = {
    WorkspaceInput: createWorkspaceSchema,
    MemberRoleInput: memberRoleSchema,
    InvitationInput: createInvitationSchema,
    AcceptInvitationInput: acceptInvitationSchema,
    ProjectInput: createProjectSchema,
    ProjectPatch: updateProjectSchema,
    TaskInput: createTaskSchema,
    TaskPatch: updateTaskSchema,
    CommentInput: createCommentSchema,
    DependencyInput: createDependencySchema,
    ProposalInput: proposalInputSchema,
    Plan: planSchema,
    ResourceMap: resourceMapSchema,
    DocumentInput: createDocumentSchema,
    DocumentPatch: updateDocumentSchema,
    SearchInput: searchSchema,
    SearchResult: searchResultSchema,
    AskInput: askSchema,
    EmptyInput: summarySchema,
  };
  for (const [name, schema] of Object.entries(inputs))
    schemas[name] = fromZod(schema);
  for (const name of ["ProjectPatch", "TaskPatch", "DocumentPatch"])
    schemas[name]!.minProperties = 1;
  const examples: Record<string, object> = {
    WorkspaceInput: { name: "Synthetic onboarding team" },
    ProjectInput: { name: "Synthetic launch", status: "planned" },
    TaskInput: {
      title: "Authentication API",
      status: "todo",
      priority: "high",
      dueAt: null,
      assigneeId: null,
    },
    DocumentInput: {
      title: "Synthetic launch brief",
      body: "Finish authentication integration before onboarding QA.",
      projectId: null,
    },
    ProposalInput: {
      brief:
        "Synthetic launch: authentication, integration, QA, release review.",
      targetProjectId: null,
    },
    AskInput: {
      query: "What must be completed before onboarding QA?",
      limit: 3,
    },
    SearchInput: { query: "onboarding QA", limit: 5 },
  };
  for (const [name, value] of Object.entries(examples))
    schemas[name]!.examples = [value];
  schemas.Workspace = object({
    id: uuid,
    name: str(120),
    role: enumeration("owner", "admin", "member", "viewer"),
    createdAt: date,
    updatedAt: date,
  });
  schemas.Project = fromTable(tables.projects);
  schemas.Task = fromTable(tables.tasks);
  schemas.Comment = fromTable(tables.taskComments);
  schemas.Dependency = fromTable(tables.taskDependencies);
  schemas.AuditEvent = fromTable(tables.auditEvents);
  schemas.Member = object({
    id: uuid,
    userId: uuid,
    displayName: nullable(str(120)),
    role: enumeration("owner", "admin", "member", "viewer"),
    createdAt: date,
  });
  schemas.Membership = fromTable(tables.workspaceMemberships);
  schemas.Invitation = pick(fromTable(tables.workspaceInvitations), [
    "id",
    "workspaceId",
    "role",
    "createdBy",
    "expiresAt",
    "maxUses",
    "usesCount",
    "revokedAt",
    "createdAt",
  ]);
  schemas.IssuedInvitation = object({
    ...(schemas.Invitation.properties as Record<string, Schema>),
    token: {
      type: "string",
      minLength: 43,
      maxLength: 43,
      description:
        "Shown exactly once; secret capability. Never log or commit an actual token.",
    },
  });
  schemas.Proposal = fromTable(tables.planProposals);
  Object.assign(schemas.Proposal.properties as object, {
    proposedPlan: nullable(ref("Plan")),
    createdResourceMap: nullable(ref("ResourceMap")),
  });
  schemas.ProposalMetadata = object({
    ...(pick(schemas.Proposal, [
      "id",
      "workspaceId",
      "createdBy",
      "status",
      "provider",
      "model",
      "schemaVersion",
      "promptVersion",
      "errorCode",
      "createdAt",
      "updatedAt",
      "approvedAt",
      "rejectedAt",
    ]).properties as Record<string, Schema>),
    taskCount: integer,
    dependencyCount: integer,
  });
  schemas.Document = fromTable(tables.documents);
  schemas.DocumentMetadata = pick(schemas.Document, [
    "id",
    "workspaceId",
    "projectId",
    "title",
    "contentHash",
    "contentVersion",
    "indexStatus",
    "indexErrorCode",
    "indexProvider",
    "indexModel",
    "indexedAt",
    "indexedChunkCount",
    "createdAt",
    "updatedAt",
  ]);
  schemas.Deleted = object({
    id: uuid,
    deleted: { const: true, type: "boolean" },
  });
  schemas.Approval = object({
    proposalId: uuid,
    status: { const: "approved", type: "string" },
    alreadyApplied: bool,
    resources: ref("ResourceMap"),
  });
  schemas.Rejection = object({
    proposalId: uuid,
    status: { const: "rejected", type: "string" },
    alreadyRejected: bool,
  });
  schemas.IndexResult = object({
    documentId: uuid,
    indexStatus: { type: "string", const: "indexed" },
    contentVersion: { type: "integer", minimum: 1 },
    chunkCount: { type: "integer", minimum: 1, maximum: 32 },
    provider: enumeration("mock", "gemini"),
    model: str(120),
    alreadyIndexed: bool,
  });
  schemas.Search = object({
    provider: enumeration("mock", "gemini"),
    model: str(120),
    dimensions: { type: "integer", const: 768 },
    hasEvidence: bool,
    results: array(ref("SearchResult"), 20),
  });
  schemas.Risks = object({
    projectId: uuid,
    computedAt: date,
    overdueTaskIds: array(uuid, 1000),
    blockedTasks: array(
      object({
        taskId: uuid,
        incompletePrerequisiteIds: array(uuid, 1000),
        reason: { type: "string", const: "prerequisite_incomplete" },
      }),
      1000,
    ),
    riskSources: array(
      object({
        taskId: uuid,
        reasons: array(enumeration("overdue", "manual_blocked"), 2),
      }),
      1000,
    ),
    downstreamImpact: array(
      object({
        sourceTaskId: uuid,
        affectedTaskId: uuid,
        pathTaskIds: array(uuid, 1000),
      }),
      2000,
    ),
  });
  schemas.HealthSummary = object({
    projectId: uuid,
    computedAt: date,
    summary: str(6000),
    provider: enumeration("mock", "gemini", "deterministic"),
    model: nullable(str(120)),
    mode: enumeration("grounded", "no_risks", "fallback"),
    fallbackCode: nullable(str(64)),
    grounding: { type: "string", const: "validated-extractive" },
    fingerprint: { type: "string", pattern: "^[0-9a-f]{64}$" },
    riskReference: str(250),
    facts: array(
      object({
        id: str(80),
        text: str(900),
        taskIds: array(uuid, 1000),
        pathTaskIds: array(uuid, 1000),
      }),
      6,
    ),
    totalFacts: { type: "integer", minimum: 1 },
    contextTruncated: bool,
  });
  schemas.Answer = object({
    answer: str(5000),
    hasEvidence: bool,
    provider: enumeration("mock", "gemini", "none"),
    model: nullable(str(120)),
    mode: enumeration("grounded", "insufficient_evidence"),
    grounding: { type: "string", const: "validated-extractive" },
    citations: array(
      object({
        documentId: uuid,
        chunkId: uuid,
        title: str(180),
        excerpt: { type: "string", minLength: 16, maxLength: 400 },
        contentHash: { type: "string", pattern: "^[0-9a-f]{64}$" },
        contentVersion: { type: "integer", minimum: 1 },
      }),
      5,
    ),
    retrieval: object({
      provider: enumeration("mock", "gemini"),
      model: str(120),
      dimensions: { type: "integer", const: 768 },
    }),
  });
  schemas.Me = object({
    id: uuid,
    profile: object({ displayName: nullable(str(120)) }),
    workspaces: array(
      object({
        id: uuid,
        role: enumeration("owner", "admin", "member", "viewer"),
      }),
    ),
    pagination: object({
      limit: { type: "integer", minimum: 1, maximum: 50 },
      nextCursor: nullable(uuid),
    }),
  });
  schemas.Error = object({
    error: object({
      code: enumeration(
        ...[
          ...readFileSync("src/lib/api/errors.ts", "utf8").matchAll(
            /^  ([A-Z_]+):\s*\{/gm,
          ),
        ].map((m) => m[1]!),
      ),
      message: str(),
      details: nil,
    }),
    requestId: uuid,
  });
  const paths: Record<string, Record<string, unknown>> = {};
  const sharedResponses: Record<string, unknown> = {};
  function add(
    path: string,
    method: string,
    description: string,
    role: string,
    response: Schema,
    input?: string,
    status = 200,
    query?: z.ZodType,
    mockOnly = false,
  ) {
    const parameters: Schema[] = [...path.matchAll(/\{(\w+)\}/g)].map((m) => ({
      in: "path",
      name: m[1],
      required: true,
      schema: uuid,
      description:
        "Server validates tenant/resource scope; UUID possession is not authorization.",
    }));
    if (query) {
      const q = fromZod(query),
        required = q.required as string[] | undefined;
      for (const [name, schema] of Object.entries(
        q.properties as Record<string, Schema>,
      ))
        parameters.push({
          in: "query",
          name,
          required: required?.includes(name) ?? false,
          schema,
          description:
            name === "cursor"
              ? "Opaque continuation returned by pagination.nextCursor. UUID for ordinary lists; base64url microsecond-time/UUID for comments/audits."
              : "Bounded filter; duplicate or unknown query parameters are rejected.",
        });
    }
    if (method !== "get")
      parameters.push({
        in: "header",
        name: "Origin",
        required: false,
        schema: { type: "string", format: "uri" },
        description:
          "Required to satisfy same-origin CSRF checks for cookie-authenticated writes, including search/Q&A POST. Bearer clients do not use cookie CSRF.",
      });
    if (mockOnly)
      parameters.push({
        in: "header",
        name: "X-AI-Require-Mock",
        required: false,
        schema: { type: "string", const: "true" },
        description:
          "Demo safety: refuse real configured providers before quota/provider execution. Cannot enable or switch providers.",
      });
    const headers = {
      "X-Request-Id": {
        schema: uuid,
        description: "Server-generated correlation ID.",
      },
      "Cache-Control": {
        schema: { type: "string" },
        description: role === "public" ? "no-store" : "private, no-store",
      },
    };
    const responses: Record<string, unknown> = {
      [status]: {
        description: "Successful response",
        headers,
        content: { "application/json": { schema: response } },
      },
    };
    for (const code of [
      400, 401, 403, 404, 408, 409, 413, 422, 429, 500, 502, 503, 504,
    ]) {
      sharedResponses[`Error${code}`] ??= {
        description:
          (
            {
              400: "Strict input/cursor validation",
              401: "Missing, invalid, expired or (live-session AI operations) revoked session",
              403: "Current role/CSRF restriction",
              404: "Inaccessible, inactive or incorrectly nested resource",
              409: "State/graph/approval conflict or evidence superseded",
              429: "Durable actor/workspace budget, busy reservation or upstream quota",
              502: "Provider request/output rejected, including invalid grounding",
              503: "Service/provider configuration or availability",
              504: "Bounded provider deadline",
            } as Record<number, string>
          )[code] ?? "Safe error",
        headers: {
          ...headers,
          "Cache-Control": {
            schema: { type: "string" },
            description:
              "Authenticated: private, no-store; public liveness: no-store.",
          },
        },
        content: { "application/json": { schema: ref("Error") } },
      };
      responses[code] = { $ref: `#/components/responses/Error${code}` };
    }
    const liveSession =
      method === "post" &&
      (path.endsWith("/ai-summary") ||
        path.endsWith("/ai/ask") ||
        path.endsWith("/ai/plan-proposals") ||
        path.endsWith("/approve") ||
        path.endsWith("/reject") ||
        path.endsWith("/reindex") ||
        path.endsWith("/search"));
    (paths[path] ??= {})[method] = {
      operationId: `${method}_${path.replace(/[^a-zA-Z0-9]+/g, "_")}`,
      summary: description,
      description: `Minimum role: ${role}. ${role === "public" ? "Liveness only; no external service check." : "Verified Supabase identity required. Tenant-scoped routes additionally check current active workspace membership and nested scope server-side. No client role/user override."}${liveSession ? " Requires a live session; external provider operations reverify identity before publishing/returning results." : ""}`,
      tags: [
        path.includes("documents") || path.endsWith("search")
          ? "Documents"
          : path.includes("ai")
            ? "AI"
            : path.includes("tasks")
              ? "Tasks"
              : path.includes("projects")
                ? "Projects"
                : path.includes("invitations")
                  ? "Invitations"
                  : "Workspace",
      ],
      "x-minimum-role": role,
      "x-live-session": liveSession,
      security:
        role === "public" ? [] : [{ BearerAuth: [] }, { SupabaseCookie: [] }],
      parameters,
      ...(input
        ? {
            requestBody: {
              required: true,
              content: { "application/json": { schema: ref(input) } },
            },
          }
        : {}),
      responses,
    };
  }
  const w = "/api/workspaces/{workspaceId}",
    p = `${w}/projects/{projectId}`,
    t = `${p}/tasks/{taskId}`,
    d = `${w}/documents/{documentId}`,
    pr = `${w}/ai/plan-proposals/{proposalId}`;
  add(
    "/api/health",
    "get",
    "Application liveness",
    "public",
    success(object({ status: { type: "string", const: "ok" } })),
  );
  add(
    "/api/me",
    "get",
    "Verified identity and workspace memberships",
    "authenticated",
    success(ref("Me")),
  );
  add(
    "/api/workspaces",
    "get",
    "List own active workspaces",
    "authenticated",
    page(ref("Workspace")),
    undefined,
    200,
    workspaceListSchema,
  );
  add(
    "/api/workspaces",
    "post",
    "Create workspace and owner membership atomically",
    "authenticated",
    success(ref("Workspace")),
    "WorkspaceInput",
    201,
  );
  add(
    w,
    "get",
    "Read authorized active workspace",
    "viewer",
    success(ref("Workspace")),
  );
  add(
    w,
    "patch",
    "Rename workspace",
    "admin",
    success(ref("Workspace")),
    "WorkspaceInput",
  );
  add(
    w,
    "delete",
    "Deactivate workspace and revoke invitations",
    "owner",
    success(object({ id: uuid, deletedAt: date })),
  );
  add(
    `${w}/members`,
    "get",
    "List current workspace members",
    "viewer",
    page(ref("Member")),
    undefined,
    200,
    workspaceListSchema,
  );
  add(
    `${w}/members/{userId}`,
    "patch",
    "Change non-owner member role",
    "admin",
    success(
      object({ userId: uuid, role: enumeration("admin", "member", "viewer") }),
    ),
    "MemberRoleInput",
  );
  add(
    `${w}/members/{userId}`,
    "delete",
    "Remove non-owner member and unassign scoped tasks",
    "admin",
    success(
      object({ userId: uuid, removed: { type: "boolean", const: true } }),
    ),
  );
  add(
    `${w}/invitations`,
    "get",
    "List invitation metadata, never token/hash",
    "admin",
    page(ref("Invitation")),
    undefined,
    200,
    workspaceListSchema,
  );
  add(
    `${w}/invitations`,
    "post",
    "Issue bounded-use opaque invitation, token shown once",
    "admin",
    success(ref("IssuedInvitation")),
    "InvitationInput",
    201,
  );
  add(
    `${w}/invitations/{invitationId}`,
    "delete",
    "Revoke invitation idempotently",
    "admin",
    success(ref("Invitation")),
  );
  add(
    "/api/invitations/accept",
    "post",
    "Redeem active invitation transactionally",
    "authenticated",
    success(ref("Membership")),
    "AcceptInvitationInput",
  );
  add(
    `${w}/projects`,
    "get",
    "List scoped projects",
    "viewer",
    page(ref("Project")),
    undefined,
    200,
    projectListSchema,
  );
  add(
    `${w}/projects`,
    "post",
    "Create scoped project",
    "member",
    success(ref("Project")),
    "ProjectInput",
    201,
  );
  add(p, "get", "Read scoped project", "viewer", success(ref("Project")));
  add(
    p,
    "patch",
    "Patch project, preserving omitted fields",
    "member",
    success(ref("Project")),
    "ProjectPatch",
  );
  add(
    p,
    "delete",
    "Delete project graph; linked documents must be unlinked first",
    "admin",
    success(ref("Deleted")),
  );
  add(
    `${p}/tasks`,
    "get",
    "List scoped tasks with status/priority/assignee filters",
    "viewer",
    page(ref("Task")),
    undefined,
    200,
    taskListSchema,
  );
  add(
    `${p}/tasks`,
    "post",
    "Create task with validated workspace assignee",
    "member",
    success(ref("Task")),
    "TaskInput",
    201,
  );
  add(t, "get", "Read nested task", "viewer", success(ref("Task")));
  add(
    t,
    "patch",
    "Patch task; enforce prerequisite/completed-dependent rules",
    "member",
    success(ref("Task")),
    "TaskPatch",
  );
  add(
    t,
    "delete",
    "Delete task and scoped comments/dependency edges",
    "member",
    success(ref("Deleted")),
  );
  add(
    `${t}/comments`,
    "get",
    "List chronological task comments",
    "viewer",
    page(ref("Comment")),
    undefined,
    200,
    timePageSchema,
  );
  add(
    `${t}/comments`,
    "post",
    "Append task comment",
    "member",
    success(ref("Comment")),
    "CommentInput",
    201,
  );
  add(
    `${p}/dependencies`,
    "get",
    "List directed prerequisite edges",
    "viewer",
    page(ref("Dependency")),
    undefined,
    200,
    dependencyListSchema,
  );
  add(
    `${p}/dependencies`,
    "post",
    "Add same-project dependency, rejecting cycles",
    "member",
    success(ref("Dependency")),
    "DependencyInput",
    201,
  );
  add(
    `${p}/dependencies/{dependencyId}`,
    "delete",
    "Remove scoped dependency edge",
    "member",
    success(ref("Deleted")),
  );
  add(
    `${p}/risks`,
    "get",
    "Deterministic overdue/blocker/downstream-path analysis",
    "viewer",
    success(ref("Risks")),
  );
  add(
    `${w}/audit-events`,
    "get",
    "List immutable safe workspace audit history",
    "admin",
    page(ref("AuditEvent")),
    undefined,
    200,
    timePageSchema,
  );
  add(
    `${w}/ai/plan-proposals`,
    "get",
    "List proposal metadata/status",
    "admin",
    page(ref("ProposalMetadata")),
    undefined,
    200,
    proposalListSchema,
  );
  add(
    `${w}/ai/plan-proposals`,
    "post",
    "Generate pending plan; creates zero work items",
    "admin",
    success(ref("Proposal")),
    "ProposalInput",
    201,
    undefined,
    true,
  );
  add(
    pr,
    "get",
    "Review scoped proposal and validated plan",
    "admin",
    success(ref("Proposal")),
  );
  add(
    `${pr}/approve`,
    "post",
    "Explicit atomic/idempotent human approval",
    "admin",
    success(ref("Approval")),
    "EmptyInput",
  );
  add(
    `${pr}/reject`,
    "post",
    "Reject pending plan idempotently",
    "admin",
    success(ref("Rejection")),
    "EmptyInput",
  );
  add(
    `${w}/documents`,
    "get",
    "List document metadata only",
    "viewer",
    page(ref("DocumentMetadata")),
    undefined,
    200,
    documentListSchema,
  );
  add(
    `${w}/documents`,
    "post",
    "Save bounded text independently of AI",
    "member",
    success(ref("Document")),
    "DocumentInput",
    201,
  );
  add(
    d,
    "get",
    "Read authorized document/current indexing state",
    "viewer",
    success(ref("Document")),
  );
  add(
    d,
    "patch",
    "Patch body/metadata; invalidate semantic index on body edit",
    "member",
    success(ref("Document")),
    "DocumentPatch",
  );
  add(
    d,
    "delete",
    "Delete document/chunks and retain audit history",
    "member",
    success(ref("Deleted")),
  );
  add(
    `${d}/reindex`,
    "post",
    "Bounded manual current-version indexing/recovery",
    "member",
    success(ref("IndexResult")),
    "EmptyInput",
    200,
    undefined,
    true,
  );
  add(
    `${w}/search`,
    "post",
    "Current compatible SQL tenant-scoped cosine retrieval",
    "viewer",
    success(ref("Search")),
    "SearchInput",
    200,
    undefined,
    true,
  );
  add(
    `${p}/ai-summary`,
    "post",
    "Grounded risk explanation; labeled deterministic fallback",
    "viewer",
    success(ref("HealthSummary")),
    "EmptyInput",
    200,
    undefined,
    true,
  );
  add(
    `${w}/ai/ask`,
    "post",
    "Source-grounded extractive answer with current citations",
    "viewer",
    success(ref("Answer")),
    "AskInput",
    200,
    undefined,
    true,
  );
  return {
    openapi: "3.1.0",
    info: {
      title: "AI Work OS backend",
      version: "0.8.0",
      description:
        "Phases 0–8 backend. NOT DEPLOYED; no designed UI. Supabase bearer or SSR-cookie identity plus current workspace RBAC. Provider-backed operations and human plan decisions require live sessions. Generation is bounded, metered and never mutates work; plan application requires explicit approval. Summary/answers are validated-extractive. See BACKEND_HANDOFF.md for integration and acceptance evidence.",
    },
    servers: [
      {
        url: "http://127.0.0.1:3000",
        description:
          "Local backend; existing Supabase project configured privately",
      },
    ],
    paths,
    components: {
      securitySchemes: {
        BearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "Supabase access JWT",
          description:
            "Use genuine Supabase Auth sign-in. Never paste an actual token into a committed collection.",
        },
        SupabaseCookie: {
          type: "apiKey",
          in: "cookie",
          name: "sb-projectref-auth-token",
          description:
            "Illustrative cookie name: Supabase SSR uses the configured project reference and may chunk cookies. Use the supported SSR client; cookie POST/PATCH/DELETE require an exact same-origin Origin header (Referer is not a substitute). Provider-backed operations reverify live session/expiry after external calls. Human approval/rejection also require live sessions. Server cookie writes use Secure in production.",
        },
      },
      schemas,
      responses: sharedResponses,
    },
  };
}
export function implementedOperations() {
  const files = execFileSync("rg", ["--files", "app/api"], { encoding: "utf8" })
    .split(/\r?\n/)
    .filter((p) => p.endsWith("route.ts"));
  return files
    .flatMap((file) => {
      const path =
        "/" +
        file
          .replaceAll("\\", "/")
          .replace(/^app\//, "")
          .replace(/\/route\.ts$/, "")
          .replace(/\[(\w+)\]/g, "{$1}");
      return [
        ...readFileSync(file, "utf8").matchAll(
          /export const (GET|POST|PATCH|DELETE|PUT|OPTIONS|HEAD)\b/g,
        ),
      ].map((m) => `${m[1]!.toLowerCase()} ${path}`);
    })
    .sort();
}
export function documentedOperations(spec = buildOpenAPI()) {
  return Object.entries(spec.paths)
    .flatMap(([path, item]) =>
      Object.keys(item).map((method) => `${method} ${path}`),
    )
    .sort();
}
