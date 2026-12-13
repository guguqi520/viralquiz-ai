import { handleFeedbackRequest, shape, UUID } from "./handler.ts";
import type { FeedbackAction, VerifiedAccount } from "./handler.ts";

const PROJECT = "https://trfnodkchvztuomvvtkm.supabase.co";
const PUBLISHABLE = "sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
type Shape = Record<string, unknown>;
function serverSecret(): string {
  try {
    const value: unknown = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (shape(value) && typeof value.default === "string" && value.default.startsWith("sb_secret_")) return value.default;
  } catch { /* Fall back to the Edge-provided legacy key; never log credentials. */ }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (legacy.startsWith("eyJ")) return legacy;
  throw Error("server_credentials_unavailable");
}
export async function verifyUser(token: string): Promise<VerifiedAccount | null> {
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
export async function executeRpc(userId: string | null, action: FeedbackAction, payload: Shape): Promise<Shape> {
  const key = serverSecret();
  const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json", Accept: "application/json" };
  // A modern sb_secret key belongs in apikey. A legacy service JWT also needs
  // its Bearer role; never forward a player's token to the privileged RPC.
  if (key.startsWith("eyJ")) headers.Authorization = "Bearer " + key;
  const response = await fetch(PROJECT + "/rest/v1/rpc/vq_player_feedback_gateway_v1", {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000), headers,
    body: JSON.stringify({ p_user_id: userId, p_action: action, p_payload: payload }) });
  if (!response.ok) throw Error("private_gateway_unavailable");
  const data: unknown = await response.json();
  if (!shape(data) || typeof data.ok !== "boolean") throw Error("private_gateway_invalid");
  return data;
}
export const handleRequest = (req: Request) => handleFeedbackRequest(req, { verifyUser, executeRpc });
if (import.meta.main) Deno.serve(handleRequest);
