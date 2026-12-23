/** Official Play reports only. No purchase mutation and no inferred gameplay DAU. */
export const PROJECT = "https://trfnodkchvztuomvvtkm.supabase.co";
export const PUBLISHABLE = "sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
export const PACKAGE = "com.playviralquiz.mobile";
export const BUCKET = "pubsite_prod_5029281732752181477";
export const TIMEZONE = "America/Los_Angeles";
// Verified in this app's Play Console Installs report tree on 19 December 2026.
export const FIRST_REPORT_MONTH = "202612";
export const DIMENSIONS = ["total", "country", "language", "app_version"] as const;
export type Dimension = typeof DIMENSIONS[number];
export const FLOW_METRICS = ["downloads", "device_downloads", "updates", "uninstalls", "install_events", "update_events", "uninstall_events"] as const;
export const SNAPSHOT_METRICS = ["current_user_installs", "current_device_installs", "total_user_installs", "active_device_installs"] as const;
export const METRICS = [...FLOW_METRICS, ...SNAPSHOT_METRICS];
export type Metric = typeof METRICS[number];
export type Shape = Record<string, unknown>;
export type ReportRow = { date: string; key: string; values: Partial<Record<Metric, number | null>> };
export type ReportObject = { report_month: string; dimension: Dimension; generation: string; updated_at: string; checksum: string; rows: ReportRow[] };
export type ReportReference = { report_month: string; dimension: Dimension; generation?: string };
export const MAX_REPORT_BYTES = 16 * 1024 * 1024;
export const MAX_REPORT_ROWS = 50_000;
export const MAX_BATCH_ROWS = 100_000;
export const MAX_BATCH_BYTES = 24 * 1024 * 1024;
export const ERROR_CODES = new Set([
  "admin_required", "login_required", "verified_email_required", "invalid_request", "invalid_origin", "method_not_allowed",
  "rate_limited", "sync_in_progress", "sync_lease_expired", "provider_not_configured", "provider_credentials_unavailable",
  "reports_permission_denied", "reports_unavailable", "report_too_large", "invalid_report", "invalid_provider_response",
  "report_changed", "stale_report_generation", "service_unavailable", "identity_provider_unavailable",
]);
export function shape(value: unknown): value is Shape { return value !== null && typeof value === "object" && !Array.isArray(value); }
export function safeError(error: unknown): string {
  return error instanceof Error && ERROR_CODES.has(error.message) ? error.message : "service_unavailable";
}
export function validMonth(value: string): boolean { return /^20\d{2}(0[1-9]|1[0-2])$/.test(value); }
export function objectName(month: string, dimension: Dimension): string {
  if (!validMonth(month) || !DIMENSIONS.includes(dimension)) throw Error("invalid_request");
  return `stats/installs/installs_${PACKAGE}_${month}_${dimension === "total" ? "overview" : dimension}.csv`;
}
export function reportMonths(now: number): string[] {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, year: "numeric", month: "2-digit" }).formatToParts(new Date(now));
  const year = Number(parts.find(p => p.type === "year")?.value);
  const month = Number(parts.find(p => p.type === "month")?.value);
  const current = `${year}${String(month).padStart(2, "0")}`;
  const previous = month === 1 ? `${year - 1}12` : `${year}${String(month - 1).padStart(2, "0")}`;
  return [previous, current].filter(value => value >= FIRST_REPORT_MONTH);
}
/** Match the complete server plan, not an arbitrary month supplied by a caller. */
export function isReportMonthPlan(value: unknown, now: number): value is string[] {
  const expected = reportMonths(now);
  return Array.isArray(value) && value.length >= 1 && value.length <= 2 && value.length === expected.length &&
    value.every((month, index) => typeof month === "string" && validMonth(month) && month === expected[index]);
}
export async function boundedBytes(input: Request | Response, maximum: number): Promise<Uint8Array> {
  const length = input.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > maximum)) throw Error("report_too_large");
  if (!input.body) throw Error("invalid_provider_response");
  const reader = input.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > maximum) { await reader.cancel(); throw Error("report_too_large"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const result = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
  return result;
}
export async function boundedJson(input: Request | Response, maximum: number): Promise<unknown> {
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await boundedBytes(input, maximum)));
}
