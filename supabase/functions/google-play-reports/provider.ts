import type { ServiceAccount } from "../google-play-billing/provider.ts";
import { boundedBytes, boundedJson, BUCKET, Dimension, DIMENSIONS, reportMonths, MAX_REPORT_BYTES, objectName, ReportObject, ReportReference, shape } from "./model.ts";
import { parseReport } from "./parser.ts";
import { crc32c, rawMediaFetch } from "./raw_media.ts";
import { DiagnosticLogger, logProviderFailure, logValidationFailure, mediaEvidence, ReportContext, type MediaEvidence, type ValidationFailure } from "./diagnostics.ts";

const OAUTH = "https://oauth2.googleapis.com/token";
export const STORAGE_SCOPE = "https://www.googleapis.com/auth/devstorage.read_only";
const META = `https://storage.googleapis.com/storage/v1/b/${BUCKET}/o/`;
const MEDIA = `https://storage.googleapis.com/download/storage/v1/b/${BUCKET}/o/`;
const XML_MEDIA = `https://storage.googleapis.com/${BUCKET}/`;
const encode64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const encode = (value: unknown) => encode64(new TextEncoder().encode(JSON.stringify(value)));
export type ReadResult = { kind: "changed"; object: ReportObject } | { kind: "unchanged"; object: ReportReference } | { kind: "missing"; object: ReportReference };
export type ReportProvider = { read: (month: string, dimension: Dimension, knownGeneration?: string, raw?: {generation:string; bytes:Uint8Array} | null) => Promise<ReadResult>; workerManifest?: () => Promise<{month: string; dimension: Dimension; generation: string; url: string}[]> };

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
        ...(media ? { "Accept-Encoding": "gzip", "Cache-Control": "no-transform" } : {}) },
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
    async workerManifest() {
      const output: {month: string; dimension: Dimension; generation: string; url: string}[] = [];
      const timestamp = new Date(now()).toISOString().replace(/[:-]|\.\d{3}/g, "");
      const date = timestamp.slice(0, 8), scope = `${date}/auto/storage/goog4_request`;
      const keyBytes = Uint8Array.from(atob(credentials.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "")), c => c.charCodeAt(0));
      const key = await crypto.subtle.importKey("pkcs8", keyBytes, {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"}, false, ["sign"]);
      const hex = (x: ArrayBuffer) => Array.from(new Uint8Array(x), b => b.toString(16).padStart(2,"0")).join("");
      const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
      for (const month of reportMonths(now())) for (const dimension of DIMENSIONS) {
        const name = objectName(month, dimension);
        const response = await get(META + encodeURIComponent(name) + "?fields=bucket,name,generation");
        if (response.status === 404) continue;
        await status(response, "metadata", {report_month:month, dimension});
        const metadata = await boundedJson(response, 16384);
        if (!shape(metadata) || metadata.bucket !== BUCKET || metadata.name !== name || typeof metadata.generation !== "string" || !/^[1-9]\d{0,29}$/.test(metadata.generation)) throw Error("invalid_provider_response");
        const path = `/${BUCKET}/` + name.split("/").map(enc).join("/");
        const params: Record<string,string> = {"X-Goog-Algorithm":"GOOG4-RSA-SHA256", "X-Goog-Credential":`${credentials.client_email}/${scope}`, "X-Goog-Date":timestamp, "X-Goog-Expires":"120", "X-Goog-SignedHeaders":"host", generation:metadata.generation};
        const query = Object.keys(params).sort().map(k => `${enc(k)}=${enc(params[k])}`).join("&");
        const canonical = `GET\n${path}\n${query}\nhost:storage.googleapis.com\n\nhost\nUNSIGNED-PAYLOAD`;
        const digest = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical)));
        const toSign = `GOOG4-RSA-SHA256\n${timestamp}\n${scope}\n${digest}`;
        const signature = hex(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(toSign)));
        output.push({month, dimension, generation:metadata.generation, url:`https://storage.googleapis.com${path}?${query}&X-Goog-Signature=${signature}`});
      }
      return output;
    },
    async read(report_month: string, dimension: Dimension, knownGeneration?: string, raw?: {generation:string; bytes:Uint8Array} | null): Promise<ReadResult> {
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
      const generation = meta.generation, expectedSize = Number(meta.size), metadataEncoding = meta.contentEncoding, expectedCRC32C = meta.crc32c;
      if (raw === null) throw Error("report_changed");
      if (raw && raw.generation !== generation) throw Error("report_changed");
      async function readMedia(url: string) {
        const response = await get(url, true);
        if (response.status === 404 || response.status === 412) throw Error("report_changed");
        await status(response, "media", { report_month, dimension });
        const returnedGeneration = response.headers.get("x-goog-generation");
        if (returnedGeneration && returnedGeneration !== generation) throw Error("report_changed");
        try { return { response, bytes: await boundedBytes(response, MAX_REPORT_BYTES) }; }
        catch (error) {
          if (error instanceof Error && error.message === "invalid_provider_response") return invalid(response, "media", "media_read");
          throw error;
        }
      }
      let media = raw ? {response:new Response(new Uint8Array(raw.bytes), {headers:{"x-goog-generation":generation}}), bytes:raw.bytes} : await readMedia(MEDIA + path + "?alt=media&generation=" + generation);
      let transport: "json" | "xml" = "json";
      const currentEvidence = () => mediaEvidence(media.response, expectedSize, metadataEncoding, media.bytes, crc32c(media.bytes) === expectedCRC32C, transport);
      const first = currentEvidence();
      // GCS explicitly reported that gzip stored bytes were transcoded to a CSV in transit.
      // Try the official XML endpoint only for this proven case; no broad/alternate object lookup.
      // Require exactly the original generation, stored length, and CRC32C on the alternate response.
      if (first.metadata_encoding === "gzip" && first.stored_encoding === "gzip" &&
        first.response_encoding === "absent" && first.stored_content_length === first.expected_bytes &&
        first.expected_bytes !== null && first.received_bytes !== null && first.received_bytes > first.expected_bytes &&
        first.content_kind === "csv" && ["utf16le_bom", "utf16be_bom", "utf8_bom"].includes(first.signature) && !first.checksum_matches) {
        logValidationFailure(media.response, "media", credentials.client_email, logger, {report_month, dimension}, "media_length", first);
        transport = "xml";
        media = await readMedia(XML_MEDIA + name.split("/").map(encodeURIComponent).join("/") + "?generation=" + generation);
      }
      const download = media.response;
      let bytes = media.bytes;
      const evidence = currentEvidence();
      if (bytes.length !== expectedSize) return invalid(download, "media", "media_length", evidence);
      if (!evidence.checksum_matches) return invalid(download, "media", "media_checksum", evidence);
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

