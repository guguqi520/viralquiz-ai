import { serviceAccountFrom } from "../google-play-billing/provider.ts";
import { createOidcVerifier, OidcUnavailableError, WorkerIdentity } from "./oidc.ts";
import { createReportProvider, ReadResult, ReportProvider } from "./provider.ts";
import { boundedJson, DIMENSIONS, isReportMonthPlan, reportMonths, MAX_REPORT_BYTES, MAX_BATCH_BYTES, MAX_BATCH_ROWS, PROJECT, PUBLISHABLE, safeError, Shape, shape } from "./model.ts";

const ORIGINS = new Set(["https://playviralquiz.com", "https://guguqi520.github.io"]);
const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export type VerifiedAccount = { id: string; role: string; is_anonymous: boolean; email_confirmed_at: string; app_metadata: Shape };
export type Dependencies = {
  verifyUser: (token: string) => Promise<VerifiedAccount | null>;
  verifyWorker: (token: string) => Promise<WorkerIdentity | null>;
  rpc: (userId: string | null, action: string, payload: Shape) => Promise<Shape>;
  provider: () => ReportProvider | null;
  now: () => number;
};
function headers(origin: string): HeadersInit {
  return { "Content-Type": "application/json", "Cache-Control": "private, no-store", "Pragma": "no-cache", "Vary": "Origin",
    ...(origin ? { "Access-Control-Allow-Origin": origin } : {}), "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info",
    "Access-Control-Allow-Methods": "POST,OPTIONS", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };
}
function reply(origin: string, status: number, body: Shape): Response {
  const h = new Headers(headers(origin)); if (status === 429 || status === 409) h.set("Retry-After", "60");
  return Response.json(body, { status, headers: h });
}
function statusFor(error: string): number {
  return ["login_required", "verified_email_required"].includes(error) ? 401 : ["admin_required", "invalid_origin"].includes(error) ? 403 :
    error === "rate_limited" ? 429 : error === "sync_in_progress" ? 409 : error === "invalid_request" ? 400 : 503;
}
type WorkerRaw = Record<string, {generation:string; bytes:Uint8Array}>;
export function validateRequest(raw: unknown): { action: "dashboard"; days: number } | { action: "sync" } | {action:"worker_prepare"} | {action:"worker_commit"; reports:WorkerRaw} | null {
  if (!shape(raw)) return null;
  if (raw.action === "worker_prepare" && Object.keys(raw).length === 1) return {action:"worker_prepare"};
  if (raw.action === "worker_commit" && Object.keys(raw).length === 2 && Array.isArray(raw.reports) && raw.reports.length <= 8) {
    const reports: WorkerRaw = {};
    try {
      for (const item of raw.reports) {
        if (!shape(item) || Object.keys(item).length !== 4 || typeof item.month !== "string" || !/^20\d{4}$/.test(item.month) || typeof item.dimension !== "string" || !DIMENSIONS.includes(item.dimension as typeof DIMENSIONS[number]) || typeof item.generation !== "string" || !/^[1-9]\d{0,29}$/.test(item.generation) || typeof item.data !== "string" || item.data.length > Math.ceil(MAX_REPORT_BYTES * 4 / 3) + 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(item.data)) return null;
        const id = item.month + ":" + item.dimension; if (reports[id]) return null;
        const decoded = atob(item.data); if (decoded.length > MAX_REPORT_BYTES) return null;
        reports[id] = {generation:item.generation, bytes:Uint8Array.from(decoded, c => c.charCodeAt(0))};
      }
      return {action:"worker_commit", reports};
    } catch { return null; }
  }
  if (raw.action === "sync" && Object.keys(raw).length === 1) return { action: "sync" };
  if (raw.action === "dashboard" && Object.keys(raw).every(k => ["action", "days"].includes(k)) &&
    (raw.days === undefined || [7, 30, 90].includes(raw.days as number))) return { action: "dashboard", days: Number(raw.days ?? 30) };
  return null;
}
async function sync(deps: Dependencies, userId: string | null, worker: WorkerIdentity | null, raw?:WorkerRaw): Promise<Shape> {
  const started = await deps.rpc(userId, "begin_sync", worker ? { worker } : {});
  if (started.ok !== true) return started;
  const runId = started.run_id;
  if (typeof runId !== "string" || !UUID.test(runId)) throw Error("service_unavailable");
  try {
    const provider = deps.provider(); if (!provider) throw Error("provider_not_configured");
    if (!isReportMonthPlan(started.months, deps.now())) throw Error("service_unavailable");
    const months = started.months;
    const known = Array.isArray(started.known) ? started.known.filter(shape) : [];
    // Read the known current reports first; keep the ascending DB manifest intact.
    const jobs = months.slice().reverse().flatMap(month => DIMENSIONS.map(dimension => ({ month, dimension })));
    const results: ReadResult[] = [];
    for (let i = 0; i < jobs.length; i += 4) {
      results.push(...await Promise.all(jobs.slice(i, i + 4).map(job => {
        const existing = known.find(v => v.report_month === job.month && v.dimension === job.dimension);
        const generation = typeof existing?.generation === "string" && /^[1-9]\d{0,29}$/.test(existing.generation) ? existing.generation : undefined;
        return provider.read(job.month, job.dimension, generation, raw ? (raw[job.month + ":" + job.dimension] ?? null) : undefined);
      })));
    }
    const objects = results.filter((r): r is Extract<ReadResult, { kind: "changed" }> => r.kind === "changed").map(r => r.object);
    if (objects.reduce((sum, object) => sum + object.rows.length, 0) > MAX_BATCH_ROWS) throw Error("report_too_large");
    const payload: Shape = { run_id: runId, months, objects,
      unchanged: results.filter(r => r.kind === "unchanged").map(r => r.object),
      missing: results.filter(r => r.kind === "missing").map(r => r.object) };
    if (new TextEncoder().encode(JSON.stringify(payload)).byteLength > MAX_BATCH_BYTES) throw Error("report_too_large");
    const committed = await deps.rpc(userId, "commit_sync", payload);
    if (committed.ok !== true) throw Error(typeof committed.error === "string" ? committed.error : "service_unavailable");
    return committed;
  } catch (error) {
    const code = safeError(error);
    try { await deps.rpc(userId, "fail_sync", { run_id: runId, error: code }); } catch { /* Previous reports remain readable; the bounded lease eventually expires. */ }
    return { ok: false, error: code };
  }
}
export async function handlePlayReports(request: Request, deps: Dependencies): Promise<Response> {
  const origin = request.headers.get("origin") ?? "";
  if (origin && !ORIGINS.has(origin)) return reply("null", 403, { ok: false, error: "invalid_origin" });
  if (request.method === "OPTIONS") return origin ? new Response(null, { status: 204, headers: headers(origin) }) : reply("", 403, { ok: false, error: "invalid_origin" });
  if (request.method !== "POST") return reply(origin, 405, { ok: false, error: "method_not_allowed" });
  const url = new URL(request.url);
  if (url.search || !["/google-play-reports", "/functions/v1/google-play-reports"].includes(url.pathname) ||
    !request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return reply(origin, 400, { ok: false, error: "invalid_request" });
  const authorization = request.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (token.length < 20 || token.length > 16_384 || token.split(".").length !== 3 || !/^[A-Za-z0-9_.-]+$/.test(token)) return reply(origin, 401, { ok: false, error: "login_required" });
  try {
    let userId: string | null = null, worker: WorkerIdentity | null = null;
    if (origin) {
      const user = await deps.verifyUser(token);
      if (!user || !UUID.test(user.id) || user.role !== "authenticated" || user.is_anonymous !== false || !user.email_confirmed_at) return reply(origin, 401, { ok: false, error: "verified_email_required" });
      if (user.app_metadata.analytics_admin !== true) return reply(origin, 403, { ok: false, error: "admin_required" });
      userId = user.id;
    } else {
      worker = await deps.verifyWorker(token);
      if (!worker) return reply("", 401, { ok: false, error: "login_required" });
    }
    let input: ReturnType<typeof validateRequest>;
    try { input = validateRequest(await boundedJson(request, origin ? 1024 : MAX_BATCH_BYTES)); } catch { return reply(origin, 400, { ok: false, error: "invalid_request" }); }
    if (!input) return reply(origin, 400, { ok: false, error: "invalid_request" });
    if (!origin && !["sync", "worker_prepare", "worker_commit"].includes(input.action)) return reply("", 403, { ok: false, error: "admin_required" });
    if (origin && (input.action === "worker_prepare" || input.action === "worker_commit")) return reply(origin, 403, {ok:false,error:"admin_required"});
    if (input.action === "worker_prepare") {
      const provider = deps.provider(); if (!provider?.workerManifest) throw Error("provider_not_configured");
      return reply("", 200, {ok:true, reports:await provider.workerManifest()});
    }
    if (input.action === "worker_commit" && Object.keys(input.reports).some(k => !reportMonths(deps.now()).some(m => DIMENSIONS.some(d => k === m + ":" + d)))) return reply("", 400, {ok:false,error:"invalid_request"});
    const result = input.action === "dashboard" ? await deps.rpc(userId, "dashboard", { days: input.days }) : await sync(deps, userId, worker, input.action === "worker_commit" ? input.reports : undefined);
    if (result.ok !== true) {
      const error = safeError(new Error(String(result.error)));
      return reply(origin, statusFor(error), { ok: false, error });
    }
    return reply(origin, 200, result);
  } catch (error) {
    const code = error instanceof OidcUnavailableError ? "identity_provider_unavailable" : safeError(error);
    return reply(origin, statusFor(code), { ok: false, error: code });
  }
}
export function createRuntime(env: (key: string) => string | undefined, fetcher: typeof fetch = fetch, now = Date.now): Dependencies {
  const verifier = createOidcVerifier({ fetcher, now });
  const credential = serviceAccountFrom(env("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON"));
  const provider = credential ? createReportProvider(credential, fetcher, now) : null;
  function secret(): string {
    try {
      const value: unknown = JSON.parse(env("SUPABASE_SECRET_KEYS") ?? "{}");
      if (shape(value) && typeof value.default === "string" && value.default.startsWith("sb_secret_")) return value.default;
    } catch { /* Legacy service credentials remain server-side. */ }
    const legacy = env("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    if (legacy.startsWith("eyJ")) return legacy;
    throw Error("service_unavailable");
  }
  return {
    now, provider: () => provider, verifyWorker: verifier,
    async verifyUser(token) {
      const response = await fetcher(PROJECT + "/auth/v1/user", { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
        headers: { apikey: PUBLISHABLE, Authorization: "Bearer " + token, Accept: "application/json" } });
      if ([401, 403].includes(response.status)) return null;
      if (!response.ok) throw Error("service_unavailable");
      const user = await boundedJson(response, 65_536);
      if (!shape(user) || typeof user.id !== "string" || !UUID.test(user.id) || user.role !== "authenticated" || user.is_anonymous !== false ||
        typeof user.email_confirmed_at !== "string" || !user.email_confirmed_at) return null;
      return { id: user.id, role: user.role, is_anonymous: false, email_confirmed_at: user.email_confirmed_at, app_metadata: shape(user.app_metadata) ? user.app_metadata : {} };
    },
    async rpc(userId, action, payload) {
      const key = secret(), h: Record<string, string> = { apikey: key, "Content-Type": "application/json", Accept: "application/json" };
      if (key.startsWith("eyJ")) h.Authorization = "Bearer " + key;
      const response = await fetcher(PROJECT + "/rest/v1/rpc/vq_admin_google_play_reports_v1", { method: "POST", redirect: "error", cache: "no-store",
        signal: AbortSignal.timeout(20_000), headers: h, body: JSON.stringify({ p_user_id: userId, p_action: action, p_payload: payload }) });
      if (!response.ok) throw Error("service_unavailable");
      const result = await boundedJson(response, 8 * 1024 * 1024);
      if (!shape(result) || typeof result.ok !== "boolean") throw Error("service_unavailable");
      return result;
    },
  };
}
if (import.meta.main) {
  const runtime = createRuntime(name => Deno.env.get(name));
  Deno.serve(request => handlePlayReports(request, runtime));
}

