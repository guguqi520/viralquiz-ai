/** Raw, bounded HTTPS for a fixed Google Storage media URL.
 * fetch may transparently decompress a gzip response before validating stored length/hash.
 * node:https does not follow redirects or decompress the returned entity automatically.
 */
import { get } from "node:https";
import { BUCKET, DIMENSIONS, MAX_REPORT_BYTES, objectName, validMonth } from "./model.ts";

const MEDIA_PREFIX = "/download/storage/v1/b/" + BUCKET + "/o/";
const XML_PREFIX = "/" + BUCKET + "/";
export function rawMediaFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input));
  const jsonEndpoint = url.pathname.startsWith(MEDIA_PREFIX), xmlEndpoint = url.pathname.startsWith(XML_PREFIX);
  const name = url.pathname.slice(jsonEndpoint ? MEDIA_PREFIX.length : XML_PREFIX.length);
  const month = /_(20\d{2}(?:0[1-9]|1[0-2]))_/.exec(name)?.[1] || "";
  const permittedObject = validMonth(month) && DIMENSIONS.some(dimension => name === (jsonEndpoint ? encodeURIComponent(objectName(month, dimension)) : objectName(month, dimension).split("/").map(encodeURIComponent).join("/")));
  const keys = [...url.searchParams.keys()];
  const permittedQuery = jsonEndpoint ? keys.length === 2 && url.searchParams.get("alt") === "media" : xmlEndpoint && keys.length === 1 && keys[0] === "generation";
  const headers = new Headers(init?.headers);
  const token = headers.get("authorization");
  if (url.origin !== "https://storage.googleapis.com" || url.username || url.password || url.hash ||
    !(jsonEndpoint || xmlEndpoint) || !permittedObject || !permittedQuery ||
    !/^[1-9]\d{0,29}$/.test(url.searchParams.get("generation") || "") || !token || !/^Bearer [A-Za-z0-9._~-]{10,8192}$/.test(token)) {
    return Promise.reject(Error("invalid_request"));
  }
  return new Promise<Response>((resolve, reject) => {
    const req = get(url, { agent: false, signal: init?.signal || AbortSignal.timeout(12_000),
      headers: { Authorization: token, "Accept-Encoding": "gzip", "Cache-Control": "no-transform", Accept: "application/octet-stream,text/csv,application/json" } }, res => {
      const status = res.statusCode || 502;
      const outputHeaders = new Headers();
      for (const [name, value] of Object.entries(res.headers)) {
        if (typeof value === "string") outputHeaders.set(name, value);
        else if (Array.isArray(value)) for (const item of value) outputHeaders.append(name, item);
      }
      const limit = status >= 200 && status < 300 ? MAX_REPORT_BYTES : 16_384;
      const length = outputHeaders.get("content-length");
      let size = 0;
      const chunks: Uint8Array[] = [];
      res.on("error", () => reject(Error("reports_unavailable")));
      res.on("aborted", () => reject(Error("reports_unavailable")));
      if (length !== null && (!/^\d+$/.test(length) || Number(length) > limit)) {
        res.destroy(); reject(Error("report_too_large")); return;
      }
      res.on("data", (chunk: Uint8Array) => {
        size += chunk.byteLength;
        if (size > limit) { res.destroy(); reject(Error("report_too_large")); return; }
        chunks.push(new Uint8Array(chunk));
      });
      res.on("end", () => {
        if (size > limit || (length !== null && Number(length) !== size)) {
          reject(Error(size > limit ? "report_too_large" : "invalid_provider_response")); return;
        }
        try {
          const bytes = new Uint8Array(size);
          let offset = 0;
          for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
          resolve(new Response([204, 205, 304].includes(status) ? null : bytes, { status, headers: outputHeaders }));
        } catch { reject(Error("invalid_provider_response")); }
      });
    });
    req.on("error", () => reject(Error("reports_unavailable")));
  });
}

// Castagnoli CRC32C, big-endian Base64 as used by Cloud Storage. No secrets or network.
const CRC32C_TABLE = Uint32Array.from({length: 256}, (_, n) => {
  let crc = n;
  for (let k = 0; k < 8; k++) crc = ((crc >>> 1) ^ ((crc & 1) ? 0x82f63b78 : 0)) >>> 0;
  return crc;
});
export function crc32c(bytes: Uint8Array): string {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (CRC32C_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)) >>> 0;
  crc = (crc ^ 0xffffffff) >>> 0;
  return btoa(String.fromCharCode(crc >>> 24, (crc >>> 16) & 255, (crc >>> 8) & 255, crc & 255));
}
