// Read-only preflight for a dedicated, privileged Sydney Supabase connection.
// Authenticated caller only; no Stripe Customer, checkout or membership mutation.
// Does not return database identifiers, credentials or account information.
import postgres from "npm:postgres@^3.4.5";

const POOLER_HOST = "aws-0-ap-southeast-2.pooler.supabase.com";
const POOLER_USER = "vq_stripe_test_worker.trfnodkchvztuomvvtkm";

export async function checkTestCustomerDatabase(): Promise<boolean> {
  const dsn = Deno.env.get("STRIPE_SHADOW_DB_URL") ?? "";
  let url: URL;
  try { url = new URL(dsn); } catch { return false; }
  if (!["postgres:", "postgresql:"].includes(url.protocol) ||
      url.hostname !== POOLER_HOST || url.port !== "5432" ||
      decodeURIComponent(url.username) !== POOLER_USER || !url.password)
    return false;

  const db = postgres(dsn, {
    ssl: "require", max: 1, connect_timeout: 6, idle_timeout: 2,
    prepare: false,
  });
  try {
    // No raw private table reads or identifiers exposed. The only
    // authorized query calls a restricted, definer-owned boolean function.
    const rows = await db`
      SELECT premium_private.test_worker_readiness() AS ready
    `;
    return rows.length === 1 && rows[0].ready === true;
  } catch {
    return false;
  } finally {
    await db.end({timeout: 2});
  }
}
