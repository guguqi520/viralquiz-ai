import type { ServiceAccount } from "../google-play-billing/provider.ts";
import { boundedBytes, boundedJson, BUCKET, Dimension, MAX_REPORT_BYTES, objectName, ReportObject, ReportReference, shape } from "./model.ts";
import { parseReport } from "./parser.ts";
import { crc32c, rawMediaFetch } from "./raw_media.ts";
import { DiagnosticLogger, logProviderFailure, logValidationFailure, mediaEvidence, ReportContext, type MediaEvidence, type ValidationFailure } from "./diagnostics.ts";

const OAUTH = "https://oauth2.googleapis.com/token";
export const STORAGE_SCOPE = "https://www.googleapis.com/auth/devstorage.read_only";
const META = `https://storage.googleapis.com/storage/v1/b/${BUCKET}/o/`;
const MEDIA = `https://storage.googleapis.com/download/storage/v1/b/${BUCKET}/o/`;
const encode64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const encode = (value: unknown) => encode64(new TextEncoder().encode(JSON.stringify(value)));
export type ReadResult = { kind: "changed"; object: ReportObject } | { kind: "unchanged"; object: ReportReference } | { kind: "missing"; object: ReportReference };
export type ReportProvider = { read: (month: string, dimension: Dimension, knownGeneration?: string) => Promise<ReadResult> };

/** This provider can only GET one fixed app's statistics objects. */
export function createReportProvider(credentials: ServiceAccount, fetcher: typeof fetch = fetch, now = Date.now,
  logger: DiagnosticLogger = diagnostic => console.warn(JSON.stringify(diagnostic)),
  mediaFetcher: typeof fetch = fetcher === fetch ? rawMediaFetch : fetcher): ReportProvider {
  let cached: { token: string; until: number } | null = null;
  let pending: Promise<string> | null = null;
  async function accessToken(): Promise<string> {
    if (cached && cached.until > now()) return cached.token;
    if (pending) return await pending;
    pending = (async () => {
      try {
        const bytes = Uint8Array.from(atob(credentials.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "")), c => c.charCodeAt(0));
        const key = await crypto.subtle.importKey("pkcs8", bytes, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
        const issued = Math.floor(now() / 1000);
        const jwt = encode({ alg: "RS256", typ: "JWT", ...(credentials.private_key_id ? { kid: credentials.private_key_id } : {}) }) + "." +
          encode({ iss: credentials.client_email, scope: STORAGE_SCOPE, aud: OAUTH, iat: issued, exp: issued + 3600 });
        const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(jwt));
        const response = await fetcher(OAUTH, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt + "." + encode64(new Uint8Array(signature)) }),
          redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10_000) });
        if (!response.ok) {
          await logProviderFailure(response, "oauth", credentials.client_email, logger);
          throw Error("provider_credentials_unavailable");
        }
        const body = await boundedJson(response, 16_384);
        if (!shape(body) || typeof body.access_token !== "string" || !/^[A-Za-z0-9._~-]{10,8192}$/.test(body.access_token) ||
          body.token_type !== "Bearer" || typeof body.expires_in !== "number" || !Number.isInteger(body.expires_in) || body.expires_in < 60 || body.expires_in > 3600) throw Error("provider_credentials_unavailable");
        cached = { token: body.access_token, until: now() + (body.expires_in - 30) * 1000 };
        return cached.token;
      } catch { throw Error("provider_credentials_unavailable"); }
    })();
    try { return await pending; } finally { pending = null; }
  }
  async function get(url: string, media = false): Promise<Response> {
    const token = await accessToken();
    try {
      return await (media ? mediaFetcher : fetcher)(url, { method: "GET", headers: { Authorization: "Bearer " + token, Accept: "application/json,text/csv,application/octet-stream",
        ...(media ? { "Accept-Encoding": "gzip" } : {}) },
        redirect: "error", cache: "no-store", signal: AbortSignal.timeout(12_000) });
    } catch (error) {
      if (error instanceof Error && ["report_too_large", "invalid_provider_response"].includes(error.message)) throw error;
      throw Error("reports_unavailable");
    }
  }
  async function status(response: Response, stage: "metadata" | "media", context: ReportContext): Promise<void> {
    if (!response.ok) await logProviderFailure(response, stage, credentials.client_email, logger, context);
    if (response.status === 403) throw Error("reports_permission_denied");
    if (response.status === 401) throw Error("provider_credentials_unavailable");
    if (!response.ok) throw Error("reports_unavailable");
  }
  return Object.freeze({
    async read(report_month: string, dimension: Dimension, knownGeneration?: string): Promise<ReadResult> {
      const name = objectName(report_month, dimension), path = encodeURIComponent(name);
      const response = await get(META + path + "?fields=bucket,name,generation,size,updated,contentEncoding,crc32c");
      if (response.status === 404) return { kind: "missing", object: { report_month, dimension } };
      await status(response, "metadata", { report_month, dimension });
      const invalid = (source: Response, stage: "metadata" | "media", failure: ValidationFailure, evidence?: MediaEvidence): never => {
        logValidationFailure(source, stage, credentials.client_email, logger, { report_month, dimension }, failure, evidence);
        throw Error("invalid_provider_response");
      };
      let meta: unknown;
      try { meta = await boundedJson(response, 16_384); } catch { return invalid(response, "metadata", "metadata_json"); }
      if (!shape(meta)) return invalid(response, "metadata", "metadata_object");
      if (meta.bucket !== BUCKET) return invalid(response, "metadata", "metadata_bucket");
      if (meta.name !== name) return invalid(response, "metadata", "metadata_name");
      if (typeof meta.generation !== "string" || !/^[1-9]\d{0,29}$/.test(meta.generation)) return invalid(response, "metadata", "metadata_generation");
      if (typeof meta.size !== "string" || !/^\d{1,15}$/.test(meta.size)) return invalid(response, "metadata", "metadata_size");
      if (typeof meta.updated !== "string" || !Number.isFinite(Date.parse(meta.updated))) return invalid(response, "metadata", "metadata_updated");
      if (Number(meta.size) > MAX_REPORT_BYTES) throw Error("report_too_large");
      if (typeof meta.crc32c !== "string" || !/^[A-Za-z0-9+/]{6}==$/.test(meta.crc32c)) return invalid(response, "metadata", "metadata_checksum");
      if (meta.contentEncoding !== undefined && meta.contentEncoding !== "identity" && meta.contentEncoding !== "gzip") return invalid(response, "metadata", "metadata_encoding");
      if (knownGeneration && BigInt(meta.generation) < BigInt(knownGeneration)) throw Error("stale_report_generation");
      if (meta.generation === knownGeneration) return { kind: "unchanged", object: { report_month, dimension, generation: meta.generation } };
      const download = await get(MEDIA + path + "?alt=media&generation=" + meta.generation, true);
      if (download.status === 404 || download.status === 412) throw Error("report_changed");
      await status(download, "media", { report_month, dimension });
      const returnedGeneration = download.headers.get("x-goog-generation");
      if (returnedGeneration && returnedGeneration !== meta.generation) throw Error("report_changed");
      let bytes: Uint8Array;
      try { bytes = await boundedBytes(download, MAX_REPORT_BYTES); }
      catch (error) {
        if (error instanceof Error && error.message === "invalid_provider_response") return invalid(download, "media", "media_read");
        throw error;
      }
      const checksumMatches = crc32c(bytes) === meta.crc32c;
      const evidence = () => mediaEvidence(download, Number(meta.size), meta.contentEncoding, bytes, checksumMatches);
      if (bytes.length !== Number(meta.size)) return invalid(download, "media", "media_length", evidence());
      if (!checksumMatches) return invalid(download, "media", "media_checksum", evidence());
      if (meta.contentEncoding === "gzip") {
        if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return invalid(download, "media", "media_encoding");
        try {
          const source = new Blob([new Uint8Array(bytes)]).stream();
          bytes = await boundedBytes(new Response(source.pipeThrough(new DecompressionStream("gzip"))), MAX_REPORT_BYTES);
        } catch (error) {
          if (error instanceof Error && error.message === "report_too_large") throw error;
          return invalid(download, "media", "media_encoding");
        }
      }
      const checksum = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes))), b => b.toString(16).padStart(2, "0")).join("");
      const rows = parseReport(bytes, report_month, dimension, now());
      return { kind: "changed", object: { report_month, dimension, generation: meta.generation, updated_at: new Date(meta.updated).toISOString(), checksum, rows } };
    },
  });
}
