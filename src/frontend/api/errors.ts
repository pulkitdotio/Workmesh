export class ClientError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 0,
    public requestId: string | null = null,
  ) {
    super(message);
    this.name = "ClientError";
  }
}

export function errorMessage(error: unknown) {
  if (error instanceof ClientError) return error.message;
  return "The request could not be completed. Your changes have not been confirmed.";
}

export function responseError(
  body: unknown,
  status: number,
  requestId: string | null,
) {
  if (body && typeof body === "object" && "error" in body) {
    const e = body.error;
    if (
      e &&
      typeof e === "object" &&
      "code" in e &&
      typeof e.code === "string" &&
      "message" in e &&
      typeof e.message === "string"
    ) {
      return new ClientError(
        e.code,
        e.message,
        status,
        "requestId" in body && typeof body.requestId === "string"
          ? body.requestId
          : requestId,
      );
    }
  }
  return new ClientError(
    "HTTP_ERROR",
    status === 429
      ? "Too many requests. Wait before trying again."
      : "The service could not complete this request. Try again later.",
    status,
    requestId,
  );
}
