import type {ReceiptDecision} from "./paid-pass-ingestion.ts";

/**
 * Stripe may be acknowledged ONLY after the independent TEST receipt is
 * committed to the private database. Other events and failures are retryable.
 * This never grants ordinary or adult Premium access.
 */
export function paidPassHttpResponse(
  result:ReceiptDecision,headers:Record<string,string>,
):Response {
  const committed=(result.status==="recorded"||
    result.status==="already_recorded") &&
    result.acknowledge===true && result.grantAccess===false &&
    result.adultAccess===false;
  return new Response(
    committed?"Verified Stripe TEST receipt committed":
      "TEST payment verification pending; retry required",{
    status:committed?200:503,
    headers:committed?headers:{...headers,"Retry-After":"3600"},
  });
}
