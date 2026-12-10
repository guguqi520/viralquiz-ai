/** Stripe TEST raw HTTP transport. Does not grant entitlements or create payments.
 * Binds actual bytes before cryptographic Stripe-Signature verification,
 * including chunked requests that have no Content-Length.
 */
export const MAX_TEST_WEBHOOK_BYTES=262144;
export type TestBodyResult={ok:true;raw:string}|{ok:false;status:400|413};
export async function readSignedTestBody(req:Request):Promise<TestBodyResult>{
 const declared=req.headers.get("content-length");
 if(declared!==null&&(!/^\d+$/.test(declared)||!Number.isSafeInteger(Number(declared))))
  return {ok:false,status:400};
 if(declared!==null&&Number(declared)>MAX_TEST_WEBHOOK_BYTES)
  return {ok:false,status:413};
 if(!req.body)return {ok:false,status:400};
 const reader=req.body.getReader();
 const chunks:Uint8Array[]=[];
 let total=0;
 try{
  while(true){
   const part=await reader.read();
   if(part.done)break;
   total+=part.value.byteLength;
   if(total>MAX_TEST_WEBHOOK_BYTES){
    void reader.cancel().catch(()=>{});
    return {ok:false,status:413};
   }
   chunks.push(part.value);
  }
  if(total===0||(declared!==null&&Number(declared)!==total))
   return {ok:false,status:400};
  const bytes=new Uint8Array(total);
  let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  // ignoreBOM:true preserves a BOM as raw input, never silently normalizing
  // or altering signed data before Stripe's HMAC validation.
  return {ok:true,raw:new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes)};
 }catch{return {ok:false,status:400}}
 finally{reader.releaseLock();}
}
