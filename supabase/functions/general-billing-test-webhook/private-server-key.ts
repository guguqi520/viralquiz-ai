/** Pure selection of one server-only credential. Invalid shapes fail closed.
 * The new Supabase secret key is preferred; JWT service-role is a fallback.
 */
export function selectPrivateServerKey(secretKeysRaw:string,legacy:string):string{
 try {
  const secrets=JSON.parse(secretKeysRaw);
  const selected=secrets&&typeof secrets==="object"?secrets.default:null;
  if(typeof selected==="string"&&selected.startsWith("sb_secret_")&&selected.length>=24)
    return selected;
 }catch{}
 if(typeof legacy==="string"&&legacy.startsWith("eyJ")&&legacy.length>=24)return legacy;
 throw Error("Restricted Supabase server credential unavailable");
}
export function privateServerKey():string{
 return selectPrivateServerKey(
  Deno.env.get("SUPABASE_SECRET_KEYS")??"null",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??""
 );
}
