import {object} from "./policy.ts";
export async function boundedJson(message:Request|Response,maximum=65536):Promise<any>{
 if(Number(message.headers.get("content-length")??0)>maximum||!message.body)throw Error("invalid_body_size");
 const reader=message.body.getReader(),chunks:Uint8Array[]=[];let total=0;let timer:ReturnType<typeof setTimeout>|undefined;
 const timeout=new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error("body_timeout")),5000);});
 try{for(;;){const {value,done}=await Promise.race([reader.read(),timeout]);if(done)break;total+=value.byteLength;if(total>maximum)throw Error("invalid_body_size");chunks.push(value);}}
 catch(error){try{await reader.cancel();}catch{}throw error;}
 finally{if(timer)clearTimeout(timer);reader.releaseLock();}
 const data=new Uint8Array(total);let offset=0;for(const c of chunks){data.set(c,offset);offset+=c.length;}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(data));
}
const decodeUrl=(v:string)=>{if(!/^[A-Za-z0-9_-]+$/.test(v))throw Error("invalid_jwt_encoding");return Uint8Array.from(atob(v.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-v.length%4)%4)),x=>x.charCodeAt(0));};
const jsonPart=(v:string)=>JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(decodeUrl(v)));
const GOOGLE_KEYS="https://www.googleapis.com/oauth2/v3/certs";
export type PushIdentity={audience:string;email:string;subject:string};
export function createGooglePushVerifier(identity:PushIdentity,fetchImpl:typeof fetch=fetch,clock=Date.now){
 let keys:any[]=[];let expires=0,lastFetch=0;let loading:Promise<void>|null=null;
 async function refresh(){if(loading)return loading;loading=(async()=>{const response=await fetchImpl(GOOGLE_KEYS,{headers:{Accept:"application/json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error("google_signing_keys_unavailable");const body=await boundedJson(response,65536);if(!object(body)||!Array.isArray(body.keys)||body.keys.length<1||body.keys.length>10)throw Error("invalid_google_signing_keys");keys=body.keys;const age=Number(response.headers.get("cache-control")?.match(/max-age=(\d+)/)?.[1]??300);lastFetch=clock();expires=clock()+Math.min(Math.max(age,60),3600)*1000;})();try{await loading;}finally{loading=null;}}
 return async(authorization:string):Promise<void>=>{
  if(!authorization.startsWith("Bearer ")||authorization.length>8192)throw Error("invalid_push_identity");const jwt=authorization.slice(7),parts=jwt.split(".");if(parts.length!==3)throw Error("invalid_push_identity");
  const header=jsonPart(parts[0]),claims=jsonPart(parts[1]),now=Math.floor(clock()/1000);
  if(!object(header)||header.alg!=="RS256"||typeof header.kid!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(header.kid)||header.crit!=null||header.jku!=null||header.x5u!=null||!object(claims)||!['accounts.google.com','https://accounts.google.com'].includes(claims.iss)||claims.aud!==identity.audience||claims.email!==identity.email||claims.email_verified!==true||claims.sub!==identity.subject||(claims.azp!=null&&claims.azp!==identity.subject)||!Number.isSafeInteger(claims.exp)||!Number.isSafeInteger(claims.iat)||claims.exp<=now||claims.iat>now+300||claims.iat<now-3900||claims.exp<=claims.iat||claims.exp-claims.iat>3900||(claims.nbf!=null&&(!Number.isSafeInteger(claims.nbf)||claims.nbf>now+300)))throw Error("invalid_push_identity");
  if(clock()>=expires)await refresh();let jwk=keys.find(k=>k.kid===header.kid);
  if(!jwk&&clock()-lastFetch>60000){await refresh();jwk=keys.find(k=>k.kid===header.kid);}
  if(!object(jwk)||jwk.kty!=="RSA"||jwk.use!=="sig"||(jwk.alg!=null&&jwk.alg!=="RS256")||typeof jwk.n!=="string"||decodeUrl(jwk.n).length<256||typeof jwk.e!=="string")throw Error("unknown_push_signing_key");
  const key=await crypto.subtle.importKey("jwk",jwk as JsonWebKey,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
  if(!await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,decodeUrl(parts[2]),new TextEncoder().encode(parts[0]+"."+parts[1])))throw Error("invalid_push_signature");
 };
}
export function constantEqual(actual:string,expected:string):boolean{if(actual.length!==expected.length||actual.length===0)return false;let diff=0;for(let i=0;i<actual.length;i++)diff|=actual.charCodeAt(i)^expected.charCodeAt(i);return diff===0;}
