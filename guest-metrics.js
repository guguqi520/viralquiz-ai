/* Guest practice uses only the site's existing opt-in GA4 controller.
   No loader, cookies, user IDs, outbox, network fallback or answer data. */
(function (root, doc) {
  'use strict';
  const installed = Symbol.for('VQ.guestMetrics');
  if (doc[installed]) return;
  doc[installed] = true;
  const host = '[data-guest-practice]';
  const property = 'G-ZJREHXG7MD';
  const consent = 'vq_ga4_consent_v1';
  const notices = {
    en: 'With your analytics consent, Google Analytics counts practice starts and finishes. We send no answers or scores.',
    'zh-CN': '同意网站统计后，Google Analytics 可统计试玩开始和完成次数。我们不会发送答案或分数。',
    'zh-TW': '同意網站統計後，Google Analytics 可統計試玩開始及完成次數。我們不會傳送答案或分數。',
    es: 'Con tu permiso, Google Analytics cuenta las partidas de práctica iniciadas y terminadas. No enviamos respuestas ni puntuaciones.',
    'pt-BR': 'Com sua permissão, o Google Analytics conta os treinos iniciados e concluídos. Não enviamos respostas nem pontuações.',
    fr: 'Avec votre accord, Google Analytics compte les entraînements commencés et terminés. Nous ne transmettons ni réponses ni scores.',
    de: 'Mit deiner Zustimmung zählt Google Analytics begonnene und beendete Übungsrunden. Wir senden keine Antworten oder Punktzahlen.',
    ja: '同意した場合のみ、Google Analytics で練習の開始と完了を集計します。解答や得点は送信しません。',
    ko: '동의하시면 Google Analytics에서 연습 시작 및 완료 횟수를 집계합니다. 답변과 점수는 보내지 않습니다.',
    id: 'Dengan persetujuan Anda, Google Analytics menghitung latihan yang dimulai dan diselesaikan. Kami tidak mengirim jawaban atau skor.'
  };
  function disclose() {
    const locale = doc.documentElement.lang;
    const copy = Object.hasOwn(notices, locale) ? notices[locale] : notices.en;
    doc.querySelectorAll(host).forEach(section => {
      let note = section.nextElementSibling;
      if (!note?.hasAttribute('data-practice-notice')) {
        note = doc.createElement('small');
        note.setAttribute('data-practice-notice', '');
        note.style.cssText = 'display:block;max-width:68ch;margin:8px auto 16px;padding:0 12px;text-align:center;font:inherit;font-size:.82rem;line-height:1.5;overflow-wrap:anywhere;opacity:.84';
        section.after(note);
      }
      if (note.textContent !== copy) note.textContent = copy;
    });
  }
  const pages = ['/', '/index.html', '/free-library.html'];
  function clean(url) {
    if (url.username || url.password) return false;
    for (const [key, value] of url.searchParams) {
      if (key !== 'lang' || !(value === 'system' || Object.hasOwn(notices, value))) return false;
    }
    return ['', '#app', '#games', '#think-games', '#react-games', '#share-games'].includes(url.hash)
      || (pages.includes(url.pathname) && url.hash === '#practice');
  }
  function allowed() {
    const nav = root.navigator;
    if (root.location.origin !== 'https://playviralquiz.com' || !pages.includes(root.location.pathname)
        || doc.visibilityState !== 'visible' || nav.webdriver || nav.globalPrivacyControl
        || nav.doNotTrack === '1' || root.doNotTrack === '1'
        || (root.Capacitor && root.Capacitor.getPlatform?.() !== 'web')
        || root.VQNativeSession || !root.sessionStorage || 'viralquiz_auth_tab_session' in root.sessionStorage
        || root['ga-disable-' + property] !== false || typeof root.gtag !== 'function'
        || root.localStorage.getItem(consent) !== 'allow' || !clean(new URL(root.location.href))) return false;
    if (doc.referrer) {
      const ref = new URL(doc.referrer);
      if (!clean(ref) || !['http:', 'https:'].includes(ref.protocol)) return false;
      if (ref.origin === root.location.origin && ref.pathname !== '/' &&
          !/^\/(?:index|free-library|premium-library|premium-curriculum|daily-journey|plans|community|about|contact|privacy|sponsor|puzzle-guide|field-guide)\.html$/.test(ref.pathname)) return false;
    }
    return true;
  }

  // Only synchronous stage notifications from a real button activation count.
  // A browser also dispatches trusted click events for keyboard activation.
  let activation = null;
  // A player can alternate between sets. Keep pairings in memory only.
  const started = new Set();
  doc.addEventListener('click', event => {
    activation = event.isTrusted && event.target?.closest?.(host) ? event : null;
    if (activation) root.setTimeout(() => { if (activation === event) activation = null; }, 0);
  }, true);
  doc.addEventListener('vq:practice', event => {
    if (!activation?.eventPhase) return;
    const stage = event.detail?.stage;
    if (stage !== 'start' && stage !== 'complete') return;
    activation = null;
    const round = event.detail?.round ?? 0;
    if(!Number.isSafeInteger(round)||round<0)return;
    const hadStart=started.delete(round);
    try {
      if ((stage === 'complete' && !hadStart) || !allowed()) return;
      root.gtag('event', stage === 'start' ? 'guest_practice_start' : 'guest_practice_complete', {
        send_to: property, page_title: 'ViralQuiz', page_referrer: '',
        page_location: root.location.origin + (root.location.pathname === '/' ? '/index.html' : root.location.pathname)
      });
      if(stage==='start')started.add(round);
    } catch { /* A blocked store or analytics controller never interrupts play. */ }
  });
  root.addEventListener('storage', e => { if (!e.key || e.key === consent) started.clear(); });
  root.addEventListener('pagehide', () => { started.clear(); activation = null; });
  if (doc.documentElement && root.MutationObserver) {
    const observer = new root.MutationObserver(disclose);
    observer.observe(doc.documentElement, {subtree:true, childList:true, attributes:true, attributeFilter:['lang']});
  }
  disclose();
})(window, document);
