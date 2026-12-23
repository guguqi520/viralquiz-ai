/** Bounded provider failure evidence for private server logs, never the API body. */
import { boundedJson, DIMENSIONS, Dimension, MAX_REPORT_BYTES, shape, validMonth } from "./model.ts";

export const EXPECTED_SERVICE_ACCOUNT = "viralquiz-play-api@viralquiz-517414.iam.gserviceaccount.com";
export type ProviderStage = "oauth" | "metadata" | "media";
export type ReportContext = { report_month: string; dimension: Dimension };
const STATUSES = new Set(["PERMISSION_DENIED", "UNAUTHENTICATED", "NOT_FOUND", "RESOURCE_EXHAUSTED", "FAILED_PRECONDITION", "INVALID_ARGUMENT", "UNAVAILABLE", "INTERNAL", "UNKNOWN"]);
// Exact enums only. A newly introduced provider reason becomes OTHER until reviewed.
const REASONS = new Set([
  "SERVICE_DISABLED", "IAM_PERMISSION_DENIED", "ACCESS_TOKEN_SCOPE_INSUFFICIENT", "USER_PROJECT_DENIED", "BILLING_DISABLED",
  "SECURITY_POLICY_VIOLATED", "ACCESS_DENIED", "CONSUMER_INVALID", "CONSUMER_SUSPENDED",
  "forbidden", "accessDenied", "accessNotConfigured", "insufficientPermissions", "authError", "billingNotEnabled",
  "accountDisabled", "userProjectMissing", "userProjectInvalid", "rateLimitExceeded", "dailyLimitExceeded", "notFound",
  "invalid_grant", "unauthorized_client", "access_denied", "invalid_client",
]);
export type ValidationFailure = "metadata_json" | "metadata_object" | "metadata_bucket" | "metadata_name" | "metadata_generation" | "metadata_size" | "metadata_updated" | "metadata_checksum" | "metadata_encoding" | "media_read" | "media_length" | "media_checksum" | "media_encoding";
export type ProviderDiagnostic = {
  event: "google_play_reports_provider_failure";
  schema_version: 1;
  stage: ProviderStage;
  http_status: number;
  credential_matches_expected: boolean;
  report_month: string | null;
  dimension: Dimension | null;
  google_status: string;
  google_reasons: string[];
  google_service: "storage.googleapis.com" | "oauth2.googleapis.com" | null;
  google_permission: "storage.objects.get" | null;
  body_state: "parsed" | "unavailable";
  validation_failure?: ValidationFailure;
  media_evidence?: MediaEvidence;
};
export type DiagnosticLogger = (diagnostic: ProviderDiagnostic) => void;
type Encoding = "absent" | "identity" | "gzip" | "other";
export type MediaEvidence = { expected_bytes: number | null; received_bytes: number | null;
  content_length: number | null; stored_content_length: number | null; metadata_encoding: Encoding;
  response_encoding: Encoding; stored_encoding: Encoding; content_kind: "absent" | "csv" | "octet_stream" | "html" | "json" | "other";
  signature: "utf16le_bom" | "utf16be_bom" | "utf8_bom" | "gzip" | "other"; checksum_matches: boolean; transport?: "json" | "xml" };
/** Fixed enums, capped lengths, and checksum equality only; never record headers or report bytes. */
export function mediaEvidence(response: Response, expected: number, metadataEncoding: unknown, bytes: Uint8Array, checksumMatches: boolean, transport?: "json" | "xml"): MediaEvidence {
  const encoding = (value: unknown): Encoding => value == null ? "absent" : value === "identity" || value === "gzip" ? value : "other";
  const length = (value: unknown): number | null => {
    if (typeof value !== "number" && (typeof value !== "string" || !/^\d{1,9}$/.test(value))) return null;
    const n = Number(value); return Number.isSafeInteger(n) && n >= 0 && n <= MAX_REPORT_BYTES ? n : null;
  };
  const mediaType = response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  const kind = mediaType == null ? "absent" : mediaType === "text/csv" ? "csv" : mediaType === "application/octet-stream" ? "octet_stream" : mediaType === "text/html" ? "html" : mediaType === "application/json" ? "json" : "other";
  const signature = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf16le_bom" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf16be_bom" : bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? "utf8_bom" : bytes[0] === 0x1f && bytes[1] === 0x8b ? "gzip" : "other";
  return { expected_bytes: length(expected), received_bytes: length(bytes.length), content_length: length(response.headers.get("content-length")),
    stored_content_length: length(response.headers.get("x-goog-stored-content-length")), metadata_encoding: encoding(metadataEncoding),
    response_encoding: encoding(response.headers.get("content-encoding")), stored_encoding: encoding(response.headers.get("x-goog-stored-content-encoding")),
    content_kind: kind, signature, checksum_matches: checksumMatches, ...(transport ? { transport } : {}) };
}

export async function failureDiagnostic(response: Response, stage: ProviderStage, credentialEmail: string,
  context?: ReportContext): Promise<ProviderDiagnostic> {
  const result: ProviderDiagnostic = {
    event: "google_play_reports_provider_failure", schema_version: 1, stage, http_status: response.status,
    credential_matches_expected: credentialEmail === EXPECTED_SERVICE_ACCOUNT,
    report_month: context && validMonth(context.report_month) ? context.report_month : null,
    dimension: context && DIMENSIONS.includes(context.dimension) ? context.dimension : null,
    google_status: "OTHER", google_reasons: [], google_service: null, google_permission: null, body_state: "unavailable",
  };
  function reason(value: unknown) {
    const selected = typeof value === "string" && REASONS.has(value) ? value : "OTHER";
    if (!result.google_reasons.includes(selected) && result.google_reasons.length < 8) result.google_reasons.push(selected);
  }
  try {
    const body = await boundedJson(response, 16_384);
    result.body_state = "parsed";
    if (shape(body)) {
      if (typeof body.error === "string") reason(body.error); // OAuth error enum only, never error_description.
      else if (shape(body.error)) {
        const error = body.error;
        if (typeof error.status === "string" && STATUSES.has(error.status)) result.google_status = error.status;
        if (Array.isArray(error.errors)) for (const item of error.errors.slice(0, 8)) if (shape(item)) reason(item.reason);
        if (Array.isArray(error.details)) for (const item of error.details.slice(0, 8)) {
          if (!shape(item) || item["@type"] !== "type.googleapis.com/google.rpc.ErrorInfo") continue;
          reason(item.reason);
          if (shape(item.metadata)) {
            if (item.metadata.service === "storage.googleapis.com" || item.metadata.service === "oauth2.googleapis.com") result.google_service = item.metadata.service;
            if (item.metadata.permission === "storage.objects.get") result.google_permission = "storage.objects.get";
          }
        }
      }
    }
  } catch { /* Truncated, oversized, non-JSON or streaming failures never expose a body. */ }
  if (!result.google_reasons.length) result.google_reasons.push("OTHER");
  return result;
}

export async function logProviderFailure(response: Response, stage: ProviderStage, credentialEmail: string,
  logger: DiagnosticLogger, context?: ReportContext): Promise<void> {
  try { logger(await failureDiagnostic(response, stage, credentialEmail, context)); }
  catch { /* Diagnostics cannot change the provider's existing failure contract. */ }
}

/** Log fixed validation enums and optional bounded media evidence. Never log raw response bodies, header values, credentials or checksums. */
export function logValidationFailure(response: Response, stage: "metadata" | "media", credentialEmail: string,
  logger: DiagnosticLogger, context: ReportContext, failure: ValidationFailure, evidence?: MediaEvidence): void {
  try {
    logger({
      event: "google_play_reports_provider_failure", schema_version: 1, stage, http_status: response.status,
      credential_matches_expected: credentialEmail === EXPECTED_SERVICE_ACCOUNT,
      report_month: validMonth(context.report_month) ? context.report_month : null,
      dimension: DIMENSIONS.includes(context.dimension) ? context.dimension : null,
      google_status: "OTHER", google_reasons: [], google_service: null, google_permission: null,
      body_state: "unavailable", validation_failure: failure,
      ...(evidence ? { media_evidence: evidence } : {}),
    });
  } catch { /* Diagnostics cannot change the provider's existing failure contract. */ }
}
