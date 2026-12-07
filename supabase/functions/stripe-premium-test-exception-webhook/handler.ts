// Stage49 — independent TEST-only Stripe exception receiver policy.
// This module has no Stripe SDK or database dependencies so that failure
// semantics can be tested without network access. The deployed
// stripe-premium-webhook does NOT import this file.
export type ExceptionEvent = {
  id: string; type: string; livemode: boolean; created: number;
  data: { object: { id?: unknown; object?: unknown } };
};
export type ReceiverDeps = {
  enabled: boolean;
  // Explicit, temporary Sandbox SIGNATURE-ONLY mode; never calls the DB.
  // Mutually exclusive with normal ingestion, enforced at the entrypoint.
  signatureProbeOnly?: boolean;
  signingSecretConfigured: boolean;
  testKeyConfigured: boolean;
  verifySignature: (raw: string, header: string) => Promise<ExceptionEvent>;
  recordVerifiedEvent: (event: ExceptionEvent) =>
    Promise<"recorded_pending_review" | "duplicate_pending_review">;
};
export function isTestInvoiceException(type: string): boolean {
  return ["invoice.payment_failed", "invoice.finalization_failed",
    "invoice.marked_uncollectible", "invoice.voided"].includes(type);
}
export async function handleTestExceptionRequest(
  request: Request, deps: ReceiverDeps,
): Promise<Response> {
  const headers = { "Cache-Control": "no-store", "Content-Type": "text/plain" };
  if (request.method !== "POST")
    return new Response("Method not allowed", {
      status:405,headers:{...headers,Allow:"POST"} });
  // Disabled endpoints must not process or acknowledge any financial events.
  if (!deps.enabled || !deps.signingSecretConfigured || !deps.testKeyConfigured)
    return new Response("TEST exception receiver disabled",{status:503,headers});
  const signature=request.headers.get("stripe-signature");
  if (!signature)
    return new Response("Invalid signature",{status:400,headers});
  const declared=request.headers.get("content-length");
  if (declared !== null &&
      (!/^\d+$/.test(declared) || Number(declared)>262144))
    return new Response("Invalid request size",{status:413,headers});
  let raw: string;
  try {
    raw=await request.text();
    if (new TextEncoder().encode(raw).length>262144)
      return new Response("Payload too large",{status:413,headers});
  } catch {
    return new Response("Invalid request",{status:400,headers});
  }
  let event: ExceptionEvent;
  try {
    // Production entrypoint MUST use the Stripe SDK against these RAW bytes.
    event=await deps.verifySignature(raw,signature);
  } catch {
    return new Response("Invalid signature",{status:400,headers});
  }
  if (event.livemode || !/^evt_[A-Za-z0-9]+$/.test(event.id) ||
      !isTestInvoiceException(event.type) ||
      !Number.isSafeInteger(event.created) || event.created<=0 ||
      event.data?.object?.object!=="invoice" ||
      typeof event.data.object.id!=="string" ||
      !/^in_[A-Za-z0-9]+$/.test(event.data.object.id)) {
    // Do not 200-acknowledge unsupported signed events; investigate
    // destination configuration if Stripe begins retrying these.
    return new Response("Unsupported TEST financial event",
      {status:503,headers});
  }
  // Temporary Stage54 signature-only probe: acknowledge correctly signed,
  // well-formed TEST invoice events WITHOUT Stripe API fetch or DB receipt.
  // This 200 means signature transport verified, NOT financially reconciled.
  // Must be enabled exclusively while ingestion is OFF and Sandbox destination
  // is under controlled testing. NEVER grant course access in this path.
  if (deps.signatureProbeOnly === true) {
    console.info("TEST invoice exception signed transport PROBE_ONLY; no DB write");
    return new Response("TEST signed invoice probe verified; no event recorded",
      {status:200,headers});
  }
  try {
    // Only a successful atomic restricted DB function may produce HTTP 200.
    const result=await deps.recordVerifiedEvent(event);
    if (result==="recorded_pending_review" ||
        result==="duplicate_pending_review") {
      return new Response("TEST exception queued for review; no access granted",
        {status:200,headers});
    }
  } catch {
    // No event/customer/PII/raw body is logged or echoed.
    console.info("TEST exception receiver NOT_RECORDED");
  }
  return new Response("TEST exception not recorded; retry",{status:503,headers});
}
