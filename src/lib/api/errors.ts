const errors = {
  AI_CONTEXT_LIMIT_EXCEEDED: {
    status: 422,
    message: "The evidence exceeds the supported generation context limits.",
  },
  AI_EVIDENCE_SUPERSEDED: {
    status: 409,
    message:
      "The evidence changed during generation. Retry with current sources.",
  },
  AI_GROUNDING_INVALID: {
    status: 502,
    message: "The AI provider did not return valid source-grounded selections.",
  },
  DOCUMENT_LIMIT_EXCEEDED: {
    status: 422,
    message: "The workspace document limit has been reached.",
  },
  INDEX_SUPERSEDED: {
    status: 409,
    message: "The document changed during indexing. Retry its current version.",
  },
  EMBEDDING_NOT_CONFIGURED: {
    status: 503,
    message: "Embeddings are not configured for verified free-tier use.",
  },
  EMBEDDING_REQUEST_REJECTED: {
    status: 502,
    message: "The embedding provider rejected the request.",
  },
  EMBEDDING_UNAVAILABLE: {
    status: 503,
    message: "The embedding provider is temporarily unavailable.",
  },
  EMBEDDING_QUOTA_EXCEEDED: {
    status: 429,
    message: "The embedding provider quota is exhausted. Try again later.",
  },
  EMBEDDING_RATE_LIMITED: {
    status: 429,
    message: "The embedding budget has been reached. Try again later.",
  },
  EMBEDDING_BUSY: {
    status: 429,
    message: "This workspace already has an embedding operation in progress.",
  },
  EMBEDDING_TIMEOUT: {
    status: 504,
    message: "The embedding operation timed out. Try again later.",
  },
  EMBEDDING_INVALID_RESPONSE: {
    status: 502,
    message: "The embedding provider returned invalid vectors.",
  },
  INVALID_REQUEST: { status: 400, message: "The request is invalid." },
  REQUEST_TIMEOUT: { status: 408, message: "The request body timed out." },
  UNAUTHENTICATED: {
    status: 401,
    message: "A valid authenticated session is required.",
  },
  FORBIDDEN: {
    status: 403,
    message: "You do not have permission to perform this action.",
  },
  NOT_FOUND: { status: 404, message: "The resource was not found." },
  CONFLICT: {
    status: 409,
    message: "The request conflicts with the current state.",
  },
  DEPENDENCY_SELF: { status: 409, message: "A task cannot depend on itself." },
  DEPENDENCY_EXISTS: { status: 409, message: "The dependency already exists." },
  DEPENDENCY_CYCLE: {
    status: 409,
    message: "The dependency would create a cycle.",
  },
  PREREQUISITE_INCOMPLETE: {
    status: 409,
    message: "A completed task must have completed prerequisites.",
  },
  DEPENDENT_COMPLETED: {
    status: 409,
    message: "Reopen completed dependents before reopening this prerequisite.",
  },
  GRAPH_INVALID: {
    status: 409,
    message: "The stored graph is inconsistent and cannot be analyzed.",
  },
  GRAPH_LIMIT_EXCEEDED: {
    status: 422,
    message: "The graph or its risk evidence exceeds the supported limits.",
  },
  AI_NOT_CONFIGURED: {
    status: 503,
    message: "AI generation is not configured for verified free-tier use.",
  },
  AI_PROVIDER_REQUEST_REJECTED: {
    status: 502,
    message: "The AI provider rejected the generation request.",
  },
  AI_UNAVAILABLE: {
    status: 503,
    message: "The AI provider is temporarily unavailable.",
  },
  AI_MODEL_UNAVAILABLE: {
    status: 503,
    message: "The configured AI model is unavailable.",
  },
  AI_TIMEOUT: {
    status: 504,
    message: "AI generation timed out. Try again later.",
  },
  AI_QUOTA_EXCEEDED: {
    status: 429,
    message: "The AI provider quota is exhausted. Try again later.",
  },
  AI_RATE_LIMITED: {
    status: 429,
    message: "The generation limit has been reached. Try again later.",
  },
  AI_BUSY: {
    status: 429,
    message: "This workspace already has a generation in progress.",
  },
  AI_INVALID_RESPONSE: {
    status: 502,
    message: "The AI provider did not return a valid bounded plan.",
  },
  PROPOSAL_INVALID: {
    status: 409,
    message: "The stored proposal cannot be safely applied.",
  },
  PROPOSAL_NOT_PENDING: {
    status: 409,
    message: "This proposal is no longer pending.",
  },
  TARGET_PROJECT_UNSUPPORTED: {
    status: 422,
    message: "This version supports plans for new projects only.",
  },
  INVITATION_UNAVAILABLE: {
    status: 422,
    message: "The invitation cannot be used.",
  },
  INVALID_ASSIGNEE: {
    status: 422,
    message: "The assignee must be a current workspace member.",
  },
  PAYLOAD_TOO_LARGE: { status: 413, message: "The request body is too large." },
  AUTH_UNAVAILABLE: {
    status: 503,
    message: "Authentication is temporarily unavailable.",
  },
  DATABASE_UNAVAILABLE: {
    status: 503,
    message: "The database is temporarily unavailable.",
  },
  INTERNAL_ERROR: { status: 500, message: "An unexpected error occurred." },
} as const;

export type ErrorCode = keyof typeof errors;

// Only reviewed codes/messages are exposed; never serialize a caught Error.
export class ApiError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(errors[code].message);
    this.name = "ApiError";
  }
}

export function describeError(error: unknown) {
  const code = error instanceof ApiError ? error.code : "INTERNAL_ERROR";
  return { code, ...errors[code] };
}
