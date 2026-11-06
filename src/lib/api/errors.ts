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
