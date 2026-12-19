// Offline generated RSA keys only. No Google, GitHub or database request.
import { strict as assert } from "node:assert";
import { createOidcVerifier, GITHUB_ISSUER, GITHUB_JWKS, WORKER_AUDIENCE, WORKER_REPOSITORY,
  WORKER_REPOSITORY_ID, WORKER_OWNER_ID, WORKER_REF, WORKER_WORKFLOW, WORKER_SUBJECTS } from "../supabase/functions/google-play-reports/oidc.ts";
const NOW = Date.parse("2026-12-19T06:00:00Z");
const claims = { iss: GITHUB_ISSUER, aud: WORKER_AUDIENCE, sub: `repo:${WORKER_REPOSITORY}:ref:${WORKER_REF}`,
  repository: WORKER_REPOSITORY, repository_id: WORKER_REPOSITORY_ID, repository_owner: "guguqi520", repository_owner_id: WORKER_OWNER_ID,
  ref: WORKER_REF, ref_type: "branch", workflow_ref: WORKER_WORKFLOW, workflow_sha: "a".repeat(40), runner_environment: "github-hosted",
  event_name: "schedule", head_ref: "", base_ref: "", jti: "synthetic-report-identity", run_id: "123456789", run_attempt: "1",
  iat: NOW / 1000 - 10, nbf: NOW / 1000 - 10, exp: NOW / 1000 + 290 };
const pair = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]) }, true, ["sign", "verify"]) as CryptoKeyPair;
const key = { ...await crypto.subtle.exportKey("jwk", pair.publicKey), alg: "RS256", use: "sig", kid: "fixture-key" };
function encode(value: Uint8Array): string { return btoa(String.fromCharCode(...value)).replaceAll("=", "").replaceAll("+", "-").replaceAll("/", "_"); }
function segment(value: unknown): string { return encode(new TextEncoder().encode(JSON.stringify(value))); }
async function jwt(patch: Record<string, unknown> = {}, headers: Record<string, unknown> = {}) {
  const unsigned = segment({ typ: "JWT", alg: "RS256", kid: "fixture-key", ...headers }) + "." + segment({ ...claims, ...patch });
  const signed = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(unsigned));
  return unsigned + "." + encode(new Uint8Array(signed));
}
function fixture(options: { status?: number; keys?: unknown[] } = {}) {
  let requests = 0;
  const verify = createOidcVerifier({ now: () => NOW, fetcher: (async (url, init) => {
    requests++; assert.equal(url, GITHUB_JWKS); assert.equal(init?.redirect, "error");
    assert.equal(new Headers(init?.headers).has("authorization"), false);
    return Response.json({ keys: options.keys ?? [key] }, { status: options.status ?? 200 });
  }) as typeof fetch });
  return { verify, requests: () => requests };
}
Deno.test("only pinned Google reporting workflow main identity is accepted", async () => {
  assert.equal(WORKER_AUDIENCE, "viralquiz-google-play-reports");
  assert.equal(WORKER_WORKFLOW, "guguqi520/viralquiz-ai/.github/workflows/google-play-reports-sync.yml@refs/heads/main");
  const f = fixture();
  for (const sub of WORKER_SUBJECTS) for (const event_name of ["schedule", "workflow_dispatch", "push"]) {
    const identity = await f.verify(await jwt({ sub, event_name })); assert.equal(identity?.runId, "123456789");
  }
  assert.equal(f.requests(), 1);
});
Deno.test("different workflow repository issuer audience branch and PR identities cannot request keys", async () => {
  const f = fixture();
  for (const patch of [{ iss: "https://attacker.invalid" }, { aud: "viralquiz-daily-generation" }, { aud: [WORKER_AUDIENCE] },
    { repository: "other/viralquiz-ai" }, { repository_id: "123" }, { repository_owner_id: "123" },
    { sub: "repo:other/viralquiz-ai:ref:refs/heads/main" }, { ref: "refs/heads/feature" }, { ref_type: "tag" },
    { workflow_ref: WORKER_WORKFLOW.replace("google-play-reports-sync", "daily-question-generation") },
    { event_name: "pull_request" }, { event_name: "pull_request_target" }, { runner_environment: "self-hosted" },
    { job_workflow_ref: "other/repo/.github/workflows/worker.yml@refs/heads/main" }, { environment: "production" },
    { head_ref: "branch" }, { base_ref: "main" }, { run_id: "0" }, { workflow_sha: "bad" }]) assert.equal(await f.verify(await jwt(patch)), null);
  assert.equal(f.requests(), 0);
});
Deno.test("expired future and malformed lifetime claims fail closed", async () => {
  const f = fixture();
  for (const patch of [{ exp: NOW / 1000 }, { exp: NOW / 1000 + 2000 }, { iat: NOW / 1000 + 60 }, { nbf: NOW / 1000 + 60 },
    { iat: NOW / 1000 - 1000 }, { exp: "2000000000" }, { nbf: null }, { jti: "" }]) assert.equal(await f.verify(await jwt(patch)), null);
  assert.equal(f.requests(), 0);
});
Deno.test("JWT header injection and signature tampering are rejected", async () => {
  const f = fixture();
  for (const header of [{ alg: "none" }, { alg: "HS256" }, { jku: "https://other.invalid/key" }, { jwk: { kty: "oct" } },
    { x5u: "https://other.invalid/key" }, { crit: ["b64"] }, { b64: false }]) assert.equal(await f.verify(await jwt({}, header)), null);
  const original = await jwt(); const parts = original.split(".");
  parts[2] = (parts[2][0] === "a" ? "b" : "a") + parts[2].slice(1);
  assert.equal(await f.verify(parts.join(".")), null);
  parts[1] = segment({ ...claims, run_id: "100" }); assert.equal(await f.verify(parts.join(".")), null);
});
Deno.test("key outage or duplicate key ids are unavailable; unknown keys are bounded", async () => {
  for (const options of [{ status: 503 }, { keys: [] }, { keys: [key, key] }, { keys: [{ ...key, use: "enc" }] }]) {
    const f = fixture(options); await assert.rejects(() => f.verify(awaitableToken), /identity_provider_unavailable/);
  }
  const f = fixture(), token = await jwt({}, { kid: "unknown" });
  for (let i = 0; i < 3; i++) assert.equal(await f.verify(token), null);
  assert.equal(f.requests(), 1);
});
const awaitableToken = await jwt();
Deno.test("token expiry is rechecked after trusted JWKS is fetched", async () => {
  let now = NOW;
  const verify = createOidcVerifier({ now: () => now, fetcher: (async () => { now += 400000; return Response.json({ keys: [key] }); }) as typeof fetch });
  assert.equal(await verify(await jwt()), null);
});
