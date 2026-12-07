// Read-only preflight for a dedicated, privileged Sydney Supabase connection.
// Authenticated caller only; no Stripe Customer, checkout or membership mutation.
// Does not return database identifiers, credentials or account information.
import postgres from "npm:postgres@^3.4.5";

const POOLER_HOST = "aws-0-ap-southeast-2.pooler.supabase.com";
const POOLER_USER = "postgres.trfnodkchvztuomvvtkm";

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
    // No customer IDs, subscription records or private question content read.
    const rows = await db`
      SELECT
        current_user = 'postgres' AS expected_role,
        (SELECT r.enabled IS FALSE FROM premium_private.release_control r
          WHERE r.singleton=true) AS release_disabled,
        to_regprocedure('premium_private.bind_verified_stripe_customer(uuid,text,boolean)')
          IS NOT NULL AS binder_installed,
        to_regprocedure('premium_private.record_verified_subscription_snapshot(text,text,timestamptz,boolean,text,text,text,text,timestamptz,boolean)')
          IS NOT NULL AS snapshot_installed
    `;
    return rows.length === 1 &&
      rows[0].expected_role === true &&
      rows[0].release_disabled === true &&
      rows[0].binder_installed === true &&
      rows[0].snapshot_installed === true;
  } catch {
    return false;
  } finally {
    await db.end({timeout: 2});
  }
}
