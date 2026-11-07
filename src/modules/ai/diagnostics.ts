import "server-only";

// Emit a closed vocabulary only. Reporters never receive raw exceptions, bodies,
// headers, URLs or model/key values; structured error inspection below discards them.
export type DiagnosticLabel =
  | "success"
  | "upstream_invalid_request"
  | "upstream_authentication"
  | "upstream_permission"
  | "upstream_quota"
  | "upstream_model_missing"
  | "upstream_unavailable"
  | "upstream_error"
  | "timeout"
  | "network_dns"
  | "network_tls"
  | "network_connection"
  | "network_or_fetch"
  | "transport_configuration"
  | "sdk_error"
  | "response_limit"
  | "response_json"
  | "response_format"
  | "plan_schema"
  | "embedding_vector";
const categories = [
  "INVALID_ARGUMENT",
  "FAILED_PRECONDITION",
  "UNAUTHENTICATED",
  "PERMISSION_DENIED",
  "RESOURCE_EXHAUSTED",
  "NOT_FOUND",
  "UNAVAILABLE",
  "INTERNAL",
  "DEADLINE_EXCEEDED",
  "UNKNOWN",
] as const;
export type ApiCategory = (typeof categories)[number];
export function recognizedCategory(value: unknown): ApiCategory | null {
  return categories.find((category) => category === value) ?? null;
}
// Canonical roots only; never log arbitrary suffixes, array contents or descriptions.
const providerFields = {
  "generation_config.response_json_schema": [
    "generation_config.response_json_schema",
    "generationConfig.responseJsonSchema",
  ],
  "generation_config.response_schema": [
    "generation_config.response_schema",
    "generationConfig.responseSchema",
  ],
  "generation_config.response_mime_type": [
    "generation_config.response_mime_type",
    "generationConfig.responseMimeType",
  ],
  "generation_config.max_output_tokens": [
    "generation_config.max_output_tokens",
    "generationConfig.maxOutputTokens",
  ],
  "generation_config.candidate_count": [
    "generation_config.candidate_count",
    "generationConfig.candidateCount",
  ],
  "generation_config.thinking_config": [
    "generation_config.thinking_config",
    "generationConfig.thinkingConfig",
  ],
  generation_config: ["generation_config", "generationConfig"],
  system_instruction: ["system_instruction", "systemInstruction"],
  contents: ["contents"],
  model: ["model"],
} as const;
export type ProviderFieldPath = keyof typeof providerFields;
const fieldNames = Object.keys(providerFields) as ProviderFieldPath[];
export function recognizedErrorFields(error: unknown): ProviderFieldPath[] {
  if (
    !error ||
    typeof error !== "object" ||
    !("details" in error) ||
    !Array.isArray(error.details)
  )
    return [];
  const found = new Set<ProviderFieldPath>();
  for (const detail of error.details.slice(0, 16)) {
    if (
      !detail ||
      typeof detail !== "object" ||
      detail["@type"] !== "type.googleapis.com/google.rpc.BadRequest" ||
      !Array.isArray(detail.fieldViolations)
    )
      continue;
    for (const violation of detail.fieldViolations.slice(0, 32)) {
      const field: unknown = violation?.field;
      if (typeof field !== "string" || field.length > 512) continue;
      const match = fieldNames.find((name) =>
        providerFields[name].some(
          (alias) =>
            field === alias ||
            field.startsWith(alias + ".") ||
            field.startsWith(alias + "["),
        ),
      );
      if (match) found.add(match);
    }
  }
  return [...found].sort().slice(0, 8);
}
export interface ProviderDiagnostic {
  label: DiagnosticLabel;
  upstreamHttpStatus: number | null;
  apiCategory: ApiCategory | null;
  elapsedMs: number;
  fieldPaths: ProviderFieldPath[];
}
export type DiagnosticReporter = (diagnostic: ProviderDiagnostic) => void;
export function developmentDiagnosticReporter(
  env: Readonly<Record<string, string | undefined>> = process.env,
): DiagnosticReporter | undefined {
  if (env.NODE_ENV !== "development" || env.AI_PROVIDER_DIAGNOSTICS !== "true")
    return undefined;
  return (diagnostic) => {
    // Select fields explicitly, including when a caller supplies an extended object.
    console.info(
      "AI_PROVIDER_DIAGNOSTIC",
      JSON.stringify({
        label: diagnostic.label,
        upstreamHttpStatus: diagnostic.upstreamHttpStatus,
        apiCategory: diagnostic.apiCategory,
        elapsedMs: diagnostic.elapsedMs,
        fieldPaths: [...new Set(diagnostic.fieldPaths)]
          .filter((field) => fieldNames.includes(field))
          .sort()
          .slice(0, 8),
      }),
    );
  };
}
export function httpDiagnosticLabel(status: number): DiagnosticLabel {
  if (status === 400 || status === 422) return "upstream_invalid_request";
  if (status === 401) return "upstream_authentication";
  if (status === 403) return "upstream_permission";
  if (status === 429) return "upstream_quota";
  if (status === 404) return "upstream_model_missing";
  if (status === 408 || status === 504) return "timeout";
  if (status === 503) return "upstream_unavailable";
  return "upstream_error";
}
export function transportFailureLabel(
  error: unknown,
  signal: AbortSignal,
): DiagnosticLabel {
  if (
    signal.aborted ||
    (error instanceof Error &&
      ["AbortError", "TimeoutError"].includes(error.name))
  )
    return "timeout";
  // Inspect only documented machine codes, never raw messages or stack traces.
  const cause = error instanceof Error ? error.cause : undefined;
  const code =
    cause && typeof cause === "object" && "code" in cause
      ? cause.code
      : error && typeof error === "object" && "code" in error
        ? error.code
        : undefined;
  if (["ENOTFOUND", "EAI_AGAIN"].includes(String(code))) return "network_dns";
  if (
    [
      "CERT_HAS_EXPIRED",
      "DEPTH_ZERO_SELF_SIGNED_CERT",
      "SELF_SIGNED_CERT_IN_CHAIN",
      "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
      "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
      "ERR_TLS_CERT_ALTNAME_INVALID",
    ].includes(String(code))
  )
    return "network_tls";
  if (
    [
      "ECONNREFUSED",
      "ECONNRESET",
      "ETIMEDOUT",
      "UND_ERR_CONNECT_TIMEOUT",
      "UND_ERR_SOCKET",
    ].includes(String(code))
  )
    return "network_connection";
  // Fetch errors without an allowlisted code cannot establish DNS/TLS or upstream HTTP.
  return "network_or_fetch";
}
