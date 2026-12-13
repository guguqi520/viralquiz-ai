/** Account-deletion intake/status. No account erasure, payment or email delivery. */
const PROJECT = "https://trfnodkchvztuomvvtkm.supabase.co";
const PUBLISHABLE = "sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const ORIGINS = new Set(["https://playviralquiz.com", "https://guguqi520.github.io", "https://localhost", "capacitor://localhost"]);
const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const LANGUAGES = ["en", "zh-CN", "zh-TW", "es", "pt-BR", "ja", "de", "fr", "id", "ko"];
const MAX_BODY = 2048;
type Shape = Record<string, unknown>;
export type DeletionAction = "status" | "submit" | "cancel" | "admin_queue" | "admin_start" | "admin_complete";
export type VerifiedAccount = { id: string; role: string; email_confirmed_at: string; is_anonymous: boolean; app_metadata?: Shape };
export type DeletionDependencies = {
  verifyUser: (token: string) => Promise<VerifiedAccount | null>;
  executeRpc: (userId: string, action: DeletionAction, payload: Shape) => Promise<Shape>;
};
function shape(value: unknown): value is Shape { return value !== null && typeof value === "object" && !Array.isArray(value); }
function keys(value: Shape, allowed: readonly string[]): boolean { return Object.keys(value).every(key => allowed.includes(key)); }
function integer(value: unknown, low: number, high: number): value is number { return Number.isInteger(value) && Number(value) >= low && Number(value) <= high; }
export function validateDeletionRequest(raw: unknown): { action: DeletionAction; payload: Shape } | null {
  if (!shape(raw)) return null;
  if (raw.action === "status") return keys(raw, ["action"]) ? { action: "status", payload: {} } : null;
  if (raw.action === "submit") {
    if (!keys(raw, ["action", "confirmed", "confirmation_version", "locale"]) || raw.confirmed !== true ||
      raw.confirmation_version !== "2026-12-11" || typeof raw.locale !== "string" || !LANGUAGES.includes(raw.locale)) return null;
    return { action: "submit", payload: { confirmed: true, confirmation_version: raw.confirmation_version, locale: raw.locale } };
  }
  if (raw.action === "admin_queue") {
    const limit = raw.limit ?? 20, offset = raw.offset ?? 0;
    return keys(raw, ["action", "limit", "offset"]) && integer(limit, 1, 20) && integer(offset, 0, 10000)
      ? { action: "admin_queue", payload: { limit, offset } } : null;
  }
  if (["cancel", "admin_start", "admin_complete"].includes(String(raw.action))) {
    if (typeof raw.request_id !== "string" || !UUID.test(raw.request_id)) return null;
    if (raw.action === "admin_complete") {
      return keys(raw, ["action", "request_id", "cleanup_confirmed", "notification_confirmed"]) &&
        raw.cleanup_confirmed === true && raw.notification_confirmed === true
        ? { action: "admin_complete", payload: { request_id: raw.request_id, cleanup_confirmed: true, notification_confirmed: true } } : null;
    }
    return keys(raw, ["action", "request_id"]) ? { action: raw.action as DeletionAction, payload: { request_id: raw.request_id } } : null;
  }
  return null;
}
function headers(origin: string): HeadersInit {
  return { "Content-Type": "application/json", "Cache-Control": "private, no-store", Pragma: "no-cache", Vary: "Origin",
    "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info", "Access-Control-Allow-Methods": "POST,OPTIONS" };
}
function reply(origin: string, status: number, error: string, data?: Shape): Response {
  const resultHeaders = new Headers(headers(origin));
  if (status === 429) resultHeaders.set("Retry-After", "300");
  return Response.json(data ?? { ok: false, error }, { status, headers: resultHeaders });
}
async function readBody(req: Request): Promise<unknown> {
  const length = req.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BODY)) throw Error("body_too_large");
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json") || !req.body) throw Error("invalid_request");
  const reader = req.body.getReader(), chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY) { await reader.cancel(); throw Error("body_too_large"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}
function serverSecret(): string {
  try {
    const value: unknown = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (shape(value) && typeof value.default === "string" && value.default.startsWith("sb_secret_")) return value.default;
  } catch { /* A legacy server credential may be configured instead. Never log either. */ }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (legacy.startsWith("eyJ")) return legacy;
  throw Error("server_credentials_unavailable");
}
async function verifyUser(token: string): Promise<VerifiedAccount | null> {
  const response = await fetch(PROJECT + "/auth/v1/user", { method: "GET", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { apikey: PUBLISHABLE, Authorization: "Bearer " + token, Accept: "application/json" } });
  if ([401, 403].includes(response.status)) return null;
  if (!response.ok) throw Error("auth_unavailable");
  const user: unknown = await response.json();
  if (!shape(user) || typeof user.id !== "string" || !UUID.test(user.id) || user.role !== "authenticated" || user.is_anonymous !== false ||
    typeof user.email_confirmed_at !== "string" || !user.email_confirmed_at) return null;
  return { id: user.id, role: "authenticated", is_anonymous: false, email_confirmed_at: user.email_confirmed_at,
    app_metadata: shape(user.app_metadata) ? user.app_metadata : {} };
}
async function executeRpc(userId: string, action: DeletionAction, payload: Shape): Promise<Shape> {
  const key = serverSecret();
  const response = await fetch(PROJECT + "/rest/v1/rpc/vq_account_deletion_gateway_v1", {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ p_user_id: userId, p_action: action, p_payload: payload }) });
  if (!response.ok) throw Error("private_gateway_unavailable");
  const data: unknown = await response.json();
  if (!shape(data) || typeof data.ok !== "boolean") throw Error("private_gateway_invalid");
  return data;
}
export async function handleDeletionRequest(req: Request, deps: DeletionDependencies = { verifyUser, executeRpc }): Promise<Response> {
  const origin = req.headers.get("origin") ?? "";
  if (!ORIGINS.has(origin)) return reply("null", 403, "invalid_origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
  if (req.method !== "POST") return reply(origin, 405, "method_not_allowed");
  const auth = req.headers.get("authorization") ?? "", token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (token.length < 15 || token.length > 8192 || token.split(".").length !== 3 || !/^[A-Za-z0-9_.-]+$/.test(token)) return reply(origin, 401, "login_required");
  let parsed: ReturnType<typeof validateDeletionRequest>;
  try { parsed = validateDeletionRequest(await readBody(req)); }
  catch (error) { return reply(origin, error instanceof Error && error.message === "body_too_large" ? 413 : 400, "invalid_request"); }
  if (!parsed) return reply(origin, 400, "invalid_request");
  try {
    const user = await deps.verifyUser(token);
    if (!user || !UUID.test(user.id) || user.role !== "authenticated" || user.is_anonymous !== false || !user.email_confirmed_at) return reply(origin, 401, "verified_email_required");
    if (parsed.action.startsWith("admin_") && user.app_metadata?.premium_editor !== true) return reply(origin, 403, "admin_required");
    const result = await deps.executeRpc(user.id, parsed.action, parsed.payload);
    if (result.ok !== true) {
      const reason = ["invalid_request", "verified_email_required", "admin_required", "rate_limited", "confirmation_required", "completion_confirmation_required",
        "request_not_found", "request_closed", "account_still_exists"].includes(String(result.error)) ? String(result.error) : "service_unavailable";
      const status = reason === "admin_required" ? 403 : reason === "verified_email_required" ? 401 : reason === "rate_limited" ? 429 :
        reason === "service_unavailable" ? 503 : reason === "request_not_found" ? 404 : ["request_closed", "account_still_exists"].includes(reason) ? 409 : 400;
      return reply(origin, status, reason);
    }
    return reply(origin, 200, "", result);
  } catch { return reply(origin, 503, "service_unavailable"); }
}
if (import.meta.main) Deno.serve(request => handleDeletionRequest(request));
