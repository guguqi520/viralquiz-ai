"use strict";
/**
 * Dedicated 3-day general-audience Stripe TEST Checkout control.
 * Exactly one attempt per tab. Never use this client as an access authority.
 * All monetization permissions are enforced independently by Supabase.
 */
(() => {
  const API = "https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/general-billing-test-checkout";
  const PUBLISHABLE = "sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
  const AUTH_SESSION = "viralquiz_auth_tab_session";
  const ONE_SHOT = "viralquiz_general_three_day_checkout_attempted_v1";
  const PLAN = "general_pass_3d";
  const preflight = document.getElementById("three-day-test-preflight");
  const start = document.getElementById("three-day-test-start");
  const notice = document.getElementById("three-day-test-result");
  if (!preflight || !start || !notice) return;

  let verified = false;
  start.disabled = true;

  function accessToken() {
    try {
      const stored = JSON.parse(sessionStorage.getItem(AUTH_SESSION) || "null");
      const token = stored?.token;
      return typeof token === "string" && token.length < 8192 &&
        token.split(".").length === 3 ? token : null;
    } catch {
      return null;
    }
  }

  function hasAttempted() {
    try { return sessionStorage.getItem(ONE_SHOT) !== null; }
    catch { return true; }
  }

  async function resolveFreshToken() {
    // Resolve/refresh authentication before reserving the one-shot marker.
    // Only a real Checkout network attempt may consume that browser marker.
    const token = typeof currentSessionToken === "function"
      ? await currentSessionToken() : accessToken();
    if (!token) throw Error("请在同一个浏览器标签页登录指定测试账户。");
    return token;
  }

  async function requestTestCheckout(action, verifiedToken = null) {
    // The one-shot path passes a token resolved BEFORE setting ONE_SHOT.
    // Preflight obtains its token here, and never creates a Checkout.
    const token = verifiedToken ?? await resolveFreshToken();
    // Never send a missing or malformed JWT even when a caller supplies one.
    if (typeof token !== "string" || token.length > 8192 ||
        token.split(".").length !== 3)
      throw Error("登录令牌无效，请重新登录并执行预检。");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    try {
      const res = await fetch(API, {
        method: "POST",
        headers: {
          "apikey": PUBLISHABLE,
          "Authorization": "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action, plan_id: PLAN }),
        cache: "no-store",
        referrerPolicy: "no-referrer",
        signal: controller.signal,
      });
      const response = await res.json().catch(() => null);
      return { code: res.status, ok: res.ok, payload: response };
    } finally {
      clearTimeout(timeout);
    }
  }

  function validPreflight(result) {
    const p = result?.payload;
    return result.ok === true && p?.ok === true &&
      p.preflightPassed === true && p.planId === PLAN &&
      p.testMode === true && p.checkoutEnabled === true &&
      p.checkoutCreated === false && p.paymentCompleted === false &&
      p.entitlementGranted === false && p.adultAccess === false;
  }

  function checkoutUrl(response) {
    if (!response || typeof response !== "object" ||
        response.ok !== true || response.checkoutCreated !== true ||
        response.testMode !== true || response.planId !== PLAN ||
        response.paymentCompleted !== false ||
        response.entitlementGranted !== false ||
        response.adultAccess !== false ||
        typeof response.checkoutUrl !== "string") return null;
    try {
      const url = new URL(response.checkoutUrl);
      if (url.protocol !== "https:" || url.hostname !== "checkout.stripe.com" ||
          url.username !== "" || url.password !== "") return null;
      return url.href;
    } catch {
      return null;
    }
  }

  if (hasAttempted()) {
    notice.textContent = "此标签页已发起过一次测试 Checkout 请求。为了避免重复订单，请不要再次请求，改为检查 Stripe TEST 和 Supabase 订单记录。";
  }

  preflight.addEventListener("click", async () => {
    verified = false;
    start.disabled = true;
    notice.textContent = "正在核对 3 天通行证、已绑定测试客户和 Checkout 开关……";
    preflight.disabled = true;
    try {
      const result = await requestTestCheckout("checkout_preflight");
      if (!validPreflight(result)) {
        notice.textContent = result?.payload?.checkoutEnabled === false ?
          "预检完成，但 Sandbox Checkout 开关尚未启用；不会创建订单。" :
          "未通过受控测试付款预检（HTTP " + result.code +
          "）。请不要尝试绕过权限，也不要使用真实银行卡。";
        return;
      }
      if (hasAttempted()) {
        notice.textContent = "预检通过，但本标签页已有一次 Checkout 尝试。不要再创建订单。";
        return;
      }
      verified = true;
      start.disabled = false;
      notice.textContent = "A$2.99 3 天通行证已通过只读预检。可单击下方按钮生成一次 Stripe TEST Checkout；不会授权付费课程。";
    } catch {
      notice.textContent = "测试预检未完成。请检查登录会话或 Supabase TEST 配置。未创建订单。";
    } finally {
      preflight.disabled = false;
    }
  });

  start.addEventListener("click", async () => {
    if (!verified || start.disabled || hasAttempted()) return;
    const approved = window.confirm(
      "确认仅为当前登录账户创建一个 A$2.99 Stripe Sandbox 测试付款会话？\n" +
      "这不是实际扣款。只允许发送一次请求，失败后也不要重复点击。"
    );
    if (!approved) return;
    verified = false;
    start.disabled = true;
    preflight.disabled = true;

    // A failed local JWT refresh is NOT a Checkout attempt. Do not consume
    // ONE_SHOT until authentication has succeeded (no Stripe request yet).
    let token;
    try { token = await resolveFreshToken(); }
    catch {
      notice.textContent = "登录会话已失效，未发送付款请求。请重新登录后再次运行预检。";
      preflight.disabled = false;
      return;
    }
    if (hasAttempted()) {
      notice.textContent = "本标签页已有一次 Checkout 尝试。不要重复创建订单。";
      preflight.disabled = false;
      return;
    }

    // Persist BEFORE the network request: even a lost response cannot cause
    // a duplicate attempt after a reload. DB reservation is a second guard.
    try { sessionStorage.setItem(ONE_SHOT, "attempted"); }
    catch {
      notice.textContent = "浏览器不允许保存一次性请求标记，已阻止测试下单。";
      preflight.disabled = false;
      return;
    }

    notice.textContent = "正在创建一次性的 Stripe TEST Checkout；不要关闭或重复请求……";
    try {
      const response = await requestTestCheckout("start_test_checkout", token);
      const url = response.ok ? checkoutUrl(response.payload) : null;
      if (!url) {
        notice.textContent = "TEST Checkout 未能确认创建（HTTP " + response.code +
          "）。服务器可能已经预留了订单。请勿重试，先检查 Supabase/Stripe TEST 记录。";
        return;
      }
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.referrerPolicy = "no-referrer";
      link.textContent = "打开 Stripe Sandbox 付款页面";
      notice.replaceChildren(
        document.createTextNode("已生成一次 Stripe TEST Checkout。仅使用 Stripe 官方测试卡，不要输入真实银行卡。"),
        document.createTextNode(" "),
        link,
        document.createTextNode("。支付完成后仍不会自动解锁 Premium 或 18+。")
      );
    } catch {
      notice.textContent = "Stripe TEST 创建请求未确认，可能存在已预留会话。不要重复点击或刷新后再下单；先核对后台记录。";
    } finally {
      preflight.disabled = false;
    }
  });
})();
