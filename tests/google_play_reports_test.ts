import { strict as assert } from "node:assert";
import { parseReport } from "../supabase/functions/google-play-reports/parser.ts";
import { BUCKET, DIMENSIONS, isReportMonthPlan, objectName, PACKAGE, reportMonths, Shape } from "../supabase/functions/google-play-reports/model.ts";
import { createReportProvider, STORAGE_SCOPE } from "../supabase/functions/google-play-reports/provider.ts";
import { crc32c } from "../supabase/functions/google-play-reports/raw_media.ts";
import { Dependencies, handlePlayReports, validateRequest, VerifiedAccount } from "../supabase/functions/google-play-reports/index.ts";

const NOW = Date.parse("2026-12-19T06:00:00Z");
const UID = "11111111-1111-4111-8111-111111111111", RUN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TOKEN = "fixturehead.fixturebody.fixturesignature";
const USER: VerifiedAccount = { id: UID, role: "authenticated", is_anonymous: false, email_confirmed_at: "2026-12-01T00:00:00Z", app_metadata: { analytics_admin: true } };
// The raw worker endpoint must never grant a browser or ordinary member access.
Deno.test("worker raw report inputs reject duplicates, invalid dimensions and oversized encodings", () => {
  const item = {month:"202612",dimension:"total",generation:"1",data:"H4s="};
  assert.equal(validateRequest({action:"worker_commit",reports:[item,item]}), null);
  assert.equal(validateRequest({action:"worker_commit",reports:[{...item,dimension:"other"}]}), null);
  assert.equal(validateRequest({action:"worker_commit",reports:[{...item,data:"!!!"}]}), null);
  assert.equal(validateRequest({action:"worker_commit",reports:[{...item,generation:"0"}]}), null);
  assert.equal(validateRequest({action:"worker_commit",reports:[item]})?.action, "worker_commit");
});
const HEAD = "Date,Package Name,Country,Daily User Installs,Daily Device Installs,Daily Device Uninstalls,Daily Device Upgrades,Current User Installs,Total User Installs,Current Device Installs,Installs on active devices";
const CSV = HEAD + `\r\n2026-12-17,${PACKAGE},AU,3,4,0,2,10,15,12,9\r\n2026-12-18,${PACKAGE},AU,0,0,1,0,9,15,11,<5\r\n`;
const utf8 = (text: string) => new TextEncoder().encode(text);
function utf16(text: string, bigEndian = false): Uint8Array {
  const result = new Uint8Array(text.length * 2 + 2); result[0] = bigEndian ? 0xfe : 0xff; result[1] = bigEndian ? 0xff : 0xfe;
  const view = new DataView(result.buffer); for (let i = 0; i < text.length; i++) view.setUint16(i * 2 + 2, text.charCodeAt(i), !bigEndian);
  return result;
}
Deno.test("official UTF-16 LE/BE and UTF-8 preserve daily flows, snapshots, zero and suppression", () => {
  for (const bytes of [utf8(CSV), utf16(CSV), utf16(CSV, true)]) {
    const rows = parseReport(bytes, "202612", "country", NOW);
    assert.equal(rows.length, 2); assert.equal(rows[0].values.downloads, 3); assert.equal(rows[1].values.downloads, 0);
    assert.equal(rows[0].values.current_user_installs, 10); assert.equal(rows[0].values.active_device_installs, 9);
    assert.equal(rows[1].values.active_device_installs, null); assert.equal(rows[0].values.updates, 2);
    assert(!("daily_active_users" in rows[0].values));
  }
});
Deno.test("parser verifies date month package rows and integers; installed base never becomes DAU", () => {
  for (const text of [CSV.replace(PACKAGE, "com.other.mobile"), CSV.replace("2026-12-17", "2026-11-17"),
    CSV.replace("2026-12-17", "2026-12-35"), CSV.replace(",AU,3,", ",AU,-3,"), CSV.replace(",AU,3,", ",AU,3.5,"),
    CSV + CSV.split("\r\n")[1], CSV.replace("Daily User Installs", "Daily Active Users"), CSV.replace("Country", "City"),
    CSV.replace("Daily Device Installs", "Daily User Installs"), CSV.replace(",AU,3,", ',"broken,3,')]) {
    assert.throws(() => parseReport(utf8(text), "202612", "country", NOW), /invalid_report/);
  }
  const overview = CSV.replaceAll(",Country", "").replaceAll(",AU,", ",");
  assert.equal(parseReport(utf8(overview), "202612", "total", NOW)[0].key, "all");
  assert.equal(parseReport(utf8(HEAD + "\n"), "202612", "country", NOW).length, 0);
});
Deno.test("CSV quotes escaped commas and language values are literal; control input is rejected", () => {
  const text = `Date,Package Name,Language,Daily User Installs\n2026-12-17,${PACKAGE},"English, test",1\n`;
  assert.equal(parseReport(utf8(text), "202612", "language", NOW)[0].key, "English, test");
  assert.throws(() => parseReport(utf8(text.replace("English, test", "en\u0000")), "202612", "language", NOW));
  assert.throws(() => parseReport(new Uint8Array([0xff, 0xfe, 0x00]), "202612", "language", NOW));
});
Deno.test("report names and month calculations are fixed to the package and Pacific calendar", () => {
  assert.deepEqual(reportMonths(Date.parse("2027-01-01T02:00:00Z")), ["202612"]);
  assert.deepEqual(reportMonths(Date.parse("2027-01-01T09:00:00Z")), ["202612", "202701"]);
  assert.deepEqual(reportMonths(Date.parse("2026-12-19T10:00:00Z")), ["202612"]);
  assert.deepEqual(reportMonths(Date.parse("2026-12-01T07:59:00Z")), []);
  assert.equal(isReportMonthPlan(["202612"], NOW), true);
  for (const invalid of [undefined, [], ["202611", "202612"], ["202612", "202612"], ["202701"], ["202612", "202701"]]) assert.equal(isReportMonthPlan(invalid, NOW), false);
  assert.equal(objectName("202612", "total"), `stats/installs/installs_${PACKAGE}_202612_overview.csv`);
  assert.throws(() => objectName("../../private", "total"));
  assert.throws(() => objectName("202613", "country"));
});
const pairPromise = crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]) }, true, ["sign", "verify"]) as Promise<CryptoKeyPair>;
async function credential() {
  const key = new Uint8Array(await crypto.subtle.exportKey("pkcs8", (await pairPromise).privateKey));
  return { client_email: "fixture@fixture-project.iam.gserviceaccount.com", private_key: "-----BEGIN PRIVATE KEY-----\n" + btoa(String.fromCharCode(...key)) + "\n-----END PRIVATE KEY-----" };
}
Deno.test("worker manifest signs only fixed report objects and current generation", async () => {
  const c = await credential();
  const provider = createReportProvider(c, (async (url) => {
    if (url === "https://oauth2.googleapis.com/token") return Response.json({access_token:"fixture-access-token",token_type:"Bearer",expires_in:3600});
    const u = new URL(String(url));
    const name = decodeURIComponent(u.pathname.split("/o/")[1]);
    return Response.json({bucket:BUCKET,name,generation:"100"});
  }) as typeof fetch, () => NOW);
  const manifest = await provider.workerManifest!(); assert.equal(manifest.length, 4);
  for (const entry of manifest) {
    const u = new URL(entry.url); assert.equal(u.host, "storage.googleapis.com");
    assert.equal(u.pathname, `/${BUCKET}/` + objectName(entry.month, entry.dimension));
    assert.equal(u.searchParams.get("generation"), "100");
    assert.equal(u.searchParams.get("X-Goog-Expires"), "120");
    const sig = u.searchParams.get("X-Goog-Signature")!; assert.match(sig, /^[a-f0-9]{512}$/);
    const query = u.search.slice(1).replace(/&X-Goog-Signature=[a-f0-9]+$/, "");
    const canonical = `GET\n${u.pathname}\n${query}\nhost:storage.googleapis.com\n\nhost\nUNSIGNED-PAYLOAD`;
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",utf8(canonical))), b => b.toString(16).padStart(2,"0")).join("");
    const scope = u.searchParams.get("X-Goog-Credential")!.split("/").slice(1).join("/");
    const text = `GOOG4-RSA-SHA256\n${u.searchParams.get("X-Goog-Date")}\n${scope}\n${digest}`;
    const signature = new Uint8Array(sig.match(/../g)!.map(s => parseInt(s,16)));
    assert.equal(await crypto.subtle.verify("RSASSA-PKCS1-v1_5",(await pairPromise).publicKey,signature,utf8(text)),true);
  }
});
function decodeSegment(value: string) { return JSON.parse(atob(value.replaceAll("-", "+").replaceAll("_", "/"))); }
async function providerFixture(metaStatus = 200, patch: Shape = {}) {
  const calls: { url: string; init: RequestInit }[] = []; const bytes = utf16(CSV);
  const provider = createReportProvider(await credential(), (async (url, init) => {
    calls.push({ url: String(url), init: init! }); assert.equal(init?.redirect, "error");
    if (url === "https://oauth2.googleapis.com/token") {
      const jwt = (init?.body as URLSearchParams).get("assertion")!;
      assert.equal(decodeSegment(jwt.split(".")[1]).scope, STORAGE_SCOPE);
      assert.equal(new Headers(init?.headers).get("Authorization"), null);
      return Response.json({ access_token: "fixture-access-token", token_type: "Bearer", expires_in: 3600 });
    }
    assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer fixture-access-token");
    assert.equal(init?.method, "GET");
    const u = new URL(String(url)); assert.equal(u.origin, "https://storage.googleapis.com");
    if (u.pathname.includes("/download/")) {
      assert.equal(u.searchParams.get("generation"), "100");
      return new Response(new Uint8Array(bytes), { headers: { "x-goog-generation": "100" } });
    }
    return Response.json({ bucket: BUCKET, name: objectName("202612", "country"), generation: "100", size: String(bytes.length), updated: "2026-12-18T18:00:00Z", crc32c: crc32c(new Uint8Array(bytes)), ...patch }, { status: metaStatus });
  }) as typeof fetch, () => NOW);
  return { provider, calls };
}
Deno.test("GCS uses one read-only token, pinned object generation and checksum; unchanged avoids media", async () => {
  const f = await providerFixture(); const result = await f.provider.read("202612", "country");
  assert.equal(result.kind, "changed"); if (result.kind !== "changed") throw Error("expected report");
  assert.match(result.object.checksum, /^[a-f0-9]{64}$/); assert.equal(result.object.rows.length, 2);
  assert.equal((await f.provider.read("202612", "country", "100")).kind, "unchanged");
  assert.equal(f.calls.filter(c => c.url.includes("oauth2")).length, 1);
  assert.equal(f.calls.filter(c => c.url.includes("/download/")).length, 1);
});
Deno.test("worker bytes are checked against Google metadata before parsing", async () => {
  const f = await providerFixture();
  const correct = utf16(CSV);
  assert.equal((await f.provider.read("202612", "country", undefined, {generation:"100",bytes:correct})).kind, "changed");
  await assert.rejects(() => f.provider.read("202612", "country", undefined, {generation:"101",bytes:correct}), /report_changed/);
  const bad = correct.slice(); bad[bad.length - 1] ^= 1;
  await assert.rejects(() => f.provider.read("202612", "country", undefined, {generation:"100",bytes:bad}), /invalid_provider_response/);
  await assert.rejects(() => f.provider.read("202612", "country", undefined, null), /report_changed/);
  assert.equal(f.calls.filter(c => c.url.includes("/download/")).length, 0);
});
Deno.test("GCS 403 is explicit, 404 is unavailable history, and malicious metadata fails closed", async () => {
  const denied = await providerFixture(403);
  await assert.rejects(() => denied.provider.read("202612", "country"), /reports_permission_denied/);
  const missing = await providerFixture(404); assert.equal((await missing.provider.read("202612", "country")).kind, "missing");
  for (const patch of [{ bucket: "another" }, { name: "other/report.csv" }, { generation: "bad" }, { size: "999999999" }]) {
    const f = await providerFixture(200, patch); await assert.rejects(() => f.provider.read("202612", "country"));
    assert.equal(f.calls.length, 2);
  }
  const old = await providerFixture(); await assert.rejects(() => old.provider.read("202612", "country", "200"), /stale_report_generation/);
});
function request(body: unknown, origin: string | null = "https://playviralquiz.com", token = TOKEN, method = "POST") {
  return new Request("https://example.invalid/functions/v1/google-play-reports", { method,
    headers: { "Content-Type": "application/json", ...(origin === null ? {} : { Origin: origin }), Authorization: "Bearer " + token },
    ...(method === "POST" ? { body: JSON.stringify(body) } : {}) });
}
function fixture(user: VerifiedAccount | null = USER) {
  const calls: { userId: string | null; action: string; payload: Shape }[] = [];
  let reads = 0;
  const deps: Dependencies = { now: () => NOW, verifyUser: async () => user, verifyWorker: async () => null,
    provider: () => ({ read: async (report_month, dimension) => { reads++; return { kind: "missing", object: { report_month, dimension } }; } }),
    rpc: async (userId, action, payload) => { calls.push({ userId, action, payload });
      if (action === "begin_sync") return { ok: true, run_id: RUN, known: [], months: ["202612"] };
      return { ok: true, schema_version: 1, status: "no_reports" }; },
  };
  return { deps, calls, reads: () => reads };
}
Deno.test("anonymous ordinary and editable-metadata users cannot read private reports or sync", async () => {
  const f = fixture();
  assert.equal((await handlePlayReports(request({ action: "dashboard" }, "https://attacker.invalid"), f.deps)).status, 403);
  assert.equal((await handlePlayReports(request({ action: "dashboard" }, null), f.deps)).status, 403);
  for (const user of [null, { ...USER, is_anonymous: true }, { ...USER, email_confirmed_at: "" }]) assert.equal((await handlePlayReports(request({ action: "dashboard" }), fixture(user).deps)).status, 401);
  assert.equal((await handlePlayReports(request({ action: "sync" }), fixture({ ...USER, app_metadata: { premium_editor: true } }).deps)).status, 403);
  assert.equal(f.calls.length, 0); assert.equal(f.reads(), 0);
});
Deno.test("raw worker actions require worker identity and do not trust browser admin", async () => {
  const f = fixture();
  assert.equal((await handlePlayReports(request({action:"worker_prepare"}), f.deps)).status, 403);
  assert.equal((await handlePlayReports(request({action:"worker_prepare"}, null), f.deps)).status, 401);
  assert.equal((await handlePlayReports(request({action:"worker_commit",reports:[]}), f.deps)).status, 403);
  assert.equal(f.calls.length, 0);
});
Deno.test("admin checks fresh DB authorization before provider calls; private response never caches", async () => {
  const f = fixture(); const response = await handlePlayReports(request({ action: "dashboard", days: 7 }), f.deps);
  assert.equal(response.status, 200); assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(f.calls[0], { userId: UID, action: "dashboard", payload: { days: 7 } });
  f.deps.rpc = async () => ({ ok: false, error: "admin_required" });
  assert.equal((await handlePlayReports(request({ action: "sync" }), f.deps)).status, 403); assert.equal(f.reads(), 0);
});
Deno.test("sync publishes one complete batch; permission denial preserves prior data and does not expire admin login", async () => {
  const f = fixture(); assert.equal((await handlePlayReports(request({ action: "sync" }), f.deps)).status, 200);
  assert.equal(f.reads(), 4); assert.deepEqual(f.calls.map(c => c.action), ["begin_sync", "commit_sync"]);
  assert.deepEqual(f.calls[1].payload.months, ["202612"]);
  assert.equal((f.calls[1].payload.missing as unknown[]).length, 4);
  const denied = fixture(); denied.deps.provider = () => ({ read: async () => { throw Error("reports_permission_denied"); } });
  const response = await handlePlayReports(request({ action: "sync" }), denied.deps);
  assert.equal(response.status, 503); assert.equal((await response.json()).error, "reports_permission_denied");
  assert.deepEqual(denied.calls.map(c => c.action), ["begin_sync", "fail_sync"]);
});
Deno.test("January reads current month first but preserves ascending two-month atomic manifest", async () => {
  const f = fixture(), reads: string[] = [];
  f.deps.now = () => Date.parse("2027-01-19T10:00:00Z");
  const rpc = f.deps.rpc;
  f.deps.rpc = async (user, action, payload) => {
    const result = await rpc(user, action, payload);
    return action === "begin_sync" ? { ...result, months: ["202612", "202701"] } : result;
  };
  f.deps.provider = () => ({ read: async (report_month, dimension) => { reads.push(report_month); return { kind: "missing", object: { report_month, dimension } }; } });
  assert.equal((await handlePlayReports(request({ action: "sync" }), f.deps)).status, 200);
  assert.deepEqual(reads, ["202701", "202701", "202701", "202701", "202612", "202612", "202612", "202612"]);
  assert.deepEqual(f.calls[1].payload.months, ["202612", "202701"]);
  assert.equal((f.calls[1].payload.missing as unknown[]).length, 8);
});
Deno.test("prelaunch duplicate reordered or incomplete server plans fail before Google requests", async () => {
  for (const months of [[], ["202611", "202612"], ["202612", "202612"], ["202701", "202612"], ["202701"]]) {
    const f = fixture(), rpc = f.deps.rpc;
    f.deps.rpc = async (user, action, payload) => {
      const result = await rpc(user, action, payload);
      return action === "begin_sync" ? { ...result, months } : result;
    };
    const result = await handlePlayReports(request({ action: "sync" }), f.deps);
    assert.equal(result.status, 503); assert.equal(f.reads(), 0);
    assert.deepEqual(f.calls.map(c => c.action), ["begin_sync", "fail_sync"]);
  }
});
Deno.test("worker identity allows sync only; browser cannot inject identity or a bucket", async () => {
  const f = fixture(); f.deps.verifyWorker = async () => ({ repositoryId: "1484589437", runId: "123", runAttempt: "1", workflowSha: "a".repeat(40), expiresAt: NOW / 1000 + 120 });
  assert.equal((await handlePlayReports(request({ action: "sync" }, null), f.deps)).status, 200);
  assert.equal(f.calls[0].userId, null); assert.equal((f.calls[0].payload.worker as Shape).runId, "123");
  assert.equal((await handlePlayReports(request({ action: "dashboard" }, null), f.deps)).status, 403);
  for (const body of [{ action: "sync", user_id: UID }, { action: "sync", bucket: "other" }, { action: "dashboard", days: 365 }, { action: "commit_sync" }, null]) assert.equal(validateRequest(body), null);
  assert.equal(DIMENSIONS.length, 4);
});

Deno.test("modern official UTF-16LE headers preserve independent events and missing language without guessing", () => {
  const modern = "Date,Package name,Language,Daily Device Installs,Daily Device Uninstalls,Daily Device Upgrades,Total User Installs,Daily User Installs,Daily User Uninstalls,Active Device Installs,Install events,Update events,Uninstall events\r\n";
  const row = "2026-12-18,"+PACKAGE+",,0,0,0,0,0,0,2,3,7,1\r\n";
  const parsed = parseReport(utf16(modern+row), "202612", "language", NOW);
  assert.deepEqual(parsed, [{date:"2026-12-18",key:"__not_reported__",values:{device_downloads:0,uninstalls:0,updates:0,total_user_installs:0,downloads:0,active_device_installs:2,install_events:3,update_events:7,uninstall_events:1}}]);
  const eventOnly = "Date,Package name,Install events\n2026-12-18,"+PACKAGE+",4\n";
  assert.deepEqual(parseReport(utf8(eventOnly),"202612","total",NOW)[0].values,{install_events:4});
  for (const bad of [
    modern.replace("Package name","Package name,Package Name")+row,
    modern.replace("Active Device Installs","Active Device Installs,Installs on active devices")+row,
    modern+row.replace(",,",",__not_reported__,"),
    modern+row.replace(PACKAGE,"other.app"),
    modern+row+row,
  ]) assert.throws(()=>parseReport(utf16(bad),"202612","language",NOW),/invalid_report/);
  assert.throws(()=>parseReport(utf8("Date,Package name,Country,Install events\n2026-12-18,"+PACKAGE+",,3\n"),"202612","country",NOW),/invalid_report/);
});

