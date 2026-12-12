import { handlePlayerAnalytics, validatePlayerRequest, type PlayerDependencies, type VerifiedPlayer } from "../supabase/functions/player-analytics/index.ts";

function assert(value: unknown, message = "assertion failed"): asserts value {
  if (!value) throw new Error(message);
}
const UID = "11111111-1111-4111-8111-111111111111";
const RID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TOKEN = "fixturehead.fixturebody.fixturesignature";
const ORIGIN = "https://playviralquiz.com";
const verified: VerifiedPlayer = { id: UID, email_confirmed_at: "2026-12-10T00:00:00Z", app_metadata: {} };
function request(body: unknown, options: { origin?: string; token?: string; method?: string; raw?: string; length?: string } = {}): Request {
  const method = options.method ?? "POST";
  const headers: Record<string, string> = { Origin: options.origin ?? ORIGIN, "Content-Type": "application/json" };
  if (options.token !== "") headers.Authorization = "Bearer " + (options.token ?? TOKEN);
  if (options.length !== undefined) headers["Content-Length"] = options.length;
  return new Request("https://example.invalid/functions/v1/player-analytics", { method, headers,
    ...(method === "POST" ? { body: options.raw ?? JSON.stringify(body) } : {}) });
}
function dependencies(user: VerifiedPlayer | null = verified, result: Record<string, unknown> = { ok: true, profile: { marketing_opt_in: false } }) {
  const calls: { userId: string; action: string; payload: Record<string, unknown> }[] = [];
  const deps: PlayerDependencies = {
    verifyUser: async (token) => { assert(token === TOKEN, "must verify the supplied session"); return user; },
    executeRpc: async (userId, action, payload) => { calls.push({ userId, action, payload }); return result; },
  };
  return { deps, calls };
}
const start = { type: "start", round_id: RID, sequence: 0, category: "logic", surface: "home", active_seconds: 0, answered_count: 0, correct_count: 0, timeouts_count: 0, question_count: 5 };

Deno.test("profile preferences do not manufacture marketing consent", () => {
  const v = validatePlayerRequest({ action: "profile_update", preferred_categories: ["logic"], preferred_difficulty: "hard", preferred_session_minutes: 5 });
  assert(v && !("marketing_opt_in" in v.payload));
  for (const body of [
    { action: "profile_update", marketing_opt_in: true },
    { action: "profile_update", marketing_opt_in: "true", consent_version: "2026-12-10" },
    { action: "profile_update", marketing_opt_in: true, consent_version: "old" },
    { action: "profile_update", consent_version: "2026-12-10" },
    { action: "profile_update", preferred_categories: ["logic", "logic"] },
    { action: "profile_update", preferred_categories: ["unknown"] },
    { action: "profile_update", preferred_session_minutes: "5" },
  ]) assert(validatePlayerRequest(body) === null);
  assert(validatePlayerRequest({ action: "profile_update", marketing_opt_in: false, consent_version: "2026-12-10", preferred_session_minutes: null }));
});
Deno.test("age declaration permits only a coarse group and a current version", () => {
  for (const age_band of ["13_17", "18_or_over"]) {
    const parsed = validatePlayerRequest({ action: "age_update", age_band, age_policy_version: "2026-12-12" });
    assert(parsed?.action === "age_update" && parsed.payload.age_band === age_band);
  }
  for (const body of [
    { age_band: "under_13", age_policy_version: "2026-12-12" },
    { age_band: "unknown", age_policy_version: "2026-12-12" },
    { age_band: ["18_or_over"], age_policy_version: "2026-12-12" },
    { age_band: "18_or_over" },
    { age_band: "18_or_over", age_policy_version: "old" },
    { age_band: "18_or_over", age_policy_version: "2026-12-12", date_of_birth: "2000-01-01" },
    { age_band: "18_or_over", age_policy_version: "2026-12-12", user_id: UID },
    { age_band: "18_or_over", age_policy_version: "2026-12-12", marketing_opt_in: true },
  ]) assert(validatePlayerRequest({ action: "age_update", ...body }) === null);
});
Deno.test("age and marketing use only the verified account and database eligibility", async () => {
  const { deps, calls } = dependencies();
  const response = await handlePlayerAnalytics(request({ action: "age_update", age_band: "13_17", age_policy_version: "2026-12-12" }), deps);
  assert(response.status === 200 && calls.length === 1 && calls[0].userId === UID);
  assert(calls[0].action === "age_update" && calls[0].payload.age_band === "13_17");
  const denied = dependencies(verified, { ok: false, error: "marketing_age_required" });
  const attempt = await handlePlayerAnalytics(request({ action: "profile_update", marketing_opt_in: true, consent_version: "2026-12-10" }), denied.deps);
  assert(attempt.status === 403 && (await attempt.json()).error === "marketing_age_required");
  assert((await handlePlayerAnalytics(request({ action: "age_update", age_band: "18_or_over", age_policy_version: "2026-12-12" }, { token: "" }), deps)).status === 401);
});
Deno.test("telemetry only permits bounded aggregate counters", () => {
  assert(validatePlayerRequest({ action: "event_batch", events: [start] }));
  assert(validatePlayerRequest({ action: "event_batch", events: [{ ...start, type: "finish", sequence: 1, active_seconds: 15, answered_count: 5, correct_count: 4, timeouts_count: 1, completed: true }] }));
  for (const patch of [
    { active_seconds: 1 }, { sequence: 1 }, { round_id: "not-a-uuid" },
    { category: "health-diagnosis" }, { surface: "external" }, { email: "x@example.invalid" },
    { answer: "sensitive raw answer" }, { user_id: UID }, { question_id: "private-question" },
    { type: "progress", sequence: 1, active_seconds: 7201 },
    { type: "progress", sequence: 1, answered_count: 1, correct_count: 2 },
    { type: "progress", sequence: 1, answered_count: 5, correct_count: 5, timeouts_count: 1 },
    { type: "finish", sequence: 1 },
    { type: "progress", sequence: 1, category: "personality", answered_count: 1, correct_count: 1 },
  ]) assert(validatePlayerRequest({ action: "event_batch", events: [{ ...start, ...patch }] }) === null, JSON.stringify(patch));
  assert(validatePlayerRequest({ action: "event_batch", events: Array(6).fill(start) }) === null);
});
Deno.test("browser identity and role injection are rejected", async () => {
  const { deps, calls } = dependencies();
  for (const body of [
    { action: "profile_get", user_id: UID },
    { action: "profile_get", email: "x@example.invalid" },
    { action: "admin_dashboard", app_metadata: { premium_editor: true } },
  ]) assert((await handlePlayerAnalytics(request(body), deps)).status === 400);
  assert(calls.length === 0);
});
Deno.test("origin, method, anonymous and unverified requests fail before private RPC", async () => {
  const { deps, calls } = dependencies();
  assert((await handlePlayerAnalytics(request({ action: "profile_get" }, { origin: "https://attacker.invalid" }), deps)).status === 403);
  assert((await handlePlayerAnalytics(request(null, { method: "GET" }), deps)).status === 405);
  assert((await handlePlayerAnalytics(request({ action: "profile_get" }, { token: "" }), deps)).status === 401);
  assert((await handlePlayerAnalytics(request({ action: "profile_get" }, { token: "malformed" }), deps)).status === 401);
  assert((await handlePlayerAnalytics(request(null, { method: "OPTIONS", token: "" }), deps)).status === 204);
  const missing = dependencies(null);
  assert((await handlePlayerAnalytics(request({ action: "profile_get" }), missing.deps)).status === 401);
  const unverified = dependencies({ ...verified, email_confirmed_at: "" });
  assert((await handlePlayerAnalytics(request({ action: "profile_get" }), unverified.deps)).status === 401);
  assert(calls.length === 0 && missing.calls.length === 0 && unverified.calls.length === 0);
});
Deno.test("ordinary user cannot read admin emails even with editable metadata", async () => {
  const forged = { ...verified, user_metadata: { premium_editor: true } };
  const { deps, calls } = dependencies(forged);
  const response = await handlePlayerAnalytics(request({ action: "admin_dashboard" }), deps);
  assert(response.status === 403 && calls.length === 0);
  assert(!(await response.text()).includes("@"));
});
Deno.test("server verified UUID is the only identity passed to the private gateway", async () => {
  const { deps, calls } = dependencies();
  const response = await handlePlayerAnalytics(request({ action: "event_batch", events: [start] }), deps);
  assert(response.status === 200 && calls.length === 1 && calls[0].userId === UID);
  assert(calls[0].action === "event_batch" && !("user_id" in calls[0].payload));
  assert(response.headers.get("Cache-Control") === "private, no-store");
  assert(response.headers.get("Access-Control-Allow-Origin") === ORIGIN);
});
Deno.test("installed Android and iOS origins preserve authentication and account ownership", async () => {
 for (const origin of ["https://localhost", "capacitor://localhost"]) {
  const { deps, calls } = dependencies();
  const preflight = await handlePlayerAnalytics(request(null, { origin, method: "OPTIONS", token: "" }), deps);
  assert(preflight.status === 204 && preflight.headers.get("Access-Control-Allow-Origin") === origin);
  assert((await handlePlayerAnalytics(request({ action: "profile_get" }, { origin, token: "" }), deps)).status === 401);
  for (const origin of ["http://localhost", "https://localhost:444", "https://localhost.attacker.invalid", "capacitor://localhost:444", "capacitor://localhost.attacker.invalid", "capacitor://127.0.0.1", "capacitor://localhost/", "null"])
    assert((await handlePlayerAnalytics(request({ action: "profile_get" }, { origin }), deps)).status === 403);
  // Snapshot the pre-auth calls so TypeScript does not narrow the mutable
  // array length across the asynchronous authenticated request below.
  assert(calls.slice().length === 0);
  const response = await handlePlayerAnalytics(request({ action: "profile_get" }, { origin }), deps);
  assert(response.status === 200 && response.headers.get("Access-Control-Allow-Origin") === origin);
  assert(calls.length === 1 && calls[0].userId === UID);
 }
});
Deno.test("admin needs both Auth app_metadata and fresh database authorization", async () => {
  const admin = { ...verified, app_metadata: { premium_editor: true } };
  const revoked = dependencies(admin, { ok: false, error: "admin_required" });
  assert((await handlePlayerAnalytics(request({ action: "admin_dashboard" }), revoked.deps)).status === 403);
  const allowed = dependencies(admin, { ok: true, players: [{ email: "fixture@example.invalid" }] });
  const response = await handlePlayerAnalytics(request({ action: "admin_dashboard", days: 90, consent: "opted_in", search: " fixture ", limit: 25, offset: 0 }), allowed.deps);
  assert(response.status === 200 && allowed.calls[0].payload.search === "fixture");
  assert((await response.json()).players[0].email === "fixture@example.invalid");
});
Deno.test("actual streamed body limit also applies when Content-Length lies", async () => {
  const { deps, calls } = dependencies();
  assert((await handlePlayerAnalytics(request(null, { raw: '{"action":"profile_get","padding":"' + "x".repeat(17000) + '"}', length: "1" }), deps)).status === 413);
  assert((await handlePlayerAnalytics(request(null, { raw: "{broken" }), deps)).status === 400);
  assert((await handlePlayerAnalytics(request({ action: "profile_get" }, { length: "99999999" }), deps)).status === 413);
  assert(calls.length === 0);
});
Deno.test("rate limits and infrastructure failures do not expose internal errors", async () => {
  const limited = dependencies(verified, { ok: false, error: "rate_limited" });
  const response = await handlePlayerAnalytics(request({ action: "profile_get" }), limited.deps);
  assert(response.status === 429 && response.headers.get("Retry-After") === "300");
  const broken = dependencies();
  broken.deps.executeRpc = async () => { throw Error("private-email@example.invalid secret fixture"); };
  const failure = await handlePlayerAnalytics(request({ action: "profile_get" }), broken.deps);
  assert(failure.status === 503 && !(await failure.text()).includes("private-email"));
});
