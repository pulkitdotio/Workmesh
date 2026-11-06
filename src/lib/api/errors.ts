const errors = {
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
