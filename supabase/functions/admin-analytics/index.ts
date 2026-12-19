/** Private aggregate analytics and owner workspace. No billing/release mutation. */
const PROJECT = "https://trfnodkchvztuomvvtkm.supabase.co";
const PUBLISHABLE = "sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const ORIGINS = new Set(["https://playviralquiz.com", "https://guguqi520.github.io"]);
const MAX_BODY = 524288;
export const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export type Shape = Record<string, unknown>;
export type VerifiedAccount = { id: string; role: string; is_anonymous: boolean; email_confirmed_at: string; app_metadata?: Shape };
export type Dependencies = {
 verifyUser: (token: string) => Promise<VerifiedAccount | null>;
 executeRpc: (userId: string | null, action: string, payload: Shape) => Promise<Shape>;
};
export function shape(value: unknown): value is Shape { return value !== null && typeof value === "object" && !Array.isArray(value); }
const keys = (v: Shape, allowed: string[]) => Object.keys(v).every(k => allowed.includes(k));
const text = (v: unknown, min: number, max: number): v is string => typeof v === "string" && v.trim().length >= min && v.length <= max && !/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(v);
const id = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export function validateRequest(raw: unknown): { action: string; payload: Shape } | null {
 if (!shape(raw) || typeof raw.action !== "string") return null;
 const { action, ...payload } = raw;
 if (action === "dashboard" || action === "gameplay_metrics") {
  if (!keys(payload, ["days", "platform", "environment"]) || (payload.days !== undefined && ![7,30,90].includes(payload.days as number)) ||
   (payload.platform !== undefined && !["all","web","android","ios"].includes(String(payload.platform))) ||
   (payload.environment !== undefined && !["all","live","test"].includes(String(payload.environment)))) return null;
  return { action, payload: { days: payload.days ?? 30, platform: payload.platform ?? "all", environment: payload.environment ?? "live" } };
 }
 if (action === "traffic") {
  if (!keys(payload,["event_id","session_id","page","platform","language","device","referrer"]) ||
   !id(payload.event_id) || !id(payload.session_id) || typeof payload.page !== "string" || !/^[a-z0-9][a-z0-9_-]{0,79}\.html$/.test(payload.page) ||
   payload.platform !== "web" || typeof payload.language !== "string" || !/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/.test(payload.language) ||
   !["desktop","mobile","tablet","unknown"].includes(String(payload.device)) || typeof payload.referrer !== "string" ||
   !/^[a-z0-9.-]{1,120}$/.test(payload.referrer)) return null;
  return { action, payload };
 }
 if (action === "social_reports") return keys(payload,[]) ? {action,payload} : null;
 if (action === "threads") return keys(payload,[]) ? {action,payload} : null;
 if (action === "thread_create") return keys(payload,["title"]) && text(payload.title,1,150) ? {action,payload:{title:payload.title.trim()}} : null;
 if (action === "thread_read") return keys(payload,["thread_id"]) && id(payload.thread_id) ? {action,payload} : null;
 if (action === "context_save") return keys(payload,["title","content"]) && text(payload.title,1,150) && text(payload.content,1,12000) ? {action,payload} : null;
 if (action === "strategy_save") return keys(payload,["title","description"]) && text(payload.title,1,150) && text(payload.description,1,8000) ? {action,payload} : null;
 if (action === "strategy_update") return keys(payload,["strategy_id","status"]) && id(payload.strategy_id) && ["planned","in_progress","done","archived"].includes(String(payload.status)) ? {action,payload} : null;
 if (action === "import_store") {
  if (!keys(payload,["source","report_key","dimension","timezone","rows"]) || !["google_play","apple"].includes(String(payload.source)) ||
   !text(payload.report_key,1,150) || !["total","country","language","app_version","product"].includes(String(payload.dimension)) ||
   !["America/Los_Angeles","UTC"].includes(String(payload.timezone)) ||
   !Array.isArray(payload.rows) || payload.rows.length < 1 || payload.rows.length > 1000) return null;
  const seen = new Set<string>();
  const metrics = ["downloads","redownloads","updates","uninstalls","store_visitors","purchases","gross_sales","refunds","net_proceeds"];
  for (const row of payload.rows) {
   if (!shape(row) || !keys(row,["date","key","metric","value","currency"]) || typeof row.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) ||
    !Number.isFinite(Date.parse(row.date)) || new Date(row.date).toISOString().slice(0,10) !== row.date || row.date < "2020-01-01" ||
    row.date > new Date(Date.now()+86400000).toISOString().slice(0,10) || !text(row.key,1,100) || !metrics.includes(String(row.metric)) ||
    !(row.value === null || (typeof row.value === "number" && Number.isFinite(row.value) && row.value >= -1e12 && row.value <= 1e12 && (row.value>=0 || row.metric==="net_proceeds")))) return null;
   const money = ["gross_sales","refunds","net_proceeds"].includes(String(row.metric));
   if (money ? typeof row.currency !== "string" || !/^[A-Z]{3}$/.test(row.currency) : (row.currency != null && row.currency !== "") || (row.value !== null && !Number.isInteger(row.value))) return null;
   if (payload.dimension === "total" && row.key !== "all") return null;
   if (["downloads","redownloads","updates","uninstalls","store_visitors"].includes(String(row.metric)) && payload.timezone !== (payload.source === "google_play" ? "America/Los_Angeles" : "UTC")) return null;
   const natural = [row.date,row.key,row.metric,row.currency||""].join("\0");
   if (seen.has(natural)) return null;
   seen.add(natural);
  }
  return {action,payload};
 }
 return null;
}
function headers(origin: string): HeadersInit { return {
 "Content-Type":"application/json", "Cache-Control":"private, no-store", "Pragma":"no-cache", "Vary":"Origin",
 "Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info",
 "Access-Control-Allow-Methods":"POST,OPTIONS","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"
}; }
function reply(origin: string,status: number,value: Shape): Response {
 const h = new Headers(headers(origin));if(status===429)h.set("Retry-After","60");
 return Response.json(value,{status,headers:h});
}
async function readBody(req: Request): Promise<unknown> {
 const length=req.headers.get("content-length");
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_BODY))throw Error("body_too_large");
 if(!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")||!req.body)throw Error("invalid_json");
 const reader=req.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY){await reader.cancel();throw Error("body_too_large");}chunks.push(value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
}
function secret(): string {
 try{const value:unknown=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}");if(shape(value)&&typeof value.default==="string"&&value.default.startsWith("sb_secret_"))return value.default;}catch{/* Legacy fallback stays server-side. */}
 const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";if(legacy.startsWith("eyJ"))return legacy;throw Error("credentials_unavailable");
}
async function verifyUser(token: string): Promise<VerifiedAccount|null> {
 const response=await fetch(PROJECT+"/auth/v1/user",{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000),headers:{apikey:PUBLISHABLE,Authorization:"Bearer "+token,Accept:"application/json"}});
 if([401,403].includes(response.status))return null;if(!response.ok)throw Error("auth_unavailable");
 const user:unknown=await response.json();
 if(!shape(user)||!id(user.id)||user.role!=="authenticated"||user.is_anonymous!==false||typeof user.email_confirmed_at!=="string"||!user.email_confirmed_at)return null;
 return {id:user.id,role:"authenticated",is_anonymous:false,email_confirmed_at:user.email_confirmed_at,app_metadata:shape(user.app_metadata)?user.app_metadata:{}};
}
async function executeRpc(userId: string|null,action: string,payload: Shape): Promise<Shape> {
 const key=secret(),h:Record<string,string>={apikey:key,"Content-Type":"application/json",Accept:"application/json"};if(key.startsWith("eyJ"))h.Authorization="Bearer "+key;
 const social=action==="social_reports",gameplay=action==="gameplay_metrics";
 const rpc=social?"vq_admin_social_reports_v1":gameplay?"vq_admin_gameplay_metrics_v1":"vq_admin_analytics_gateway_v1";
 const body=social?{p_user_id:userId}:gameplay?{p_user_id:userId,p_days:payload.days,p_platform:payload.platform,p_environment:payload.environment}:{p_user_id:userId,p_action:action,p_payload:payload};
 const response=await fetch(PROJECT+"/rest/v1/rpc/"+rpc,{method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000),headers:h,body:JSON.stringify(body)});
 if(!response.ok)throw Error("gateway_unavailable");const data:unknown=await response.json();if(!shape(data)||typeof data.ok!=="boolean")throw Error("gateway_invalid");return data;
}
export async function handleAdminAnalytics(req: Request,deps: Dependencies={verifyUser,executeRpc}):Promise<Response>{
 const origin=req.headers.get("origin")??"";
 if(!ORIGINS.has(origin))return reply("null",403,{ok:false,error:"invalid_origin"});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:headers(origin)});
 if(req.method!=="POST")return reply(origin,405,{ok:false,error:"method_not_allowed"});
 let parsed:ReturnType<typeof validateRequest>;
 try{parsed=validateRequest(await readBody(req));}catch(e){return reply(origin,e instanceof Error&&e.message==="body_too_large"?413:400,{ok:false,error:"invalid_request"});}
 if(!parsed)return reply(origin,400,{ok:false,error:"invalid_request"});
 const auth=req.headers.get("authorization")??"";const token=auth.startsWith("Bearer ")?auth.slice(7):"";
 if((parsed.action!=="traffic"||auth)&&(!token||token.length>8192||token.split(".").length!==3||!/^[A-Za-z0-9_.-]+$/.test(token)))return reply(origin,401,{ok:false,error:"login_required"});
 try{
  const user=token?await deps.verifyUser(token):null;
  if(token&&(!user||!id(user.id)||user.role!=="authenticated"||user.is_anonymous!==false||!user.email_confirmed_at))return reply(origin,401,{ok:false,error:"verified_email_required"});
  if(parsed.action!=="traffic"&&(!user||user.app_metadata?.analytics_admin!==true))return reply(origin,403,{ok:false,error:"admin_required"});
  const data=await deps.executeRpc(user?.id??null,parsed.action,parsed.payload);
  if(data.ok!==true){const error=String(data.error);const status=error==="admin_required"?403:error==="verified_email_required"?401:error==="not_found"?404:error==="rate_limited"?429:400;
   const allowed=["admin_required","verified_email_required","not_found","rate_limited","invalid_request","invalid_report_row","duplicate_report_rows","report_timezone_mismatch","stale_report_revision","report_cells_changed","storage_limit"];
   return reply(origin,allowed.includes(error)?status:503,{ok:false,error:allowed.includes(error)?error:"service_unavailable"});}
  return reply(origin,200,data);
 }catch{return reply(origin,503,{ok:false,error:"service_unavailable"});}
}
if(import.meta.main)Deno.serve(request=>handleAdminAnalytics(request));
