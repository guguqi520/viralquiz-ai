/* First-party page observations. Session-scoped, bounded and non-blocking.
 * No cookies, persistent visitor IDs, full URLs, query strings or location.
 */
(function (root) {
  "use strict";
  const ORIGINS = new Set(["https://playviralquiz.com", "https://guguqi520.github.io"]);
  const PAGES = new Set(["index.html", "free-library.html", "premium-library.html", "premium-curriculum.html", "daily-journey.html", "plans.html", "community.html", "about.html", "contact.html", "privacy.html", "sponsor.html"]);
  const API = "https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/admin-analytics";
  const PUB = "sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
  const KEY = "vq_traffic_tab_v1";
  const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
  function disabled() {
    return root.navigator?.webdriver === true || root.navigator?.globalPrivacyControl === true || root.navigator?.doNotTrack === "1" || root.doNotTrack === "1";
  }
  function sessionId() {
    try {
      const current = root.sessionStorage.getItem(KEY);
      if (UUID.test(current || "")) return current;
      const value = root.crypto.randomUUID();
      root.sessionStorage.setItem(KEY, value);
      return value;
    } catch { return null; }
  }
  function language() {
    let value;
    try { value = root.VQLocale?.get?.() || root.document.documentElement.lang || root.navigator.language; } catch { return "und"; }
    value = String(value || "und").toLowerCase();
    return /^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/.test(value) && value.length <= 12 ? value : "und";
  }
  function platform() {
    try { const value = root.Capacitor?.getPlatform?.(); return ["android", "ios"].includes(value) ? value : "web"; } catch { return "web"; }
  }
  function device() {
    try {
      if (root.navigator?.userAgentData?.mobile === true) return "mobile";
      if (root.matchMedia?.("(pointer: coarse)").matches) return root.matchMedia("(min-width: 768px)").matches ? "tablet" : "mobile";
      return "desktop";
    } catch { return "unknown"; }
  }
  function referrer() {
    try {
      if (!root.document.referrer) return "direct";
      const url = new URL(root.document.referrer);
      if (!["http:", "https:"].includes(url.protocol)) return "direct";
      if (url.origin === root.location.origin) return "internal";
      const host = url.hostname.toLowerCase();
      return host.length <= 120 && /^[a-z0-9.-]+$/.test(host) ? host : "other";
    } catch { return "direct"; }
  }
  function savedToken() {
    try {
      const value = root.VQNativeSession?.read?.() || JSON.parse(root.sessionStorage.getItem("viralquiz_auth_tab_session") || "null");
      return typeof value?.token === "string" && value.token.length < 8192 ? value.token : null;
    } catch { return null; }
  }
  function payload() {
    if (disabled() || !ORIGINS.has(root.location?.origin)) return null;
    const page = root.location.pathname === "/" ? "index.html" : root.location.pathname.split("/").pop();
    if (!PAGES.has(page)) return null;
    // Native builds need an explicit production-versus-test collection contract.
    // The first release instruments the hosted website only.
    if (platform() !== "web") return null;
    const session = sessionId();
    if (!session || !root.crypto?.randomUUID) return null;
    return {action:"traffic", event_id:root.crypto.randomUUID(), session_id:session, page, platform:platform(), language:language(), device:device(), referrer:referrer()};
  }
  async function send(body, token) {
    return root.fetch(API, {method:"POST", credentials:"omit", cache:"no-store", redirect:"error", referrerPolicy:"no-referrer",
      signal:AbortSignal.timeout(8000), headers:{apikey:PUB, "Content-Type":"application/json", ...(token ? {Authorization:"Bearer " + token} : {})}, body:JSON.stringify(body)});
  }
  async function observe() {
    try {
      if (root.document.visibilityState === "hidden") return;
      const body = payload();
      if (!body) return;
      const token = savedToken(), result = await send(body, token);
      // An expired optional sign-in must not turn a page visit into a login flow.
      // Reuse the event UUID, so a retry can never count this page twice.
      if (token && result.status === 401) await send(body, null);
    } catch { /* Observation failure never blocks loading, play or purchases. */ }
  }
  // GA4 is an independent, opt-in website-only feature. Missing script never blocks visits.
  try {
    if (root.location?.origin === "https://playviralquiz.com" && platform() === "web" && root.document?.head?.appendChild) {
      const ga = root.document.createElement("script"); ga.src = "/ga4-consent.js?v=1"; ga.async = true; root.document.head.appendChild(ga);
    }
  } catch { /* No tracking dependency on the optional script. */ }
  if (typeof module !== "undefined" && module.exports) module.exports = {payload, observe};
  if (!root.document?.addEventListener) return;
  if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", () => void observe(), {once:true});
  else void observe();
  root.addEventListener("pageshow", event => { if (event.persisted) void observe(); });
})(typeof window !== "undefined" ? window : globalThis);

