import { DEFAULT_DAILY_BUDGET_USD, DEFAULT_MODEL, handleAdminAi, shape, UUID } from "./handler.ts";
import type { AiConfig, Shape, VerifiedAdmin } from "./handler.ts";

const PROJECT = "https://trfnodkchvztuomvvtkm.supabase.co";
const PUBLISHABLE = "sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
type RuntimeDependencies = { fetchImpl: typeof fetch; getEnv: (key: string) => string | undefined };

function serverSecret(getEnv: RuntimeDependencies["getEnv"]): string {
  try {
    const value: unknown = JSON.parse(getEnv("SUPABASE_SECRET_KEYS") ?? "{}");
    if (shape(value) && typeof value.default === "string" && value.default.startsWith("sb_secret_")) return value.default;
  } catch { /* Edge-provided legacy fallback. Values are never logged or returned. */ }
  const legacy = getEnv("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (legacy.startsWith("eyJ")) return legacy;
  throw Error("server_credentials_unavailable");
}
function configFromEnvironment(getEnv: RuntimeDependencies["getEnv"]): AiConfig {
  const model = getEnv("ADMIN_AI_MODEL") || DEFAULT_MODEL;
  // Rates checked against official standard pricing on 2026-12-13. $0.25/M
  // conservatively includes the highest listed Luna cache-write input rate.
  // Changing models requires explicit server-side rate configuration.
  return {
    apiKey: (getEnv("OPENAI_API_KEY") ?? "").trim(), model,
    dailyBudgetUsd: Number(getEnv("ADMIN_AI_DAILY_BUDGET_USD") ?? DEFAULT_DAILY_BUDGET_USD),
    inputUpperUsdPerMillion: Number(getEnv("ADMIN_AI_INPUT_UPPER_USD_PER_MILLION") ?? (model === DEFAULT_MODEL ? "0.25" : "NaN")),
    outputUsdPerMillion: Number(getEnv("ADMIN_AI_OUTPUT_USD_PER_MILLION") ?? (model === DEFAULT_MODEL ? "0.50" : "NaN")),
  };
}
export function createAdminAiRuntime(deps: RuntimeDependencies) {
  async function verifyUser(token: string): Promise<VerifiedAdmin | null> {
    const response = await deps.fetchImpl(PROJECT + "/auth/v1/user", { method: "GET", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
      headers: { apikey: PUBLISHABLE, Authorization: "Bearer " + token, Accept: "application/json" } });
    if ([401, 403].includes(response.status)) return null;
    if (!response.ok) throw Error("auth_unavailable");
    const user: unknown = await response.json();
    if (!shape(user) || typeof user.id !== "string" || !UUID.test(user.id) || user.role !== "authenticated" || user.is_anonymous !== false ||
      typeof user.email_confirmed_at !== "string" || !user.email_confirmed_at) return null;
    return { id: user.id, role: "authenticated", is_anonymous: false, email_confirmed_at: user.email_confirmed_at,
      app_metadata: shape(user.app_metadata) ? user.app_metadata : {} };
  }
  async function executeRpc(userId: string, action: string, payload: Shape): Promise<Shape> {
    const key = serverSecret(deps.getEnv);
    const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json", Accept: "application/json" };
    if (key.startsWith("eyJ")) headers.Authorization = "Bearer " + key;
    const response = await deps.fetchImpl(PROJECT + "/rest/v1/rpc/vq_admin_analytics_gateway_v1", {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000), headers,
      body: JSON.stringify({ p_user_id: userId, p_action: action, p_payload: payload }) });
    if (!response.ok) throw Error("private_gateway_unavailable");
    const data: unknown = await response.json();
    if (!shape(data) || typeof data.ok !== "boolean") throw Error("private_gateway_invalid");
    return data;
  }
  return (req: Request) => handleAdminAi(req, { verifyUser, executeRpc, fetchImpl: deps.fetchImpl, config: configFromEnvironment(deps.getEnv) });
}
if (import.meta.main) Deno.serve(createAdminAiRuntime({ fetchImpl: fetch, getEnv: (key) => Deno.env.get(key) }));
