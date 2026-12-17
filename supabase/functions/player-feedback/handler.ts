/** Private feedback intake. No question lookup, payment operation or email delivery. */
export const TOPICS = ["wrong_answer", "unclear_question", "broken_question", "translation_issue", "technical_issue", "suggestion", "complaint", "contact", "general-game"] as const;
export const LANGUAGES = ["en", "zh-CN", "zh-TW", "es", "pt-BR", "ja", "de", "fr", "id", "ko"] as const;
const QUESTION_TOPICS = new Set<string>(TOPICS.slice(0, 4));
const PUBLIC_EVIDENCE_MODES = new Set(["free-library","daily-adaptive","logic","trivia","visual","featured","daily","random","ai","aidaily","personality"]);
const EVIDENCE_TOPICS = new Set(["wrong_answer","unclear_question","broken_question","translation_issue","technical_issue"]);
const EVIDENCE_EMAIL = /[A-Za-z0-9_.+%-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const ORIGINS = new Set(["https://playviralquiz.com", "https://guguqi520.github.io", "https://localhost", "capacitor://localhost"]);
export const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const REFERENCE = /^VQ-[A-F0-9]{20}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
const STATUS = ["open", "in_progress", "resolved"];
const MAX_BODY = 24576;
type Shape = Record<string, unknown>;
export type FeedbackAction = "submit" | "admin_list" | "admin_get" | "admin_set_status";
export type VerifiedAccount = { id: string; role: string; email_confirmed_at: string; is_anonymous: boolean; app_metadata?: Shape };
export type FeedbackDependencies = {
  verifyUser: (token: string) => Promise<VerifiedAccount | null>;
  executeRpc: (userId: string | null, action: FeedbackAction, payload: Shape) => Promise<Shape>;
};
export function shape(value: unknown): value is Shape { return value !== null && typeof value === "object" && !Array.isArray(value); }
function keys(value: Shape, allowed: readonly string[]): boolean { return Object.keys(value).every(key => allowed.includes(key)); }
function integer(value: unknown, low: number, high: number): value is number { return Number.isInteger(value) && Number(value) >= low && Number(value) <= high; }
function time(value: unknown): value is string { return typeof value === "string" && TIME.test(value) && Number.isFinite(Date.parse(value)); }
const trim = (value: string) => value.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "");
function optional(value: unknown): string | null | false {
  return value === null || value === undefined ? null : typeof value === "string" ? trim(value) || null : false;
}
export function containsSensitiveInformation(value: string | null): boolean {
  if (!value) return false;
  if (/(?:^|[^A-Za-z0-9_])(?:Bearer\s+[A-Za-z0-9._~+/=-]{12,}|eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}|(?:sk_live_|sk_test_|rk_live_|rk_test_|sb_secret_|whsec_)[A-Za-z0-9_-]{8,})/i.test(value) ||
    /(?:password|passwd|passcode|otp|api[ _-]?key|access[ _-]?token|refresh[ _-]?token|cvv|cvc|密码|密碼|验证码|驗證碼|安全码|安全碼)\s*[:=：]\s*\S+/i.test(value)) return true;
  // A digit run inside a SHA/reference is not a standalone card candidate.
  for (const candidate of value.matchAll(/(?<![A-Za-z0-9-])(?:[0-9][ -]?){12,18}[0-9](?![A-Za-z0-9-])/g)) {
    const digits = candidate[0].replace(/[^0-9]/g, "");
    let sum = 0, double = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let digit = Number(digits[i]);
      if (double) { digit *= 2; if (digit > 9) digit -= 9; }
      sum += digit; double = !double;
    }
    if (sum % 10 === 0 && !/^0+$/.test(digits)) return true;
  }
  return false;
}
export function validQuestionSnapshot(s: unknown): s is Shape {
 if (!shape(s) || !keys(s,["prompt","options","limit_seconds","selected_index","revealed_index"])) return false;
 const safe=(v:unknown,limit:number):boolean=>typeof v==="string" && v.trim().length>0 &&
   [...v].length<=limit && !/[\uD800-\uDFFF]/u.test(v) && !/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(v) && !containsSensitiveInformation(v) && !EVIDENCE_EMAIL.test(v);
 if (!safe(s.prompt,1000) || !Array.isArray(s.options) || s.options.length<2 || s.options.length>16 || !Array.from(s.options).every(v=>safe(v,160))) return false;
 if (s.limit_seconds!==undefined && !integer(s.limit_seconds,1,300)) return false;
 for(const k of ["selected_index","revealed_index"]) if(s[k]!==undefined && !integer(s[k],0,s.options.length-1)) return false;
 // The client and storage limit include spaces after object colons,
 // object commas and array commas in PostgreSQL jsonb text.
 const spaces=2*Object.keys(s).length-1+s.options.length-1;
 return new TextEncoder().encode(JSON.stringify(s)).length+spaces<=12000;
}
type Validation = { action: FeedbackAction; payload: Shape } | { error: "invalid_request" | "sensitive_information" };
export function validateFeedbackRequest(raw: unknown): Validation {
  const invalid = { error: "invalid_request" } as const;
  if (!shape(raw)) return invalid;
  if (raw.action === "submit") {
    if (!keys(raw, ["action", "request_id", "topic", "question_id", "locale", "mode", "platform", "version", "message", "reply_email", "question_snapshot"]) ||
      typeof raw.request_id !== "string" || !UUID.test(raw.request_id) || typeof raw.topic !== "string" || !TOPICS.includes(raw.topic as typeof TOPICS[number]) ||
      typeof raw.locale !== "string" || !LANGUAGES.includes(raw.locale as typeof LANGUAGES[number]) ||
      typeof raw.mode !== "string" || !/^[a-z][a-z0-9_-]{0,39}$/.test(raw.mode) ||
      !["web", "android", "ios"].includes(String(raw.platform)) || typeof raw.platform !== "string" ||
      typeof raw.version !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._+-]{0,31}$/.test(raw.version)) return invalid;
    const question = optional(raw.question_id), message = optional(raw.message), email = optional(raw.reply_email);
    if (question === false || message === false || email === false || (QUESTION_TOPICS.has(raw.topic) && !question) ||
      (question !== null && !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(question)) ||
      (message !== null && ([...message].length > 1500 || /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(message) || /[\uD800-\uDFFF]/u.test(message))) ||
      (email !== null && (email.length > 254 || !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(email)))) return invalid;
    if (raw.question_snapshot !== undefined && (!question || !PUBLIC_EVIDENCE_MODES.has(raw.mode) || !EVIDENCE_TOPICS.has(raw.topic) || !validQuestionSnapshot(raw.question_snapshot))) return invalid;
    if ([question, message, email, raw.mode, raw.version].some(containsSensitiveInformation)) return { error: "sensitive_information" };
    return { action: "submit", payload: { request_id: raw.request_id.toLowerCase(), topic: raw.topic, question_id: question,
      locale: raw.locale, mode: raw.mode, platform: raw.platform, version: raw.version, message, reply_email: email, ...(raw.question_snapshot===undefined?{}:{question_snapshot:raw.question_snapshot}) } };
  }
  if (raw.action === "admin_list") {
    const limit = raw.limit === undefined ? 20 : raw.limit, offset = raw.offset === undefined ? 0 : raw.offset;
    if (!keys(raw, ["action", "limit", "offset", "status", "topic"]) || !integer(limit, 1, 20) || !integer(offset, 0, 10000) ||
      (raw.status !== undefined && (typeof raw.status !== "string" || !STATUS.includes(raw.status))) ||
      (raw.topic !== undefined && (typeof raw.topic !== "string" || !TOPICS.includes(raw.topic as typeof TOPICS[number])))) return invalid;
    return { action: "admin_list", payload: { limit, offset, ...(raw.status === undefined ? {} : { status: raw.status }), ...(raw.topic === undefined ? {} : { topic: raw.topic }) } };
  }
  if (raw.action === "admin_get" || raw.action === "admin_set_status") {
    const allowed = raw.action === "admin_get" ? ["action", "ticket_reference"] : ["action", "ticket_reference", "status", "expected_updated_at"];
    if (!keys(raw, allowed) || typeof raw.ticket_reference !== "string" || !REFERENCE.test(raw.ticket_reference)) return invalid;
    if (raw.action === "admin_get") return { action: "admin_get", payload: { ticket_reference: raw.ticket_reference } };
    if (typeof raw.status !== "string" || !STATUS.includes(raw.status) || !time(raw.expected_updated_at)) return invalid;
    return { action: "admin_set_status", payload: { ticket_reference: raw.ticket_reference, status: raw.status, expected_updated_at: raw.expected_updated_at } };
  }
  return invalid;
}
function headers(origin: string): HeadersInit {
  return { "Content-Type": "application/json", "Cache-Control": "private, no-store", Pragma: "no-cache", Vary: "Origin",
    "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info", "Access-Control-Allow-Methods": "POST,OPTIONS" };
}
function reply(origin: string, status: number, data: Shape, retry?: number): Response {
  const resultHeaders = new Headers(headers(origin));
  if (retry !== undefined) resultHeaders.set("Retry-After", String(retry));
  return Response.json(data, { status, headers: resultHeaders });
}
const failure = (origin: string, status: number, error: string) => reply(origin, status, { ok: false, error });
async function readBody(req: Request): Promise<unknown> {
  const length = req.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BODY)) throw Error("body_too_large");
  if (!/^application\/json(?:\s*;.*)?$/i.test(req.headers.get("content-type") ?? "") || !req.body) throw Error("invalid_request");
  const reader = req.body.getReader(), chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY) { await reader.cancel(); throw Error("body_too_large"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  if (length !== null && Number(length) !== size) throw Error("invalid_request");
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}
// Project successful responses to the documented fields. No raw RPC payload,
// database diagnostics, Auth identity or unexpected field reaches a browser.
function ticket(raw: unknown, detail: boolean): Shape | null {
  if (!shape(raw) || typeof raw.ticket_reference !== "string" || !REFERENCE.test(raw.ticket_reference) ||
    typeof raw.topic !== "string" || !TOPICS.includes(raw.topic as typeof TOPICS[number]) ||
    typeof raw.locale !== "string" || !LANGUAGES.includes(raw.locale as typeof LANGUAGES[number]) ||
    (raw.question_id !== null && (typeof raw.question_id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(raw.question_id))) ||
    typeof raw.mode !== "string" || !/^[a-z][a-z0-9_-]{0,39}$/.test(raw.mode) ||
    typeof raw.platform !== "string" || !["web", "android", "ios"].includes(raw.platform) ||
    typeof raw.version !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._+-]{0,31}$/.test(raw.version) ||
    typeof raw.verified_account !== "boolean" || typeof raw.status !== "string" || !STATUS.includes(raw.status) ||
    !time(raw.received_at) || !time(raw.updated_at)) return null;
  const result: Shape = {};
  for (const key of ["ticket_reference", "topic", "question_id", "locale", "mode", "platform", "version", "verified_account", "status", "received_at", "updated_at"]) result[key] = raw[key];
  if (detail) {
    if ((raw.message !== null && (typeof raw.message !== "string" || [...raw.message].length > 1500)) ||
      (raw.reply_email !== null && (typeof raw.reply_email !== "string" || raw.reply_email.length > 254))) return null;
    result.message = raw.message; result.reply_email = raw.reply_email;
    if (raw.question_snapshot !== undefined) {
      if (!raw.question_id || !PUBLIC_EVIDENCE_MODES.has(raw.mode) || !EVIDENCE_TOPICS.has(raw.topic) ||
          !validQuestionSnapshot(raw.question_snapshot)) return null;
      result.question_snapshot = raw.question_snapshot;
    }
  } else {
    if (typeof raw.has_message !== "boolean" || typeof raw.has_reply_email !== "boolean") return null;
    result.has_message = raw.has_message; result.has_reply_email = raw.has_reply_email;
  }
  return result;
}
function success(action: FeedbackAction, result: Shape): Shape | null {
  if (action === "submit") {
    if (typeof result.ticket_reference !== "string" || !REFERENCE.test(result.ticket_reference) || !time(result.received_at) || typeof result.duplicate !== "boolean") return null;
    return { ok: true, ticket_reference: result.ticket_reference, received_at: result.received_at, duplicate: result.duplicate };
  }
  if (action === "admin_list") {
    if (!Array.isArray(result.items) || result.items.length > 20 || typeof result.has_more !== "boolean") return null;
    const items = result.items.map(value => ticket(value, false));
    return items.every(Boolean) ? { ok: true, items, has_more: result.has_more } : null;
  }
  if (action === "admin_get") { const value = ticket(result.ticket, true); return value ? { ok: true, ticket: value } : null; }
  if (typeof result.ticket_reference !== "string" || !REFERENCE.test(result.ticket_reference) || typeof result.status !== "string" || !STATUS.includes(result.status) || !time(result.updated_at)) return null;
  return { ok: true, ticket_reference: result.ticket_reference, status: result.status, updated_at: result.updated_at };
}
export async function handleFeedbackRequest(req: Request, deps: FeedbackDependencies): Promise<Response> {
  const origin = req.headers.get("origin") ?? "";
  if (!ORIGINS.has(origin)) return failure("null", 403, "invalid_origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
  if (req.method !== "POST") return failure(origin, 405, "method_not_allowed");
  let parsed: Validation;
  try { parsed = validateFeedbackRequest(await readBody(req)); }
  catch (error) { return failure(origin, error instanceof Error && error.message === "body_too_large" ? 413 : 400, "invalid_request"); }
  if ("error" in parsed) return failure(origin, 400, parsed.error);
  try {
    let user: VerifiedAccount | null = null;
    if (req.headers.has("authorization")) {
      const auth = req.headers.get("authorization") ?? "", token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      if (token.length < 15 || token.length > 8192 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return failure(origin, 401, "invalid_session");
      user = await deps.verifyUser(token);
      if (!user || !UUID.test(user.id) || user.role !== "authenticated" || user.is_anonymous !== false || !user.email_confirmed_at) return failure(origin, 401, "invalid_session");
    }
    if (parsed.action.startsWith("admin_") && (!user || user.app_metadata?.premium_editor !== true)) return failure(origin, 403, "admin_required");
    const result = await deps.executeRpc(user?.id ?? null, parsed.action, parsed.payload);
    if (result.ok !== true) {
      const error = ["invalid_request", "sensitive_information", "invalid_session", "request_conflict", "rate_limited", "admin_required", "ticket_not_found", "status_conflict"].includes(String(result.error)) ? String(result.error) : "service_unavailable";
      const status = error === "invalid_session" ? 401 : error === "admin_required" ? 403 : error === "ticket_not_found" ? 404 :
        ["request_conflict", "status_conflict"].includes(error) ? 409 : error === "rate_limited" ? 429 : error === "service_unavailable" ? 503 : 400;
      const retry = error === "rate_limited" && integer(result.retry_after_seconds, 1, 86400) ? result.retry_after_seconds : error === "rate_limited" ? 3600 : undefined;
      return reply(origin, status, { ok: false, error, ...(retry === undefined ? {} : { retry_after_seconds: retry }) }, retry);
    }
    const data = success(parsed.action, result);
    return data ? reply(origin, 200, data) : failure(origin, 503, "service_unavailable");
  } catch { return failure(origin, 503, "service_unavailable"); }
}
