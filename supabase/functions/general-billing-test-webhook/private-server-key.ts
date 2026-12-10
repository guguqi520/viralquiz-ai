/** Select only the server-provisioned Supabase service credential.
 * sb_secret keys may not expose a legacy JWT role claim; private RPC EXECUTE
 * grants and SECURITY DEFINER owner checks are the authority.
 * Never pass this key to an HTTP response or browser.
 */
export function privateServerKey():string{
 let candidate="";
 try{
  const secret=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"null");
  if(secret&&typeof secret.default==="string"&&secret.default.startsWith("sb_secret_"))
    candidate=secret.default;
 }catch{}
 if(candidate.length>=24)return candidate;
 const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
 if(legacy.startsWith("eyJ")&&legacy.length>=24)return legacy;
 throw Error("Restricted Supabase server credential unavailable");
}
