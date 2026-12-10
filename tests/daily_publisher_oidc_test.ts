// Offline: real locally generated RSA signatures, no provider or database calls.
import {
  createOidcVerifier, GITHUB_ISSUER, GITHUB_JWKS, WORKER_AUDIENCE,
  WORKER_REPOSITORY, WORKER_REPOSITORY_ID, WORKER_OWNER_ID,
  WORKER_REF, WORKER_WORKFLOW, WORKER_SUBJECTS,
} from "../supabase/functions/daily-question-publisher/oidc.ts";
import {
  createGatewayClient, GATEWAY_ACTIONS, GATEWAY_PATH, handleDailyPublisher,
  MAX_REQUEST_BYTES, PROJECT_URL, type PublisherDependencies,
} from "../supabase/functions/daily-question-publisher/handler.ts";

function assert(value: unknown, message = "assertion failed"): asserts value {
  if (!value) throw Error(message);
}
async function rejects(action: () => Promise<unknown>): Promise<void> {
  let failed = false;
  try { await action(); } catch { failed = true; }
  assert(failed, "expected rejection");
}
const NOW = Date.parse("2026-12-11T00:00:00Z");
const claims = {
  iss: GITHUB_ISSUER, aud: WORKER_AUDIENCE,
  sub: "repo:" + WORKER_REPOSITORY + ":ref:" + WORKER_REF,
  repository: WORKER_REPOSITORY, repository_id: WORKER_REPOSITORY_ID,
  repository_owner: "guguqi520", repository_owner_id: WORKER_OWNER_ID,
  ref: WORKER_REF, ref_type: "branch", workflow_ref: WORKER_WORKFLOW,
  workflow_sha: "a".repeat(40), runner_environment: "github-hosted",
  event_name: "schedule", head_ref: "", base_ref: "",
  jti: "local-fixture-identity", run_id: "123456789", run_attempt: "1",
  iat: NOW / 1000 - 10, nbf: NOW / 1000 - 10, exp: NOW / 1000 + 290,
};
const pairPromise = crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5",
  hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
  true, ["sign", "verify"]) as Promise<CryptoKeyPair>;
const otherPairPromise = crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5",
  hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
  true, ["sign", "verify"]) as Promise<CryptoKeyPair>;

function base64url(value: Uint8Array): string {
  return btoa(String.fromCharCode(...value)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function segment(value: unknown): string {
  return base64url(new TextEncoder().encode(JSON.stringify(value)));
}
async function jwt(patch: Record<string, unknown> = {}, headerPatch: Record<string, unknown> = {},
  pair: Promise<CryptoKeyPair> = pairPromise): Promise<string> {
  const input = segment({ typ: "JWT", alg: "RS256", kid: "local-key", ...headerPatch }) +
    "." + segment({ ...claims, ...patch });
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", (await pair).privateKey,
    new TextEncoder().encode(input));
  return input + "." + base64url(new Uint8Array(signature));
}
async function jwks(kid = "local-key", pair = pairPromise): Promise<unknown> {
  return { keys: [{ ...await crypto.subtle.exportKey("jwk", (await pair).publicKey),
    alg: "RS256", use: "sig", kid }] };
}
function request(token: string, body: unknown = { action: "status", payload: { day: "2026-12-11" } },
  headers: Record<string, string> = {}, method = "POST"): Request {
  return new Request("https://example.invalid/functions/v1/daily-question-publisher", {
    method, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...headers },
    ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
  });
}
async function fixture(options: { now?: () => number; keys?: unknown; providerStatus?: number } = {}) {
  let keyRequests = 0;
  const calls: { action: string; payload: Record<string, unknown> }[] = [];
  const publicKeys = options.keys ?? await jwks();
  const verify = createOidcVerifier({ now: options.now ?? (() => NOW),
    fetcher: (async (url, init) => {
      keyRequests += 1;
      assert(url === GITHUB_JWKS, "only pinned GitHub JWKS can be fetched");
      assert(init?.redirect === "error", "JWKS redirects forbidden");
      assert(!new Headers(init?.headers).has("authorization"), "no credential sent to public JWKS");
      return Response.json(publicKeys, { status: options.providerStatus ?? 200 });
    }) as typeof fetch,
  });
  const deps: PublisherDependencies = { verifyIdentity: verify,
    executeRpc: async (action, payload) => { calls.push({ action, payload }); return { ok: true, accepted: true }; } };
  return { deps, verify, calls, keyRequests: () => keyRequests };
}

Deno.test("only the exact approved legacy and immutable subjects reach the gateway", async () => {
  const f = await fixture();
  for (const sub of WORKER_SUBJECTS) {
    const response = await handleDailyPublisher(request(await jwt({ sub })), f.deps);
    assert(response.status === 200);
    assert(response.headers.get("cache-control") === "no-store");
    assert(!response.headers.has("access-control-allow-origin"));
  }
  assert(f.calls.length === 2);
  assert(f.keyRequests() === 1, "trusted JWKS cached between requests");
});

Deno.test("untrusted issuer audience repo IDs ref and workflow never invoke database", async () => {
  const f = await fixture();
  const invalid = [
    { iss: "https://attacker.invalid" }, { aud: "https://github.com/guguqi520" },
    { aud: [WORKER_AUDIENCE] }, { sub: "repo:other/viralquiz-ai:ref:refs/heads/main" },
    { repository: "other/viralquiz-ai" }, { repository_id: "1234" },
    { repository_owner: "other" }, { repository_owner_id: "1234" },
    { ref: "refs/heads/feature" }, { ref_type: "tag" },
    { workflow_ref: WORKER_WORKFLOW.replace("daily-question-generation", "another-job") },
    { workflow_ref: WORKER_WORKFLOW.replace("@refs/heads/main", "@refs/heads/feature") },
    { job_workflow_ref: "other/worker/.github/workflows/reusable.yml@refs/heads/main" },
    { runner_environment: "self-hosted" }, { event_name: "pull_request_target" },
    { event_name: "pull_request" }, { environment: "production" },
    { head_ref: "feature" }, { base_ref: "main" }, { workflow_sha: "not-a-commit" },
    { run_id: "" }, { run_attempt: "0" }, { jti: "" },
  ];
  for (const patch of invalid) {
    assert((await handleDailyPublisher(request(await jwt(patch)), f.deps)).status === 401,
      "untrusted claim accepted: " + Object.keys(patch).join(","));
  }
  assert(f.calls.length === 0);
  assert(f.keyRequests() === 0, "invalid claims denied before network");
});

Deno.test("expired future missing and excessive lifetime claims fail closed", async () => {
  const f = await fixture();
  for (const patch of [
    { exp: NOW / 1000 }, { exp: NOW / 1000 - 1 },
    { exp: NOW / 1000 + 2000 }, { iat: NOW / 1000 + 60 },
    { iat: NOW / 1000 - 1000 }, { nbf: NOW / 1000 + 60 },
    { nbf: NOW / 1000 + 500 }, { exp: "2000000000" },
    { iat: null }, { nbf: null }, { exp: 1.5 },
  ]) assert((await handleDailyPublisher(request(await jwt(patch)), f.deps)).status === 401);
  assert(f.calls.length === 0);
});

Deno.test("signature tampering and a different RSA private key never invoke database", async () => {
  const f = await fixture();
  const original = await jwt();
  const [head, body, signature] = original.split(".");
  const tampered = head + "." + body + "." + (signature[0] === "a" ? "b" : "a") + signature.slice(1);
  const changedClaims = head + "." + segment({ ...claims, run_attempt: "2" }) + "." + signature;
  for (const token of [tampered, changedClaims, await jwt({}, {}, otherPairPromise)]) {
    assert((await handleDailyPublisher(request(token), f.deps)).status === 401);
  }
  assert(f.calls.length === 0);
});

Deno.test("algorithm confusion embedded keys redirects and critical JWT headers are rejected", async () => {
  const f = await fixture();
  for (const patch of [{ alg: "none" }, { alg: "HS256" }, { typ: "at+jwt" },
    { jku: "https://attacker.invalid/keys" }, { jwk: { kty: "oct" } },
    { x5u: "https://attacker.invalid/cert" }, { crit: ["b64"] }, { b64: false }]) {
    assert((await handleDailyPublisher(request(await jwt({}, patch)), f.deps)).status === 401);
  }
  assert(f.calls.length === 0 && f.keyRequests() === 0);
});

Deno.test("unknown key is denied without repeated JWKS requests", async () => {
  const f = await fixture();
  const token = await jwt({}, { kid: "unknown-key" });
  for (let i = 0; i < 3; i++) assert((await handleDailyPublisher(request(token), f.deps)).status === 401);
  assert(f.keyRequests() === 1 && f.calls.length === 0);
});

Deno.test("JWKS failure or duplicate key IDs cannot authorize the worker", async () => {
  const good = await jwks() as { keys: unknown[] };
  for (const options of [
    { providerStatus: 503 }, { keys: { keys: [] } },
    { keys: { keys: [good.keys[0], good.keys[0]] } },
    { keys: { keys: [{ ...good.keys[0] as Record<string, unknown>, use: "enc" }] } },
  ]) {
    const f = await fixture(options);
    const response = await handleDailyPublisher(request(await jwt()), f.deps);
    assert(response.status === 503 && f.calls.length === 0);
    assert(!(await response.text()).includes("local-key"));
  }
});

Deno.test("expiry is checked again after the JWKS fetch", async () => {
  let now = NOW;
  const keys = await jwks();
  const verify = createOidcVerifier({ now: () => now,
    fetcher: (async () => { now += 400_000; return Response.json(keys); }) as typeof fetch });
  assert(await verify(await jwt()) === null);
});

Deno.test("key rotation refreshes only the fixed trusted JWKS endpoint", async () => {
  let now = NOW, requests = 0;
  const first = await jwks(), second = await jwks("rotated", otherPairPromise);
  const verify = createOidcVerifier({ now: () => now,
    fetcher: (async (url) => { assert(url === GITHUB_JWKS); return Response.json(++requests === 1 ? first : second); }) as typeof fetch });
  assert(await verify(await jwt()));
  now += 61_000;
  assert(await verify(await jwt({}, { kid: "rotated" }, otherPairPromise)));
  assert(requests === 2);
});

Deno.test("browser requests cookies absent bearer and wrong method cannot reach database", async () => {
  const f = await fixture(), token = await jwt();
  const checks = [
    { request: request(token, {}, { Origin: "https://playviralquiz.com" }), status: 403 },
    { request: request(token, {}, { Cookie: "session=fixture" }), status: 403 },
    { request: request(token, {}, { Authorization: "" }), status: 401 },
    { request: request("not-a-jwt"), status: 401 },
    { request: request(token, {}, {}, "GET"), status: 405 },
    { request: request(token, {}, {}, "OPTIONS"), status: 405 },
  ];
  for (const item of checks) assert((await handleDailyPublisher(item.request, f.deps)).status === item.status);
  assert(f.calls.length === 0 && f.keyRequests() === 0);
});

Deno.test("the bridge allows only the backend action envelope and no browser role injection", async () => {
  const f = await fixture(), token = await jwt();
  for (const action of GATEWAY_ACTIONS) {
    assert((await handleDailyPublisher(request(token, { action, payload: { day: "2026-12-11" } }), f.deps)).status === 200);
  }
  const accepted = f.calls.length;
  for (const body of [
    { action: "exec_sql", payload: {} }, { action: "status", payload: {}, role: "service_role" },
    { p_action: "status", p_payload: {} }, { action: "status", payload: [] },
    { action: "status", payload: null }, { action: "status" }, null, [],
  ]) assert((await handleDailyPublisher(request(token, body), f.deps)).status === 400);
  assert(f.calls.length === accepted);
});

Deno.test("the authenticated worker can resume an incomplete calendar day", async () => {
  const f = await fixture();
  const response = await handleDailyPublisher(request(await jwt(), {
    action: "resume_day", payload: { day: "2026-12-11" },
  }), f.deps);
  assert(response.status === 200 && f.calls.length === 1);
  assert(f.calls[0].action === "resume_day" && f.calls[0].payload.day === "2026-12-11");
});

Deno.test("oversized streamed input and invalid JSON fail before database", async () => {
  const f = await fixture(), token = await jwt();
  assert((await handleDailyPublisher(request(token, { action: "accept", payload: { extra: "x".repeat(MAX_REQUEST_BYTES) } }), f.deps)).status === 413);
  assert((await handleDailyPublisher(request(token, {}, { "Content-Length": String(MAX_REQUEST_BYTES + 1) }), f.deps)).status === 413);
  assert((await handleDailyPublisher(request(token, {}, { "Content-Type": "text/plain" }), f.deps)).status === 415);
  const malformed = new Request("https://example.invalid/", { method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: "{broken" });
  assert((await handleDailyPublisher(malformed, f.deps)).status === 400);
  assert(f.calls.length === 0);
});

Deno.test("private gateway errors are sanitized and never return tokens or stack traces", async () => {
  const f = await fixture(), token = await jwt();
  const response = await handleDailyPublisher(request(token), { ...f.deps,
    executeRpc: () => { throw Error("secret db error " + token); } });
  assert(response.status === 503);
  const text = await response.text();
  assert(!text.includes(token) && !text.includes("secret db error"));
});

Deno.test("gateway client pins database URL RPC action and server-only credentials", async () => {
  const serverKey = "eyJ.fixture-service-role.fixture";
  const observed: { url: unknown; init: RequestInit | undefined }[] = [];
  const call = createGatewayClient({ readEnv: (name) => name === "SUPABASE_SERVICE_ROLE_KEY" ? serverKey : undefined,
    fetcher: (async (url, init) => { observed.push({ url, init }); return Response.json({ ok: true, count: 0 }); }) as typeof fetch });
  const result = await call("status", { day: "2026-12-11" });
  assert(result.ok === true && observed.length === 1);
  assert(observed[0].url === PROJECT_URL + GATEWAY_PATH);
  const init = observed[0].init, headers = new Headers(init?.headers);
  assert(init?.redirect === "error");
  assert(headers.get("apikey") === serverKey && headers.get("authorization") === "Bearer " + serverKey);
  assert(init?.body === JSON.stringify({ p_action: "status", p_payload: { day: "2026-12-11" } }));
  await rejects(() => call("other_rpc", {}));
  assert(observed.length === 1);
});

Deno.test("missing backend credentials wrong project and invalid RPC responses fail closed", async () => {
  let fetches = 0;
  const fetcher = (async () => { fetches++; return Response.json({ ok: true }); }) as typeof fetch;
  for (const readEnv of [
    (_name: string) => undefined,
    (name: string) => name === "SUPABASE_URL" ? "https://attacker.invalid" : "eyJ.fixture.fixture",
  ]) await rejects(() => createGatewayClient({ readEnv, fetcher })("status", {}));
  assert(fetches === 0);
  for (const body of [null, [], { secret: "should-not-leak" }, { ok: "true" }]) {
    const call = createGatewayClient({
      readEnv: (name) => name === "SUPABASE_SERVICE_ROLE_KEY" ? "eyJ.fixture.fixture" : undefined,
      fetcher: (async () => Response.json(body)) as typeof fetch });
    await rejects(() => call("status", {}));
  }
});

Deno.test("new Supabase server secret format stays in apikey and is never a browser JWT", async () => {
  let observed: Headers | null = null;
  const call = createGatewayClient({
    readEnv: (name) => name === "SUPABASE_SECRET_KEYS" ? JSON.stringify({ default: "sb_secret_local_fixture" }) : undefined,
    fetcher: (async (_url, init) => { observed = new Headers(init?.headers); return Response.json({ ok: true }); }) as typeof fetch });
  await call("status", {});
  assert(observed !== null);
  assert((observed as Headers).get("apikey") === "sb_secret_local_fixture");
  assert(!(observed as Headers).has("authorization"));
});
