/**
 * Strict, byte-bounded request parser for the private Premium training gateway.
 * Security rule: reject oversized/chunked bodies before JSON parsing or Auth.
 * Never fetches identity or billing, never publishes content.
 */
export type ParsedTrainingAction =
  | {ok:true; data:Record<string,unknown>}
  | {ok:false; status:number; reason:string};

export async function readTrainingActionBody(req:Request):Promise<ParsedTrainingAction>{
  const declared=req.headers.get("content-length");
  if(declared!==null){
    if(!/^\d{1,6}$/.test(declared)||!Number.isSafeInteger(Number(declared)))
      return {ok:false,status:400,reason:"invalid_request"};
    if(Number(declared)>800)
      return {ok:false,status:413,reason:"request_too_large"};
  }
  if(!req.body)return {ok:false,status:400,reason:"invalid_json"};
  const reader=req.body.getReader();
  const chunks:Uint8Array[]=[];
  let size=0;
  try{
    while(true){
      const next=await reader.read();
      if(next.done)break;
      size+=next.value.byteLength;
      if(size>800){
        void reader.cancel().catch(()=>{});
        return {ok:false,status:413,reason:"request_too_large"};
      }
      chunks.push(next.value);
    }
  }catch{
    return {ok:false,status:400,reason:"invalid_request"};
  }finally{
    reader.releaseLock();
  }
  if(size===0||(declared!==null&&size!==Number(declared)))
    return {ok:false,status:400,reason:"invalid_request"};
  const bytes=new Uint8Array(size);
  let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  try{
    const raw:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
    if(!raw||typeof raw!=="object"||Array.isArray(raw))
      return {ok:false,status:400,reason:"invalid_request"};
    return {ok:true,data:raw as Record<string,unknown>};
  }catch{
    return {ok:false,status:400,reason:"invalid_json"};
  }
}
