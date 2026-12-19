/** Verified player preferences + minimal, private usage insights.
 * No email delivery, marketing campaign, payment or question-content operations.
 * User identity and admin role are always read from Auth, never request payloads.
 */
const PROJECT = "https://trfnodkchvztuomvvtkm.supabase.co";
const PUBLISHABLE = "sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
// Capacitor uses exact local origins for bundled Android and iOS assets.
// Origin acceptance never substitutes for verified Auth ownership.
const ORIGINS = new Set(["https://playviralquiz.com", "https://guguqi520.github.io", "https://localhost", "capacitor://localhost"]);
const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export const CATEGORIES = ["logic", "trivia", "visual", "featured", "ai", "daily", "random", "personality", "memory", "reflex", "speed", "couple", "video", "fortune", "premium"] as const;
const SURFACES = ["home", "free_library", "premium_library"];
const CONSENT_VERSION = "2026-12-10";
const AGE_POLICY_VERSION = "2026-12-12";
const MAX_BODY = 16384;
export type PlayerAction = "profile_get" | "profile_update" | "age_update" | "event_batch" | "admin_dashboard";
type Shape = Record<string, unknown>;
export type VerifiedPlayer = { id: string; email_confirmed_at: string; app_metadata?: Shape };
export type PlayerDependencies = {
  verifyUser: (token: string) => Promise<VerifiedPlayer | null>;
  executeRpc: (userId: string, action: PlayerAction, payload: Shape, observedPlatform: "web" | "android" | "ios") => Promise<Shape>;
};
function shape(value: unknown): value is Shape {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function keys(value: Shape, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}
function integer(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && Number(value) >= min && Number(value) <= max;
}
function category(value: unknown): value is string {
  return typeof value === "string" && CATEGORIES.includes(value as typeof CATEGORIES[number]);
}
export function validatePlayerRequest(raw: unknown): { action: PlayerAction; payload: Shape } | null {
  if (!shape(raw)) return null;
  if (raw.action === "profile_get") {
    return keys(raw, ["action"]) ? { action: "profile_get", payload: {} } : null;
  }
  // A coarse, self-declared age group, never a date of birth or verified age.
  // Under-13 choices are handled before the client requests an email code.
  if (raw.action === "age_update") {
    if (!keys(raw, ["action", "age_band", "age_policy_version"]) ||
      typeof raw.age_band !== "string" || !["13_17", "18_or_over"].includes(raw.age_band) || raw.age_policy_version !== AGE_POLICY_VERSION) return null;
    return { action: "age_update", payload: { age_band: raw.age_band, age_policy_version: raw.age_policy_version } };
  }
  if (raw.action === "profile_update") {
    if (!keys(raw, ["action", "marketing_opt_in", "consent_version", "preferred_categories", "preferred_difficulty", "preferred_session_minutes"]) || Object.keys(raw).length < 2) return null;
    if ("marketing_opt_in" in raw) {
      if (typeof raw.marketing_opt_in !== "boolean" || raw.consent_version !== CONSENT_VERSION) return null;
    } else if ("consent_version" in raw) return null;
    if ("preferred_categories" in raw && (!Array.isArray(raw.preferred_categories) || raw.preferred_categories.length > 15 || !raw.preferred_categories.every(category) || new Set(raw.preferred_categories).size !== raw.preferred_categories.length)) return null;
    if ("preferred_difficulty" in raw && !["any", "easy", "medium", "hard"].includes(String(raw.preferred_difficulty))) return null;
    if ("preferred_session_minutes" in raw && raw.preferred_session_minutes !== null && ![5, 10, 20].includes(Number(raw.preferred_session_minutes))) return null;
    if ("preferred_session_minutes" in raw && raw.preferred_session_minutes !== null && !integer(raw.preferred_session_minutes, 5, 20)) return null;
    const { action: _action, ...payload } = raw;
    return { action: "profile_update", payload };
  }
  if (raw.action === "event_batch") {
    if (!keys(raw, ["action", "events"]) || !Array.isArray(raw.events) || raw.events.length < 1 || raw.events.length > 5) return null;
    for (const e of raw.events) {
      if (!shape(e) || !keys(e, ["type", "round_id", "sequence", "category", "surface", "active_seconds", "answered_count", "correct_count", "timeouts_count", "completed", "question_count"]) ||
        !["start", "progress", "finish"].includes(String(e.type)) || typeof e.round_id !== "string" || !UUID.test(e.round_id) ||
        !integer(e.sequence, 0, 100000) || !category(e.category) || !SURFACES.includes(String(e.surface)) ||
        !integer(e.active_seconds, 0, 7200) || !integer(e.answered_count, 0, 1000) ||
        !integer(e.correct_count, 0, 1000) || !integer(e.timeouts_count, 0, 1000) ||
        e.correct_count + e.timeouts_count > e.answered_count) return null;
      if ("question_count" in e && (!integer(e.question_count, 1, 1000) || e.answered_count > e.question_count)) return null;
      if (e.type === "start" && (e.sequence !== 0 || e.active_seconds !== 0 || e.answered_count !== 0 || e.correct_count !== 0 || e.timeouts_count !== 0)) return null;
      if (e.type !== "start" && e.sequence === 0) return null;
      if (e.type === "finish" ? typeof e.completed !== "boolean" : "completed" in e) return null;
      if (["personality", "couple", "fortune"].includes(e.category) && (e.correct_count !== 0 || e.timeouts_count !== 0)) return null;
    }
    return { action: "event_batch", payload: { events: raw.events } };
  }
  if (raw.action === "admin_dashboard") {
    if (!keys(raw, ["action", "days", "category", "consent", "search", "limit", "offset"])) return null;
    const days = raw.days ?? 30, selectedCategory = raw.category ?? "all", consent = raw.consent ?? "all";
    const search = raw.search ?? "", limit = raw.limit ?? 50, offset = raw.offset ?? 0;
    if (!integer(days, 7, 90) || ![7, 30, 90].includes(days) || (selectedCategory !== "all" && !category(selectedCategory)) ||
      !["all", "opted_in", "not_opted_in"].includes(String(consent)) || typeof search !== "string" || search.length > 100 ||
      !integer(limit, 1, 50) || !integer(offset, 0, 10000)) return null;
    return { action: "admin_dashboard", payload: { days, category: selectedCategory, consent, search: search.trim(), limit, offset } };
  }
  return null;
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
async function verifyUser(token: string): Promise<VerifiedPlayer | null> {
  const response = await fetch(PROJECT + "/auth/v1/user", { method: "GET", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { apikey: PUBLISHABLE, Authorization: "Bearer " + token, Accept: "application/json" } });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw Error("auth_unavailable");
  const user: unknown = await response.json();
  if (!shape(user) || typeof user.id !== "string" || !UUID.test(user.id) || typeof user.email !== "string" || !user.email ||
    typeof user.email_confirmed_at !== "string" || !user.email_confirmed_at) return null;
  return { id: user.id, email_confirmed_at: user.email_confirmed_at, app_metadata: shape(user.app_metadata) ? user.app_metadata : {} };
}
async function executeRpc(userId: string, action: PlayerAction, payload: Shape, observedPlatform: "web" | "android" | "ios"): Promise<Shape> {
  const key = secret();
  const response = await fetch(PROJECT + "/rest/v1/rpc/vq_player_analytics_observed_v1", {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ p_user_id: userId, p_action: action, p_payload: payload, p_platform: observedPlatform }) });
  if (!response.ok) throw Error("private_gateway_unavailable");
  const data: unknown = await response.json();
  if (!shape(data) || typeof data.ok !== "boolean") throw Error("private_gateway_invalid");
  return data;
}
export async function handlePlayerAnalytics(req: Request, deps: PlayerDependencies = { verifyUser, executeRpc }): Promise<Response> {
  const origin = req.headers.get("origin") ?? "";
  if (!ORIGINS.has(origin)) return reply("null", 403, "invalid_origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
  if (req.method !== "POST") return reply(origin, 405, "method_not_allowed");
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (token.length < 15 || token.length > 8192 || token.split(".").length !== 3 || !/^[A-Za-z0-9_.-]+$/.test(token)) return reply(origin, 401, "login_required");
  let parsed: ReturnType<typeof validatePlayerRequest>;
  try { parsed = validatePlayerRequest(await readBody(req)); }
  catch (error) { return reply(origin, error instanceof Error && error.message === "body_too_large" ? 413 : 400, "invalid_request"); }
  if (!parsed) return reply(origin, 400, "invalid_request");
  try {
    const user = await deps.verifyUser(token);
    if (!user || !UUID.test(user.id) || !user.email_confirmed_at) return reply(origin, 401, "verified_email_required");
    if (parsed.action === "admin_dashboard" && user.app_metadata?.premium_editor !== true) return reply(origin, 403, "admin_required");
    // Observed transport source only; it never authorizes an account or purchase.
    const observedPlatform = origin === "https://localhost" ? "android" : origin === "capacitor://localhost" ? "ios" : "web";
    const result = await deps.executeRpc(user.id, parsed.action, parsed.payload, observedPlatform);
    if (result.ok !== true) {
      const reason = ["invalid_request", "verified_email_required", "admin_required", "rate_limited", "consent_version_required", "marketing_age_required"].includes(String(result.error)) ? String(result.error) : "service_unavailable";
      const status = ["admin_required", "marketing_age_required"].includes(reason) ? 403 : reason === "verified_email_required" ? 401 : reason === "rate_limited" ? 429 : reason === "service_unavailable" ? 503 : 400;
      return reply(origin, status, reason);
    }
    return reply(origin, 200, "", result);
  } catch { return reply(origin, 503, "service_unavailable"); }
}
if (import.meta.main) Deno.serve((request) => handlePlayerAnalytics(request));
