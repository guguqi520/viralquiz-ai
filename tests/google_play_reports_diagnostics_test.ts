import { strict as assert } from "node:assert";
import { EXPECTED_SERVICE_ACCOUNT, failureDiagnostic, logProviderFailure, ProviderDiagnostic } from "../supabase/functions/google-play-reports/diagnostics.ts";
import { createReportProvider } from "../supabase/functions/google-play-reports/provider.ts";
import { BUCKET, objectName, PACKAGE } from "../supabase/functions/google-play-reports/model.ts";
import { crc32c, rawMediaFetch } from "../supabase/functions/google-play-reports/raw_media.ts";

const sensitive = "SYNTHETIC_PRIVATE_MESSAGE_AND_TOKEN_NEVER_LOG";
Deno.test("sanitized Google ErrorInfo identifies API and IAM reasons without provider text or identifiers", async () => {
  const body = { error: { code: 403, message: sensitive, status: "PERMISSION_DENIED", errors: [{ reason: "forbidden", message: sensitive }],
    details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "SERVICE_DISABLED", domain: sensitive,
      metadata: { service: "storage.googleapis.com", permission: "storage.objects.get", consumer: sensitive, account: sensitive, url: sensitive } }] } };
  const result = await failureDiagnostic(Response.json(body, { status: 403 }), "metadata", EXPECTED_SERVICE_ACCOUNT, { report_month: "202611", dimension: "total" });
  assert.deepEqual(result, { event: "google_play_reports_provider_failure", schema_version: 1, stage: "metadata", http_status: 403,
    credential_matches_expected: true, report_month: "202611", dimension: "total", google_status: "PERMISSION_DENIED",
    google_reasons: ["forbidden", "SERVICE_DISABLED"], google_service: "storage.googleapis.com", google_permission: "storage.objects.get", body_state: "parsed" });
  assert(!JSON.stringify(result).includes(sensitive)); assert(!JSON.stringify(result).includes(EXPECTED_SERVICE_ACCOUNT));
});
Deno.test("unreviewed reasons statuses services context and mismatched credential are never echoed", async () => {
  const result = await failureDiagnostic(Response.json({ error: { status: sensitive, errors: [{ reason: sensitive }],
    details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: sensitive, metadata: { service: sensitive, permission: sensitive } }] } }, { status: 403 }),
    "media", sensitive, { report_month: sensitive, dimension: sensitive as "country" });
  assert.equal(result.credential_matches_expected, false); assert.equal(result.report_month, null); assert.equal(result.dimension, null);
  assert.equal(result.google_status, "OTHER"); assert.deepEqual(result.google_reasons, ["OTHER"]);
  assert.equal(result.google_service, null); assert.equal(result.google_permission, null); assert(!JSON.stringify(result).includes(sensitive));
});
Deno.test("malformed and oversized Google bodies remain bounded and do not expose raw errors", async () => {
  for (const response of [new Response(sensitive, { status: 403 }), new Response("x".repeat(20_000), { status: 403 }),
    new Response(sensitive, { status: 403, headers: { "content-length": "20000" } })]) {
    const result = await failureDiagnostic(response, "metadata", EXPECTED_SERVICE_ACCOUNT, { report_month: "202612", dimension: "country" });
    assert.equal(result.body_state, "unavailable"); assert.deepEqual(result.google_reasons, ["OTHER"]);
    assert.equal(result.http_status, 403); assert.equal(result.report_month, "202612"); assert(!JSON.stringify(result).includes(sensitive));
  }
  await logProviderFailure(Response.json({ error: "invalid_grant", error_description: sensitive }, { status: 400 }),
    "oauth", EXPECTED_SERVICE_ACCOUNT, () => { throw Error(sensitive); });
});

const pair = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]) }, true, ["sign", "verify"]) as CryptoKeyPair;
const exported = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
const credential = { client_email: EXPECTED_SERVICE_ACCOUNT, private_key: "-----BEGIN PRIVATE KEY-----\n" + btoa(String.fromCharCode(...exported)) + "\n-----END PRIVATE KEY-----" };
const now = () => Date.parse("2026-12-19T10:00:00Z");
Deno.test("provider emits metadata versus media stage and preserves 403 client error", async () => {
  for (const stage of ["metadata", "media"] as const) {
    const events: ProviderDiagnostic[] = [];
    const provider = createReportProvider(credential, (async (url) => {
      if (url === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "synthetic-access-token", token_type: "Bearer", expires_in: 3600 });
      if (stage === "media" && !String(url).includes("/download/")) return Response.json({ bucket: BUCKET, name: objectName("202612", "country"), generation: "100", size: "20", updated: "2026-12-19T09:00:00Z", crc32c: "AAAAAA==" });
      return Response.json({ error: { status: "PERMISSION_DENIED", message: sensitive, details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "IAM_PERMISSION_DENIED" }] } }, { status: 403 });
    }) as typeof fetch, now, event => events.push(event));
    await assert.rejects(() => provider.read("202612", "country"), /^Error: reports_permission_denied$/);
    assert.equal(events.length, 1); assert.equal(events[0].stage, stage); assert.equal(events[0].report_month, "202612");
    assert.equal(events[0].dimension, "country"); assert.equal(events[0].credential_matches_expected, true);
    assert.deepEqual(events[0].google_reasons, ["IAM_PERMISSION_DENIED"]);
    assert(!JSON.stringify(events).includes(sensitive)); assert(!JSON.stringify(events).includes("synthetic-access-token"));
  }
});
Deno.test("OAuth errors have no report context and ordinary missing reports stay missing", async () => {
  const events: ProviderDiagnostic[] = [];
  const oauth = createReportProvider(credential, (async () => Response.json({ error: "invalid_grant", error_description: sensitive }, { status: 400 })) as typeof fetch,
    now, event => events.push(event));
  await assert.rejects(() => oauth.read("202612", "total"), /^Error: provider_credentials_unavailable$/);
  assert.equal(events.length, 1); assert.equal(events[0].stage, "oauth"); assert.equal(events[0].report_month, null);
  assert.equal(events[0].dimension, null); assert.deepEqual(events[0].google_reasons, ["invalid_grant"]);
  const missing = createReportProvider(credential, (async (url) => url === "https://oauth2.googleapis.com/token"
    ? Response.json({ access_token: "synthetic-access-token", token_type: "Bearer", expires_in: 3600 }) : new Response(null, { status: 404 })) as typeof fetch,
    now, event => events.push(event));
  assert.equal((await missing.read("202611", "total")).kind, "missing"); assert.equal(events.length, 1);
});

Deno.test("successful HTTP responses with invalid metadata expose only fixed validation labels", async () => {
  const valid = { bucket: BUCKET, name: objectName("202612", "country"), generation: "100", size: "20", updated: "2026-12-19T09:00:00Z", crc32c: "AAAAAA==" };
  const cases = [
    { response: () => new Response(sensitive), label: "metadata_json" },
    { response: () => Response.json([sensitive]), label: "metadata_object" },
    { response: () => Response.json({...valid, bucket: sensitive}), label: "metadata_bucket" },
    { response: () => Response.json({...valid, name: sensitive}), label: "metadata_name" },
    { response: () => Response.json({...valid, generation: sensitive}), label: "metadata_generation" },
    { response: () => Response.json({...valid, size: sensitive}), label: "metadata_size" },
    { response: () => Response.json({...valid, updated: sensitive}), label: "metadata_updated" },
  ];
  for (const { response, label } of cases) {
    const events: ProviderDiagnostic[] = [];
    const provider = createReportProvider(credential, (async (url) => url === "https://oauth2.googleapis.com/token"
      ? Response.json({ access_token: "synthetic-access-token", token_type: "Bearer", expires_in: 3600 }) : response()) as typeof fetch, now, event => events.push(event));
    await assert.rejects(() => provider.read("202612", "country"), /^Error: invalid_provider_response$/);
    assert.equal(events.length, 1); assert.equal(events[0].stage, "metadata");
    assert.equal(events[0].http_status, 200); assert.equal(events[0].validation_failure, label);
    assert(!JSON.stringify(events).includes(sensitive)); assert(!JSON.stringify(events).includes("synthetic-access-token"));
  }
});
Deno.test("media length mismatch stays rejected; bounded evidence never includes provider bytes or raw headers", async () => {
  const events: ProviderDiagnostic[] = [];
  const provider = createReportProvider(credential, (async (url) => {
    if (url === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "synthetic-access-token", token_type: "Bearer", expires_in: 3600 });
    if (!String(url).includes("/download/")) return Response.json({ bucket: BUCKET, name: objectName("202612", "country"), generation: "100", size: "20", updated: "2026-12-19T09:00:00Z", crc32c: "AAAAAA==" });
    return new Response(sensitive, {headers: {"content-length": String(sensitive.length), "x-goog-stored-content-length": "20", "content-encoding": sensitive, "content-type": sensitive}});
  }) as typeof fetch, now, event => events.push(event));
  await assert.rejects(() => provider.read("202612", "country"), /^Error: invalid_provider_response$/);
  assert.equal(events.length, 1); assert.equal(events[0].stage, "media"); assert.equal(events[0].validation_failure, "media_length");
  assert.deepEqual(events[0].media_evidence, {expected_bytes:20,received_bytes:sensitive.length,content_length:sensitive.length,stored_content_length:20,metadata_encoding:"absent",response_encoding:"other",stored_encoding:"absent",content_kind:"other",signature:"other",checksum_matches:false,transport:"json"});
  assert(!JSON.stringify(events).includes(sensitive));
});

Deno.test("CRC32C uses the standard Castagnoli test vector", () => {
  assert.equal(crc32c(new TextEncoder().encode("123456789")), "4waSgw==");
  assert.equal(crc32c(new Uint8Array()), "AAAAAA==");
});
Deno.test("raw transport rejects destinations outside the fixed Google Storage media endpoint before network", async () => {
  for (const url of ["https://storage.googleapis.com.attacker.test/download/storage/v1/b/" + BUCKET + "/o/report?alt=media&generation=100",
      "https://storage.googleapis.com/storage/v1/b/" + BUCKET + "/o/report?alt=media&generation=100",
      "https://storage.googleapis.com/download/storage/v1/b/" + BUCKET + "/o/report?alt=media&generation=100",
      "https://storage.googleapis.com/download/storage/v1/b/" + BUCKET + "/o/" + encodeURIComponent(objectName("202612","total")) + "?alt=media&generation=100&unexpected=1",
      "https://storage.googleapis.com/" + BUCKET + "/other?generation=100",
      "https://storage.googleapis.com/" + BUCKET + "/" + objectName("202612","total") + "?generation=100&acl",
      "https://storage.googleapis.com/" + BUCKET + "/" + objectName("202612","total") + "?generation=100&generation=101",
      "https://storage.googleapis.com/different-bucket/" + objectName("202612","total") + "?generation=100"]) {
    await assert.rejects(() => rawMediaFetch(url, { headers: { Authorization: "Bearer synthetic-access-token" } }), /^Error: invalid_request$/);
  }
});
Deno.test("gzip is parsed only after exact stored bytes and CRC32C verify; truncation, corruption and transparent decompression fail closed", async () => {
  const csv = new TextEncoder().encode("Date,Package Name,Daily User Installs\n2026-12-18," + PACKAGE + ",3\n");
  const gzip = new Uint8Array(await new Response(new Blob([csv]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
  const valid = { bucket: BUCKET, name: objectName("202612", "total"), generation: "100", size: String(gzip.length), updated: "2026-12-19T09:00:00Z", crc32c: crc32c(gzip), contentEncoding: "gzip" };
  const bad = new Uint8Array(gzip); bad[bad.length - 1] ^= 1;
  for (const { bytes, meta, reason } of [
    { bytes: gzip, meta: valid, reason: null },
    { bytes: gzip.slice(0, -1), meta: valid, reason: "media_length" },
    { bytes: bad, meta: valid, reason: "media_checksum" },
    { bytes: csv, meta: {...valid, size: String(csv.length), crc32c: crc32c(csv)}, reason: "media_encoding" },
    { bytes: gzip, meta: {...valid, crc32c: null}, reason: "metadata_checksum" },
  ]) {
    const events: ProviderDiagnostic[] = [];
    const provider = createReportProvider(credential, (async (url, init) => {
      if (url === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "synthetic-access-token", token_type: "Bearer", expires_in: 3600 });
      if (!String(url).includes("/download/")) return Response.json(meta);
      assert.equal(new Headers(init?.headers).get("Accept-Encoding"), "gzip");
      return new Response(bytes, {headers: {"x-goog-generation":"100","content-encoding":"gzip"}});
    }) as typeof fetch, now, event => events.push(event));
    if (reason) {
      await assert.rejects(() => provider.read("202612", "total"), /^Error: invalid_provider_response$/);
      assert.equal(events.length, 1); assert.equal(events[0].validation_failure, reason);
    } else {
      const result = await provider.read("202612", "total");
      assert.equal(result.kind, "changed");
      if (result.kind === "changed") assert.equal(result.object.rows[0].values.downloads, 3);
      assert.equal(events.length, 0);
    }
  }
});

Deno.test("only explicit decompressive CSV evidence triggers fixed XML generation fallback; no integrity bypass", async () => {
  const source="Date,Package name,Install events\n2026-12-18,"+PACKAGE+",3\n";
  const csv=new Uint8Array(source.length*2+2);csv[0]=255;csv[1]=254;
  const view=new DataView(csv.buffer);for(let i=0;i<source.length;i++)view.setUint16(i*2+2,source.charCodeAt(i),true);
  const stored=new Uint8Array(await new Response(new Blob([csv]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
  assert.ok(csv.length>stored.length);
  const meta={bucket:BUCKET,name:objectName("202612","total"),generation:"100",size:String(stored.length),updated:"2026-12-19T09:00:00Z",crc32c:crc32c(stored),contentEncoding:"gzip"};
  const mediaHeaders={"content-type":"text/csv","x-goog-stored-content-encoding":"gzip","x-goog-stored-content-length":meta.size,"x-goog-generation":"100"};
  const xml="https://storage.googleapis.com/"+BUCKET+"/"+meta.name+"?generation=100";
  const corrupt=stored.slice();corrupt[corrupt.length-1]^=1;
  for(const [caseName,alternate,reason] of [
    ["correct",()=>new Response(stored,{headers:{"x-goog-generation":"100","content-encoding":"gzip"}}),null],
    ["transcoded again",()=>new Response(csv,{headers:mediaHeaders}),"invalid_provider_response"],
    ["checksum mismatch",()=>new Response(corrupt,{headers:{"x-goog-generation":"100","content-encoding":"gzip"}}),"invalid_provider_response"],
    ["generation changed",()=>new Response(stored,{headers:{"x-goog-generation":"101","content-encoding":"gzip"}}),"report_changed"],
    ["permission denied",()=>new Response(null,{status:403}),"reports_permission_denied"],
  ] as const){
    const requests:string[]=[],events:ProviderDiagnostic[]=[];
    const provider=createReportProvider(credential,(async url=>{
      if(url==="https://oauth2.googleapis.com/token")return Response.json({access_token:"synthetic-access-token",token_type:"Bearer",expires_in:3600});
      return Response.json(meta);
    }) as typeof fetch,now,event=>events.push(event),(async(url,init)=>{
      requests.push(String(url));const headers=new Headers(init?.headers);
      assert.equal(headers.get("Accept-Encoding"),"gzip");assert.equal(headers.get("Cache-Control"),"no-transform");
      if(String(url).includes("/download/"))return new Response(csv,{headers:mediaHeaders});
      assert.equal(String(url),xml);return alternate();
    }) as typeof fetch);
    if(reason)await assert.rejects(()=>provider.read("202612","total"),new RegExp("^Error: "+reason+"$"));
    else {const result=await provider.read("202612","total");assert.equal(result.kind,"changed");if(result.kind==="changed")assert.equal(result.object.rows[0].values.install_events,3);}
    assert.equal(requests.length,2,caseName);assert.equal(requests[1],xml);assert.equal(events[0].media_evidence?.transport,"json");
    if(reason==="invalid_provider_response")assert.equal(events[1].media_evidence?.transport,"xml");
  }
});
