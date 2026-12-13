/* Fresh email verification followed by an authenticated, user-submitted password
 * change. No saved session, URL credential, administrator key or automatic retry. */
(() => {
  "use strict";
  const API = "https://trfnodkchvztuomvvtkm.supabase.co/auth/v1";
  const PUB = "sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
  const WINDOW = 600000, COOLDOWN = 60000, TIMEOUT = 12000;
  const $ = id => document.getElementById(id);
  const t = (key, values) => window.VQLocale.message("password." + key, values);
  // A sleeping OS may pause performance.now(). Keep any forward wall-clock
  // adjustment as an offset, so a later rollback cannot stall a new window.
  let clockOffset = Date.now() - performance.now();
  const now = () => {
    const monotonic = performance.now();
    clockOffset = Math.max(clockOffset, Date.now() - monotonic);
    return monotonic + clockOffset;
  };
  let stage = "request", email = "", token = "", userId = "";
  let otpUntil = 0, sessionUntil = 0, sendAfter = 0, blockedUntil = 0, attempts = 0;
  let generation = 0, suspended = false, busy = false, operation = "", ticker;
  let statusKey = "", statusValues, returnStatus = "";
  const pending = new Set();
  const current = serial => !suspended && generation === serial;
  const failure = (kind, status = 0, retry = COOLDOWN) => Object.assign(new Error(kind), {kind, status, retry});
  const normalizedEmail = value => typeof value === "string" ? value.trim().toLowerCase() : "";

  function message(key, values) {
    statusKey = key; statusValues = values;
    $("reset-status").textContent = key ? t(key, values) : "";
  }
  function clearFields() {
    for (const id of ["reset-code", "reset-new-password", "reset-confirm-password"]) $(id).value = "";
  }
  function clearIdentity() {
    token = ""; userId = ""; email = ""; otpUntil = 0; sessionUntil = 0; attempts = 0;
    clearFields();
    $("reset-email").value = "";
    $("reset-verified-email").textContent = "";
  }
  function invalidate(key = "restarted") {
    generation++;
    for (const control of pending) control.abort();
    pending.clear();
    clearIdentity(); busy = false; operation = ""; stage = "request";
    for (const id of ["reset-email", "reset-code", "reset-new-password", "reset-confirm-password"]) $(id).setCustomValidity("");
    message(key); render();
  }
  function render() {
    $("reset-request").hidden = suspended || stage !== "request";
    $("reset-verify").hidden = suspended || stage !== "verify";
    $("reset-password-form").hidden = suspended || stage !== "password";
    $("reset-complete").hidden = suspended || stage !== "complete";
    $("reset-send").disabled = suspended || busy || stage !== "request" || now() < sendAfter;
    $("reset-confirm-code").disabled = suspended || busy || stage !== "verify" || now() < blockedUntil;
    $("reset-resend").disabled = suspended || busy || stage !== "verify" || now() < sendAfter;
    $("reset-change-email").disabled = suspended || stage !== "verify";
    $("reset-save").disabled = suspended || busy || stage !== "password" || now() < blockedUntil;
    $("reset-cancel").disabled = suspended || stage !== "password" || operation === "save";
    $("reset-email").disabled = suspended || busy || stage !== "request";
    $("reset-code").disabled = suspended || busy || stage !== "verify";
    $("reset-new-password").disabled = suspended || busy || stage !== "password";
    $("reset-confirm-password").disabled = suspended || busy || stage !== "password";
    const seconds = Math.max(0, Math.ceil((sendAfter - now()) / 1000));
    $("reset-resend").textContent = seconds ? t("resendIn", {seconds}) : t("resendButton");
    $("reset-status").textContent = statusKey ? t(statusKey, statusValues) : "";
  }
  function tick() {
    if (suspended) return;
    if (stage === "verify" && otpUntil && now() >= otpUntil) { invalidate("expired"); return; }
    if (stage === "password" && sessionUntil && now() >= sessionUntil) {
      invalidate(operation === "save" ? "saveUncertain" : "expired"); return;
    }
    render();
  }
  function startOperation(name, key) {
    busy = true; operation = name; message(key); render();
    return generation;
  }
  function finishOperation(serial) {
    if (current(serial)) { busy = false; operation = ""; render(); }
  }
  async function request(path, method, body, bearer, serial) {
    if (!current(serial)) throw failure("stale");
    const control = new AbortController(); pending.add(control);
    const timer = setTimeout(() => control.abort(), TIMEOUT);
    try {
      let response;
      try {
        response = await fetch(API + path, {
          method, cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: control.signal,
          headers: {apikey: PUB, "Content-Type": "application/json", ...(bearer ? {Authorization: "Bearer " + bearer} : {})},
          ...(body === null ? {} : {body: JSON.stringify(body)})
        });
      } catch { throw failure(current(serial) ? "uncertain" : "stale"); }
      let data;
      try { data = await response.json(); } catch { data = null; }
      if (!current(serial)) throw failure("stale");
      if (control.signal.aborted) throw failure("uncertain");
      if (!response.ok) {
        const retrySeconds = Number(response.headers?.get?.("retry-after"));
        const retry = Number.isFinite(retrySeconds) && retrySeconds > 0 ? Math.min(3600000, Math.max(COOLDOWN, retrySeconds * 1000)) : COOLDOWN;
        throw failure(response.status >= 400 && response.status < 500 ? "rejected" : "uncertain", response.status, retry);
      }
      return data;
    } finally { clearTimeout(timer); pending.delete(control); }
  }
  function confirmedUser(user, expectedEmail, expectedId) {
    return user && typeof user.id === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(user.id) &&
      (!expectedId || user.id === expectedId) && user.role === "authenticated" && user.is_anonymous === false &&
      typeof user.email_confirmed_at === "string" && user.email_confirmed_at.length > 0 && normalizedEmail(user.email) === expectedEmail;
  }
  function rate(error) {
    if (error.status !== 429) return false;
    blockedUntil = Math.max(blockedUntil, now() + error.retry);
    sendAfter = Math.max(sendAfter, blockedUntil); message("rateLimited"); return true;
  }

  async function sendCode(resend = false) {
    if (suspended || busy || now() < sendAfter || stage !== (resend ? "verify" : "request")) return;
    const chosen = resend ? email : normalizedEmail($("reset-email").value);
    if (!chosen || chosen.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(chosen) || (!resend && !$("reset-request").reportValidity())) {
      message("emailInvalid"); return;
    }
    generation++; token = ""; userId = ""; sessionUntil = 0; attempts = 0; clearFields();
    email = chosen; otpUntil = now() + WINDOW; sendAfter = now() + COOLDOWN;
    const serial = startOperation("request", "requesting");
    try {
      await request("/otp", "POST", {email: chosen, create_user: false}, null, serial);
      if (!current(serial)) return;
      if (now() >= otpUntil) { invalidate("expired"); return; }
      stage = "verify"; message("requestAccepted");
    } catch (error) {
      if (!current(serial)) return;
      if (!rate(error)) {
        if (error.kind === "uncertain") { stage = "verify"; message("requestUncertain"); }
        else { stage = "request"; otpUntil = 0; message("requestFailed"); }
      }
    } finally { finishOperation(serial); }
  }
  async function verifyCode() {
    if (suspended || busy || stage !== "verify" || now() < blockedUntil) return;
    if (!otpUntil || now() >= otpUntil) { invalidate("expired"); return; }
    const code = $("reset-code").value.trim(); $("reset-code").value = "";
    if (!/^[0-9]{6}$/.test(code)) { message("codeInvalid"); return; }
    if (attempts >= 5) { invalidate("verifyFailed"); return; }
    attempts++;
    const expectedEmail = email, serial = startOperation("verify", "verifying");
    let candidate = "";
    try {
      const data = await request("/verify", "POST", {email: expectedEmail, token: code, type: "email"}, null, serial);
      if (!current(serial)) return;
      if (now() >= otpUntil) { invalidate("expired"); return; }
      if (!confirmedUser(data?.user, expectedEmail) || typeof data?.access_token !== "string" || data.access_token.length < 16 || data.access_token.length > 16384) {
        invalidate("identityMismatch"); return;
      }
      candidate = data.access_token;
      const user = await request("/user", "GET", null, candidate, serial);
      if (!current(serial)) return;
      if (now() >= otpUntil) { invalidate("expired"); return; }
      if (!confirmedUser(user, expectedEmail, data.user.id)) { invalidate("identityMismatch"); return; }
      token = candidate; userId = user.id;
      const lifetime = Number(data.expires_in);
      sessionUntil = now() + Math.min(WINDOW, Number.isFinite(lifetime) && lifetime > 0 ? lifetime * 1000 : WINDOW);
      stage = "password"; $("reset-verified-email").textContent = expectedEmail; message("verified");
    } catch (error) {
      if (!current(serial)) return;
      if (error.kind === "uncertain" || candidate) invalidate("verifyUncertain");
      else if (!rate(error)) message("verifyFailed");
    } finally { candidate = ""; finishOperation(serial); }
  }
  async function clearExistingSession() {
    let cleared = true;
    try { window.sessionStorage.removeItem("viralquiz_auth_tab_session"); } catch { cleared = false; }
    try {
      // Recovery stays fresh-OTP-only: clear the vault without reading it or
      // importing ordinary account, billing or player runtimes onto this page.
      if(window.Capacitor?.getPlatform?.()==="android"&&window.Capacitor?.isNativePlatform?.()){
        const plugin=window.Capacitor.registerPlugin?.("ViralQuizSession")||window.Capacitor.Plugins?.ViralQuizSession;
        if(!plugin?.clear)return false;
        await plugin.clear();
      }
      return cleared;
    }
    catch { return false; }
  }
  async function savePassword() {
    if (suspended || busy || stage !== "password" || now() < blockedUntil) return;
    if (!token || !userId || now() >= sessionUntil) { invalidate("expired"); return; }
    let password = $("reset-new-password").value;
    const matches = password === $("reset-confirm-password").value;
    $("reset-new-password").value = ""; $("reset-confirm-password").value = "";
    if (password.length < 12 || password.length > 1024) { password = ""; message("passwordRules"); return; }
    if (!matches) { password = ""; message("passwordMismatch"); return; }
    const access = token, expectedEmail = email, expectedId = userId, serial = startOperation("save", "saving");
    let changed = false, cleared = false;
    try {
      const saving = request("/user", "PUT", {password}, access, serial); password = "";
      const user = await saving;
      if (!current(serial)) return;
      if (now() >= sessionUntil) { invalidate("saveUncertain"); return; }
      if (!confirmedUser(user, expectedEmail, expectedId)) { invalidate("saveUncertain"); return; }
      changed = true; cleared = await clearExistingSession();
      if (!current(serial)) return;
      clearIdentity(); stage = "complete";
      operation = "logout"; message("signingOut"); render();
      await request("/logout?scope=global", "POST", null, access, serial);
      if (current(serial)) message(cleared ? "complete" : "completeSignoutUncertain");
    } catch (error) {
      if (!current(serial)) return;
      if (changed) message("completeSignoutUncertain");
      else if (error.kind === "uncertain") invalidate("saveUncertain");
      else if ([401, 403].includes(error.status)) invalidate("saveRejected");
      else if (!rate(error)) message("saveRejected");
    } finally { password = ""; finishOperation(serial); }
  }
  function start() {
    if (!$("reset-request")) return;
    // Localize a fresh page path so system mode survives without retaining any
    // query/hash credential. Cleanup still runs if the locale helper fails.
    let cleanUrl = "password-reset.html";
    try { cleanUrl = window.VQLocale?.withLocale(cleanUrl) || cleanUrl; } catch {}
    try { window.history.replaceState(null, "", cleanUrl); } catch {}
    const validation = {"reset-email": "emailInvalid", "reset-code": "codeInvalid", "reset-new-password": "passwordRules", "reset-confirm-password": "passwordMismatch"};
    for (const [id, key] of Object.entries(validation)) {
      $(id).addEventListener("input", () => $(id).setCustomValidity(""));
      $(id).addEventListener("invalid", () => $(id).setCustomValidity(t(key)));
    }
    $("reset-request").addEventListener("submit", event => { event.preventDefault(); void sendCode(); });
    $("reset-verify").addEventListener("submit", event => { event.preventDefault(); void verifyCode(); });
    $("reset-password-form").addEventListener("submit", event => { event.preventDefault(); void savePassword(); });
    $("reset-resend").addEventListener("click", () => { void sendCode(true); });
    $("reset-change-email").addEventListener("click", () => { if (!suspended && stage === "verify") invalidate(); });
    $("reset-cancel").addEventListener("click", () => { if (!suspended && stage === "password" && operation !== "save") invalidate(); });
    window.addEventListener("pagehide", () => {
      returnStatus = operation === "save" ? "saveUncertain" : operation === "logout" ? "completeSignoutUncertain" : "";
      suspended = true; clearInterval(ticker); invalidate("");
    });
    window.addEventListener("pageshow", event => {
      if (event.persisted) {
        suspended = false; clearInterval(ticker); invalidate(returnStatus || "restarted"); returnStatus = "";
        ticker = setInterval(tick, 1000);
      }
    });
    clearIdentity(); render(); ticker = setInterval(tick, 1000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, {once: true});
  else start();
})();
