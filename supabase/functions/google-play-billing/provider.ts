import {HASH,PACKAGE,PRODUCTS,TOKEN,planFor,object} from "./policy.ts";
import {boundedJson} from "./transport.ts";
const API="https://androidpublisher.googleapis.com/androidpublisher/v3/applications/"+PACKAGE;
const OAUTH="https://oauth2.googleapis.com/token";
const SCOPE="https://www.googleapis.com/auth/androidpublisher";
export type ServiceAccount={client_email:string;private_key:string;private_key_id?:string};
export function serviceAccountFrom(raw:string|undefined):ServiceAccount|null{
 try{const v=JSON.parse(raw??"{}");if(!object(v)||v.type!=="service_account"||typeof v.client_email!=="string"||!/^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/.test(v.client_email)||typeof v.private_key!=="string"||!v.private_key.startsWith("-----BEGIN PRIVATE KEY-----")||v.private_key.length>10000||(v.token_uri!=null&&v.token_uri!==OAUTH))return null;return {client_email:v.client_email,private_key:v.private_key,...(typeof v.private_key_id==="string"?{private_key_id:v.private_key_id}:{})};}catch{return null;}
}
const base64url=(v:Uint8Array)=>btoa(String.fromCharCode(...v)).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
const encode=(v:unknown)=>base64url(new TextEncoder().encode(JSON.stringify(v)));
async function json(response:Response,max=262144):Promise<any>{
 if(!response.ok)throw Error("provider_unavailable");return boundedJson(response,max);
}
export function createGoogleProvider(credentials:ServiceAccount,fetchImpl:typeof fetch=fetch,clock=Date.now){
 let cached:{token:string;until:number}|null=null;let pending:Promise<string>|null=null;
 async function accessToken():Promise<string>{
  if(cached&&clock()<cached.until)return cached.token;if(pending)return pending;
  pending=(async()=>{
   const keyBytes=Uint8Array.from(atob(credentials.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,"")),x=>x.charCodeAt(0));
   const key=await crypto.subtle.importKey("pkcs8",keyBytes,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
   const now=Math.floor(clock()/1000),header={alg:"RS256",typ:"JWT",...(credentials.private_key_id?{kid:credentials.private_key_id}:{})};
   const unsigned=encode(header)+"."+encode({iss:credentials.client_email,scope:SCOPE,aud:OAUTH,iat:now,exp:now+3600});
   const signature=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,new TextEncoder().encode(unsigned));
   const response=await fetchImpl(OAUTH,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:unsigned+"."+base64url(new Uint8Array(signature))}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
   const value=await json(response,16384);
   if(!object(value)||typeof value.access_token!=="string"||!/^[A-Za-z0-9._~-]{10,8192}$/.test(value.access_token)||value.token_type!=="Bearer"||!Number.isInteger(value.expires_in)||value.expires_in<60||value.expires_in>3600)throw Error("provider_credentials_unavailable");
   cached={token:value.access_token,until:clock()+(value.expires_in-30)*1000};return value.access_token;
  })();try{return await pending;}finally{pending=null;}
 }
 async function request(path:string,method="GET",empty=false,body:Record<string,unknown>={}):Promise<Response>{
  return fetchImpl(API+path,{method,headers:{Authorization:"Bearer "+await accessToken(),Accept:"application/json",...(method==="POST"&&!empty?{"Content-Type":"application/json"}:{})},...(method==="POST"&&!empty?{body:JSON.stringify(body)}:{}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
 }
 return Object.freeze({
  async read(productId:string,token:string){const plan=planFor(productId);if(!plan||!TOKEN.test(token))throw Error("invalid_provider_request");return json(await request("/purchases/"+(plan==="three_day"||plan==="remove_ads"?"productsv2":"subscriptionsv2")+"/tokens/"+encodeURIComponent(token)));},
  async acknowledge(productId:string,token:string,restoredAccountBinding?:string){const plan=planFor(productId);const oneTime=plan==="three_day"||plan==="remove_ads";if(!plan||!TOKEN.test(token)||(restoredAccountBinding!=null&&(oneTime||!HASH.test(restoredAccountBinding))))throw Error("invalid_provider_request");const body=restoredAccountBinding?{externalAccountIds:{obfuscatedAccountId:restoredAccountBinding}}:{};const r=await request("/purchases/"+(oneTime?"products":"subscriptions")+"/"+encodeURIComponent(productId)+"/tokens/"+encodeURIComponent(token)+":acknowledge","POST",false,body);if(!r.ok)throw Error("provider_acknowledgement_unavailable");},
  async consume(productId:string,token:string){if(productId!==PRODUCTS.three_day||!TOKEN.test(token))throw Error("invalid_provider_request");const r=await request("/purchases/products/"+encodeURIComponent(productId)+"/tokens/"+encodeURIComponent(token)+":consume","POST",true);if(!r.ok)throw Error("provider_consumption_unavailable");},
  async scanVoidedPage(start:number,end:number,pageToken?:string){
   const now=clock();if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||(!pageToken&&start<now-30*86400000)||start>=end||end>now||(pageToken!=null&&(typeof pageToken!=="string"||!/^[\x21-\x7e]{1,8192}$/.test(pageToken))))throw Error("invalid_voided_window");
   const q=new URLSearchParams({type:"1",includeQuantityBasedPartialRefund:"true","pageSelection.maxResults":"100"});
   if(pageToken)q.set("pageSelection.token",pageToken);else {q.set("startTime",String(start));q.set("endTime",String(end));}
   return json(await request("/purchases/voidedpurchases?"+q),1048576);
  },
 });
}
