const errors = {
  INVALID_REQUEST: { status: 400, message: "The request is invalid." },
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
