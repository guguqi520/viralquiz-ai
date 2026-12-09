/** Pure, non-authorizing transport guards for the ordinary LIVE endpoint. */
export const MAX_WEBHOOK_BYTES=262144;
export const LIVE_ACCOUNT="acct_1Ujciy6Y3OnFo1tH";
export type BodyResult={ok:true;raw:string}|{ok:false;status:400|413};

/** Bound actual streamed bytes, including chunked requests without Content-Length.
 * Strict UTF-8 prevents malformed input being replaced before HMAC verification.
 * No parse/re-serialize/trim, BOM removal or line ending normalization.
 */
export async function readSignedBody(req:Request):Promise<BodyResult>{
 const header=req.headers.get("content-length");
 if(header!==null&&(!/^\d+$/.test(header)||!Number.isSafeInteger(Number(header))))
  return {ok:false,status:400};
 if(header!==null&&Number(header)>MAX_WEBHOOK_BYTES)return {ok:false,status:413};
 if(!req.body)return {ok:false,status:400};
 const reader=req.body.getReader();
 const chunks:Uint8Array[]=[];
 let total=0;
 try{
  while(true){
   const part=await reader.read();
   if(part.done)break;
   total+=part.value.byteLength;
   if(total>MAX_WEBHOOK_BYTES){
    // Do not wait for a hostile stream's cancellation promise.
    void reader.cancel().catch(()=>{});
    return {ok:false,status:413};
   }
   chunks.push(part.value);
  }
  if(total===0||(header!==null&&Number(header)!==total))
   return {ok:false,status:400};
  const bytes=new Uint8Array(total);
  let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  return {ok:true,raw:new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes)};
 }catch{return {ok:false,status:400};}
 finally{reader.releaseLock();}
}

/** Only direct-account events belong to this merchant. Connect and organization
 * delivery contexts are deliberately unsupported, even if their HMAC is valid.
 */
export function directLiveEvent(event:unknown):boolean{
 if(!event||typeof event!=="object"||Array.isArray(event))return false;
 const e=event as Record<string,unknown>;
 return e.livemode===true&&typeof e.id==="string"&&/^evt_[A-Za-z0-9]+$/.test(e.id)
  &&(e.account===undefined||e.account===null||e.account===LIVE_ACCOUNT)
  &&(e.context===undefined||e.context===null);
}
