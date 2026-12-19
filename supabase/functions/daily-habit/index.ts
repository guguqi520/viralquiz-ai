/** Account-owned Free daily journeys. No generation, payments or notifications.
 * Fresh Auth plus the still-live database Auth session own every request. */
const PROJECT = "https://trfnodkchvztuomvvtkm.supabase.co";
const PUBLISHABLE = "sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const ORIGINS = new Set(["https://playviralquiz.com", "https://guguqi520.github.io", "https://localhost", "capacitor://localhost"]);
const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const MAX_BODY = 2048;
export const LOCALES = ["en", "zh-CN", "zh-TW", "es", "pt-BR", "ja", "de", "fr", "id", "ko"] as const;
export type HabitAction = "status" | "enroll" | "start" | "resume" | "answer";
type Shape = Record<string, unknown>;
export type VerifiedHabitUser = { id: string; authSessionId: string; email_confirmed_at: string };
export type HabitDependencies = {
  verifyUser: (token: string) => Promise<VerifiedHabitUser | null>;
  executeRpc: (user: VerifiedHabitUser, action: HabitAction, payload: Shape, options: {platform: "web" | "android" | "ios"}) => Promise<Shape>;
};
function shape(value: unknown): value is Shape { return value !== null && typeof value === "object" && !Array.isArray(value); }
function exactKeys(value: Shape, wanted: string[]): boolean {
  return Object.keys(value).length === wanted.length && wanted.every(key => Object.hasOwn(value, key));
}
function uuid(value: unknown): value is string { return typeof value === "string" && UUID.test(value); }
function locale(value: unknown): boolean { return typeof value === "string" && LOCALES.includes(value as typeof LOCALES[number]); }
export function validateHabitRequest(raw: unknown): {action: HabitAction; payload: Shape} | null {
  if (!shape(raw)) return null;
  if (raw.action === "status" && exactKeys(raw, ["action", "locale"]) && locale(raw.locale)) return { action: "status", payload: { locale: raw.locale } };
  if (raw.action === "enroll" && exactKeys(raw, ["action", "time_zone"]) && typeof raw.time_zone === "string" && /^[A-Za-z][A-Za-z0-9_+\/-]{0,99}$/.test(raw.time_zone)) {
    return { action: "enroll", payload: { time_zone: raw.time_zone } };
  }
  if (raw.action === "start" && exactKeys(raw, ["action", "locale", "request_id"]) && locale(raw.locale) && uuid(raw.request_id)) return { action: "start", payload: { locale: raw.locale, request_id: raw.request_id } };
  if (raw.action === "resume" && exactKeys(raw, ["action", "session_id"]) && uuid(raw.session_id)) return { action: "resume", payload: { session_id: raw.session_id } };
  if (raw.action === "answer" && exactKeys(raw, ["action", "session_id", "position", "selected_index", "request_id"]) && uuid(raw.session_id) && uuid(raw.request_id) &&
      Number.isInteger(raw.position) && Number(raw.position) >= 1 && Number(raw.position) <= 5 &&
      Number.isInteger(raw.selected_index) && Number(raw.selected_index) >= 0 && Number(raw.selected_index) <= 15) {
    return { action: "answer", payload: { session_id: raw.session_id, position: raw.position, selected_index: raw.selected_index, request_id: raw.request_id } };
  }
  return null;
}
// Called only after Auth verifies the same signed token. This parser never
// authorizes a user from an unverified claim or accepts a claim from the body.
function claimsFromVerifiedToken(token: string): Shape | null {
  try {
    const segment = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(segment + "=".repeat((4 - segment.length % 4) % 4)), ch => ch.charCodeAt(0));
    const value: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    return shape(value) ? value : null;
  } catch { return null; }
}
function headers(origin: string): HeadersInit {
  return { "Content-Type": "application/json", "Cache-Control": "private, no-store", "Pragma": "no-cache", "Vary": "Origin",
    "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info", "Access-Control-Allow-Methods": "POST,OPTIONS" };
}
function reply(origin: string, status: number, error: string, data?: Shape): Response {
  const h = new Headers(headers(origin));
  if (status === 429) h.set("Retry-After", "300");
  return Response.json(data ?? { ok: false, error }, { status, headers: h });
}
async function readBody(req: Request): Promise<unknown> {
  const contentLength = req.headers.get("content-length");
  if (contentLength !== null && (!/^\d+$/.test(contentLength) || Number(contentLength) > MAX_BODY)) throw Error("body_too_large");
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json") || !req.body) throw Error("invalid_json");
  const reader = req.body.getReader();
  const pieces: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY) { await reader.cancel(); throw Error("body_too_large"); }
      pieces.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const piece of pieces) { bytes.set(piece, offset); offset += piece.byteLength; }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}
function secret(): string {
  try {
    const map: unknown = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (shape(map) && typeof map.default === "string" && map.default.startsWith("sb_secret_")) return map.default;
  } catch { /* Legacy server credential below; neither is returned or logged. */ }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (legacy.startsWith("eyJ")) return legacy;
  throw Error("server_credentials_unavailable");
}
export async function verifyHabitUser(token: string, fetcher: typeof fetch = fetch): Promise<VerifiedHabitUser | null> {
  const response = await fetcher(PROJECT + "/auth/v1/user", { method: "GET", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { apikey: PUBLISHABLE, Authorization: "Bearer " + token, Accept: "application/json" } });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw Error("auth_unavailable");
  const user: unknown = await response.json();
  if (!shape(user) || typeof user.id !== "string" || !UUID.test(user.id) || typeof user.email !== "string" || !user.email ||
    typeof user.email_confirmed_at !== "string" || !user.email_confirmed_at) return null;
  if (user.is_anonymous === true) return null;
  const claims = claimsFromVerifiedToken(token);
  if (!claims || claims.sub !== user.id || typeof claims.session_id !== "string" || !UUID.test(claims.session_id)) return null;
  return { id: user.id, authSessionId: claims.session_id, email_confirmed_at: user.email_confirmed_at };
}
export async function executeHabitRpc(user: VerifiedHabitUser, action: HabitAction, payload: Shape,
  options: { fetcher?: typeof fetch; serverKey?: string; platform?: "web" | "android" | "ios" } = {}): Promise<Shape> {
  const key = options.serverKey ?? secret();
  const response = await (options.fetcher ?? fetch)(PROJECT + "/rest/v1/rpc/vq_daily_habit_observed_v1", {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ p_user_id: user.id, p_auth_session_id: user.authSessionId, p_action: action, p_payload: payload, p_platform: options.platform ?? "web" }) });
  if (!response.ok) throw Error("private_gateway_unavailable");
  const data: unknown = await response.json();
  if (!shape(data) || typeof data.ok !== "boolean") throw Error("private_gateway_invalid");
  return data;
}
const ERROR_STATUS: Record<string, number> = {
  invalid_request: 400, invalid_time_zone: 400, login_required: 401, verified_email_required: 401, session_expired: 401,
  age_confirmation_required: 403, session_not_found: 404, enrollment_required: 409, time_zone_locked: 409,
  session_locale_locked: 409, request_conflict: 409, answer_conflict: 409, question_order: 409, session_closed: 409,
  content_changed: 409, content_unavailable: 409, rate_limited: 429,
};
export async function handleDailyHabit(req: Request, deps: HabitDependencies = { verifyUser: verifyHabitUser, executeRpc: executeHabitRpc }): Promise<Response> {
  const origin = req.headers.get("origin") ?? "";
  if (!ORIGINS.has(origin)) return reply("null", 403, "invalid_origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
  if (req.method !== "POST") return reply(origin, 405, "method_not_allowed");
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (token.length < 15 || token.length > 8192 || token.split(".").length !== 3 || !/^[A-Za-z0-9_.-]+$/.test(token)) return reply(origin, 401, "login_required");
  let parsed: ReturnType<typeof validateHabitRequest>;
  try { parsed = validateHabitRequest(await readBody(req)); }
  catch (error) { return reply(origin, error instanceof Error && error.message === "body_too_large" ? 413 : 400, "invalid_request"); }
  if (!parsed) return reply(origin, 400, "invalid_request");
  try {
    const user = await deps.verifyUser(token);
    if (!user || !uuid(user.id) || !uuid(user.authSessionId) || !user.email_confirmed_at) return reply(origin, 401, "verified_email_required");
    const platform = origin === "https://localhost" ? "android" : origin === "capacitor://localhost" ? "ios" : "web";
    const result = await deps.executeRpc(user, parsed.action, parsed.payload, {platform});
    if (result.ok !== true) {
      const code = String(result.error);
      const status = ERROR_STATUS[code];
      if (!status) return reply(origin, 503, "service_unavailable");
      // The private RPC returns only fixed codes and bounded public context.
      const safe: Shape = { ok: false, error: code };
      if (locale(result.locale)) safe.locale = result.locale;
      if (Number.isInteger(result.available_count) && Number(result.available_count) >= 0) safe.available_count = result.available_count;
      if (result.required === 5) safe.required = 5;
      if (shape(result.session) && uuid(result.session.id)) safe.session = result.session;
      return reply(origin, status, code, safe);
    }
    if (result.account_id !== user.id) return reply(origin, 503, "service_unavailable");
    return reply(origin, 200, "", result);
  } catch { return reply(origin, 503, "service_unavailable"); }
}
if (import.meta.main) Deno.serve(request => handleDailyHabit(request));
