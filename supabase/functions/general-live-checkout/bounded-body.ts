/** Stripe LIVE Checkout requests are never allowed to allocate unbounded bodies.
 * This parser does not authenticate, contact Stripe, or authorize charging.
 */
export type ReadResult=
 | {ok:true;value:Record<string,unknown>}
 | {ok:false;status:400|413;reason:"invalid_payload"|"request_too_large"};

export async function readBoundedCheckoutBody(req:Request):Promise<ReadResult>{
 const declared=req.headers.get("content-length");
 if(declared!==null){
  if(!/^\d{1,5}$/.test(declared)||!Number.isSafeInteger(Number(declared)))
   return {ok:false,status:400,reason:"invalid_payload"};
  if(Number(declared)>1024)
   return {ok:false,status:413,reason:"request_too_large"};
 }
 if(!req.body)return {ok:false,status:400,reason:"invalid_payload"};
 const reader=req.body.getReader();
 const parts:Uint8Array[]=[];
 let size=0;
 try{
  while(true){
   const chunk=await reader.read();
   if(chunk.done)break;
   size+=chunk.value.byteLength;
   if(size>1024){
    void reader.cancel().catch(()=>{});
    return {ok:false,status:413,reason:"request_too_large"};
   }
   parts.push(chunk.value);
  }
 }catch{
  return {ok:false,status:400,reason:"invalid_payload"};
 }finally{reader.releaseLock()}
 if(size===0||(declared!==null&&size!==Number(declared)))
  return {ok:false,status:400,reason:"invalid_payload"};
 const bytes=new Uint8Array(size);
 let position=0;
 for(const part of parts){bytes.set(part,position);position+=part.byteLength}
 try{
  const raw:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  if(!raw||typeof raw!=="object"||Array.isArray(raw))
   return {ok:false,status:400,reason:"invalid_payload"};
  return {ok:true,value:raw as Record<string,unknown>};
 }catch{return {ok:false,status:400,reason:"invalid_payload"}}
}
