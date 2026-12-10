import { createOidcVerifier, limitedJson, object, type WorkerIdentity } from "./oidc.ts";

export const PROJECT_URL = "https://trfnodkchvztuomvvtkm.supabase.co";
export const GATEWAY_PATH = "/rest/v1/rpc/vq_daily_generation_gateway_v1";
export const MAX_REQUEST_BYTES = 50_000;
export const GATEWAY_ACTIONS = new Set([
  "status", "resume_day", "inventory", "accept", "pending_free", "mark_free_published",
  "record_attempt", "reserve_call", "settle_call",
]);
type Shape = Record<string, unknown>;
export interface PublisherDependencies {
  verifyIdentity: (token: string) => Promise<WorkerIdentity | null>;
  executeRpc: (action: string, payload: Shape) => Promise<Shape>;
}

function response(status: number, data: Shape): Response {
  return Response.json(data, { status, headers: {
    "Cache-Control": "no-store", "Pragma": "no-cache",
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
  } });
}

/** Runtime credentials stay in Supabase; Actions receives no database key. */
export function createGatewayClient(options: {
  fetcher?: typeof fetch;
  readEnv?: (name: string) => string | undefined;
} = {}): PublisherDependencies["executeRpc"] {
  const fetcher = options.fetcher ?? fetch;
  const readEnv = options.readEnv ?? ((name: string) => Deno.env.get(name));
  return async (action: string, payload: Shape): Promise<Shape> => {
    if (!GATEWAY_ACTIONS.has(action)) throw Error("invalid_action");
    const configuredUrl = readEnv("SUPABASE_URL");
    if (configuredUrl && configuredUrl.replace(/\/$/, "") !== PROJECT_URL) {
      throw Error("server_configuration_invalid");
    }
    let key = readEnv("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const headers: Record<string, string> = {
      "Content-Type": "application/json", Accept: "application/json",
    };
    if (key.startsWith("eyJ")) {
      headers.Authorization = "Bearer " + key;
    } else {
      key = "";
      try {
        const keys: unknown = JSON.parse(readEnv("SUPABASE_SECRET_KEYS") ?? "{}");
        if (object(keys) && typeof keys.default === "string" && keys.default.startsWith("sb_secret_")) {
          key = keys.default;
        }
      } catch { /* Fail below without returning any configuration data. */ }
    }
    if (!key) throw Error("server_credentials_unavailable");
    headers.apikey = key;
    const result = await fetcher(PROJECT_URL + GATEWAY_PATH, {
      method: "POST", cache: "no-store", redirect: "error",
      signal: AbortSignal.timeout(20_000), headers,
      body: JSON.stringify({ p_action: action, p_payload: payload }),
    });
    if (!result.ok) throw Error("private_gateway_unavailable");
    const data = await limitedJson(result, 10_000_000);
    if (!object(data) || typeof data.ok !== "boolean") throw Error("private_gateway_invalid");
    return data;
  };
}

const defaults: PublisherDependencies = {
  verifyIdentity: createOidcVerifier(),
  executeRpc: createGatewayClient(),
};

export async function handleDailyPublisher(
  request: Request,
  dependencies: PublisherDependencies = defaults,
): Promise<Response> {
  // This machine endpoint has no browser session, cookie, CORS, or anon fallback.
  if (request.headers.has("origin") || request.headers.has("cookie")) {
    return response(403, { ok: false, error: "worker_identity_required" });
  }
  if (request.method !== "POST") return response(405, { ok: false, error: "method_not_allowed" });
  const authorization = request.headers.get("authorization") ?? "";
  const match = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(authorization);
  if (!match || match[1].length > 16_384) {
    return response(401, { ok: false, error: "worker_identity_required" });
  }
  try {
    if (!await dependencies.verifyIdentity(match[1])) {
      return response(401, { ok: false, error: "worker_identity_required" });
    }
  } catch { return response(503, { ok: false, error: "identity_provider_unavailable" }); }
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return response(415, { ok: false, error: "json_required" });
  }
  let body: unknown;
  try { body = await limitedJson(request, MAX_REQUEST_BYTES); }
  catch (error) {
    return response(error instanceof Error && error.message === "body_too_large" ? 413 : 400,
      { ok: false, error: "invalid_request" });
  }
  if (!object(body) || Object.keys(body).length !== 2 ||
    typeof body.action !== "string" || !GATEWAY_ACTIONS.has(body.action) ||
    !object(body.payload)) return response(400, { ok: false, error: "invalid_request" });
  try {
    const result = await dependencies.executeRpc(body.action, body.payload);
    if (!object(result) || typeof result.ok !== "boolean") throw Error("invalid_result");
    return response(200, result);
  } catch { return response(503, { ok: false, error: "private_gateway_unavailable" }); }
}
