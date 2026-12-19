/** GitHub Actions identity verification for the fixed Google Play reporting worker.
 *
 * Provider contract checked against GitHub's official discovery document:
 * https://token.actions.githubusercontent.com/.well-known/openid-configuration
 * Claims: https://docs.github.com/en/actions/reference/security/oidc
 * No issuer, JWKS URL, repository, or workflow is accepted from the request.
 */
export const GITHUB_ISSUER = "https://token.actions.githubusercontent.com";
export const GITHUB_JWKS = GITHUB_ISSUER + "/.well-known/jwks";
export const WORKER_AUDIENCE = "viralquiz-google-play-reports";
export const WORKER_REPOSITORY = "guguqi520/viralquiz-ai";
export const WORKER_REPOSITORY_ID = "1484589437";
export const WORKER_OWNER_ID = "365155721";
export const WORKER_REF = "refs/heads/main";
export const WORKER_WORKFLOW = WORKER_REPOSITORY +
  "/.github/workflows/google-play-reports-sync.yml@" + WORKER_REF;
export const WORKER_SUBJECTS = new Set([
  "repo:" + WORKER_REPOSITORY + ":ref:" + WORKER_REF,
  "repo:guguqi520@" + WORKER_OWNER_ID + "/viralquiz-ai@" +
    WORKER_REPOSITORY_ID + ":ref:" + WORKER_REF,
]);

const MAX_TOKEN_BYTES = 16_384;
const MAX_LIFETIME_SECONDS = 900;
const CLOCK_SKEW_SECONDS = 30;
const KEY_CACHE_MS = 300_000;
const UNKNOWN_KEY_REFRESH_MS = 60_000;
const APPROVED_EVENTS = new Set(["schedule", "workflow_dispatch", "push"]);
type Shape = Record<string, unknown>;
type Fetcher = typeof fetch;
type SigningJwk = JsonWebKey & { kid: string };

export interface WorkerIdentity {
  repositoryId: string;
  runId: string;
  runAttempt: string;
  workflowSha: string;
  expiresAt: number;
}

export class OidcUnavailableError extends Error {
  constructor() { super("identity_provider_unavailable"); }
}

export function object(value: unknown): value is Shape {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function decode64url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value) || value.length % 4 === 1) {
    throw Error("invalid_token");
  }
  const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - value.length % 4) % 4));
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

function decodeObject(value: string): Shape {
  const parsed: unknown = JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(decode64url(value)),
  );
  if (!object(parsed)) throw Error("invalid_token");
  return parsed;
}

/** Bound streaming input, including requests without Content-Length. */
export async function limitedJson(
  input: Request | Response,
  maximumBytes: number,
): Promise<unknown> {
  const declared = input.headers.get("content-length");
  if (declared !== null &&
    (!/^\d+$/.test(declared) || Number(declared) > maximumBytes)) {
    throw Error("body_too_large");
  }
  if (!input.body) throw Error("invalid_json");
  const reader = input.body.getReader();
  const pieces: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maximumBytes) {
        await reader.cancel();
        throw Error("body_too_large");
      }
      pieces.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const piece of pieces) { bytes.set(piece, offset); offset += piece.length; }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

function claimsIdentity(claims: Shape, nowSeconds: number): WorkerIdentity | null {
  if (claims.iss !== GITHUB_ISSUER || claims.aud !== WORKER_AUDIENCE ||
    typeof claims.sub !== "string" || !WORKER_SUBJECTS.has(claims.sub) ||
    claims.repository !== WORKER_REPOSITORY ||
    claims.repository_id !== WORKER_REPOSITORY_ID ||
    claims.repository_owner !== "guguqi520" ||
    claims.repository_owner_id !== WORKER_OWNER_ID ||
    claims.ref !== WORKER_REF || claims.ref_type !== "branch" ||
    claims.workflow_ref !== WORKER_WORKFLOW ||
    claims.runner_environment !== "github-hosted" ||
    typeof claims.event_name !== "string" || !APPROVED_EVENTS.has(claims.event_name) ||
    (claims.job_workflow_ref !== undefined && claims.job_workflow_ref !== WORKER_WORKFLOW) ||
    (claims.environment !== undefined) ||
    (claims.head_ref !== undefined && claims.head_ref !== "") ||
    (claims.base_ref !== undefined && claims.base_ref !== "")) return null;
  const exp = claims.exp, iat = claims.iat, nbf = claims.nbf;
  if (typeof exp !== "number" || !Number.isSafeInteger(exp) ||
    typeof iat !== "number" || !Number.isSafeInteger(iat) ||
    typeof nbf !== "number" || !Number.isSafeInteger(nbf) ||
    iat <= 0 || nbf <= 0 || exp <= nowSeconds || exp <= iat ||
    exp - iat > MAX_LIFETIME_SECONDS ||
    nowSeconds - iat > MAX_LIFETIME_SECONDS ||
    iat > nowSeconds + CLOCK_SKEW_SECONDS ||
    nbf > nowSeconds + CLOCK_SKEW_SECONDS || nbf >= exp) return null;
  if (typeof claims.jti !== "string" || claims.jti.length < 1 || claims.jti.length > 200 ||
    typeof claims.run_id !== "string" || !/^[1-9]\d{0,19}$/.test(claims.run_id) ||
    typeof claims.run_attempt !== "string" || !/^[1-9]\d{0,5}$/.test(claims.run_attempt) ||
    typeof claims.workflow_sha !== "string" || !/^[a-f0-9]{40}$/.test(claims.workflow_sha)) return null;
  return { repositoryId: WORKER_REPOSITORY_ID, runId: claims.run_id,
    runAttempt: claims.run_attempt, workflowSha: claims.workflow_sha, expiresAt: exp };
}

/** Test injection controls transport/clock only, never the trust policy. */
export function createOidcVerifier(options: {
  fetcher?: Fetcher;
  now?: () => number;
} = {}): (token: string) => Promise<WorkerIdentity | null> {
  const fetcher = options.fetcher ?? fetch;
  const now = options.now ?? Date.now;
  let cached: SigningJwk[] = [];
  let fetchedAt = -Infinity;
  let loading: Promise<void> | null = null;

  async function refresh(): Promise<void> {
    if (loading) return await loading;
    loading = (async () => {
      try {
        const response = await fetcher(GITHUB_JWKS, { method: "GET", redirect: "error",
          cache: "no-store", signal: AbortSignal.timeout(6_000),
          headers: { Accept: "application/json" } });
        if (!response.ok) throw Error("key_unavailable");
        const body = await limitedJson(response, 100_000);
        if (!object(body) || !Array.isArray(body.keys) || body.keys.length < 1 ||
          body.keys.length > 16) throw Error("invalid_keys");
        const keys: SigningJwk[] = [];
        const seen = new Set<string>();
        for (const candidate of body.keys) {
          if (!object(candidate) || candidate.kty !== "RSA" || candidate.alg !== "RS256" ||
            candidate.use !== "sig" || typeof candidate.kid !== "string" ||
            candidate.kid.length < 1 || candidate.kid.length > 200 || seen.has(candidate.kid) ||
            typeof candidate.n !== "string" || typeof candidate.e !== "string" ||
            candidate.d !== undefined || candidate.p !== undefined || candidate.q !== undefined) {
            throw Error("invalid_keys");
          }
          const modulus = decode64url(candidate.n);
          if (modulus.length < 256 || modulus.length > 1024 ||
            decode64url(candidate.e).length > 8) throw Error("invalid_keys");
          seen.add(candidate.kid);
          keys.push({ kty: "RSA", alg: "RS256", use: "sig", kid: candidate.kid,
            n: candidate.n, e: candidate.e });
        }
        cached = keys;
        fetchedAt = now();
      } catch { throw new OidcUnavailableError(); }
    })();
    try { await loading; } finally { loading = null; }
  }

  return async (token: string): Promise<WorkerIdentity | null> => {
    let header: Shape, claims: Shape, signature: Uint8Array, parts: string[];
    try {
      if (token.length < 50 || token.length > MAX_TOKEN_BYTES) return null;
      parts = token.split(".");
      if (parts.length !== 3) return null;
      header = decodeObject(parts[0]);
      claims = decodeObject(parts[1]);
      signature = decode64url(parts[2]);
      if (header.alg !== "RS256" || header.typ !== "JWT" ||
        typeof header.kid !== "string" || header.kid.length < 1 || header.kid.length > 200 ||
        header.crit !== undefined || header.jku !== undefined || header.jwk !== undefined ||
        header.x5u !== undefined || header.b64 !== undefined ||
        signature.length < 256 || signature.length > 1024) return null;
    } catch { return null; }
    const identity = claimsIdentity(claims, Math.floor(now() / 1000));
    if (!identity) return null;
    if (now() - fetchedAt >= KEY_CACHE_MS || cached.length === 0) await refresh();
    let jwk = cached.find((key) => key.kid === header.kid);
    if (!jwk && now() - fetchedAt >= UNKNOWN_KEY_REFRESH_MS) {
      await refresh();
      jwk = cached.find((key) => key.kid === header.kid);
    }
    if (!jwk) return null;
    try {
      const key = await crypto.subtle.importKey("jwk", jwk,
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
      const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key,
        new Uint8Array(signature), new TextEncoder().encode(parts[0] + "." + parts[1]));
      // A JWKS fetch must not let an already expired token reach the database.
      return valid && claimsIdentity(claims, Math.floor(now() / 1000)) ? identity : null;
    } catch { return null; }
  };
}
