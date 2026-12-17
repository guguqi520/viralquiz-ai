/* Optional, local-only cues. Never infer a grade from a score or an explanation. */
(function (win) {
  'use strict';
  const groups = ['.game-panel .answers', '#choices', '#options', '.vh-choices',
    '#training-options', '.lesson-check .answers', '.s-options'];
  const soundLabels = {
    en: 'Answer sounds', 'zh-CN': '答题音效', 'zh-TW': '答題音效',
    de: 'Antworttöne', fr: 'Sons du quiz', es: 'Sonidos del juego',
    'pt-BR': 'Sons do jogo', ja: '解答音', id: 'Suara kuis', ko: '퀴즈 효과음'
  };
  function label(locale) {
    return soundLabels[locale] || soundLabels[locale?.split('-')[0]] || soundLabels.en;
  }
  function grade(button) {
    if (!button?.disabled) return null;
    if (button.matches('.wrong,.incorrect,.vh-miss,.s-wrong')) return 'miss';
    if (button.matches('.correct,.vh-good,.s-right')) return 'right';
    return null;
  }
  if (!win) {
    if (typeof module !== 'undefined') module.exports = {label, grade, soundLabels};
    return;
  }
  const doc = win.document, Audio = win.AudioContext || win.webkitAudioContext;
  const key = 'vq.answerSounds.v1';
  const notes = {right: [523, 784], miss: [330, 294], award: [523, 659, 784, 1047]};
  let enabled = false, ctx, pending, last = -Infinity;
  try { enabled = win.sessionStorage.getItem(key) === '1'; } catch {}
  function unlock() {
    if (!enabled || !Audio) return;
    try {
      ctx ||= new Audio();
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch { /* Unsupported devices keep visual cues. */ }
  }
  function chime(kind) {
    if (!enabled || !ctx || doc.hidden || ctx.state !== 'running' ||
        win.speechSynthesis?.speaking || win.performance.now() - last < 210) return;
    try {
      last = win.performance.now();
      notes[kind].forEach((frequency, i) => {
        const at = ctx.currentTime + i * 0.082;
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(0.042, at + 0.009);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.onended = () => { osc.disconnect(); gain.disconnect(); };
        osc.start(at);
        osc.stop(at + 0.17);
      });
    } catch { /* Sound never blocks progression. */ }
  }
  function paint(button) {
    button.setAttribute('aria-pressed', String(enabled));
    const caption = label(win.VQLocale?.get?.() || doc.documentElement.lang);
    if (button.textContent !== caption) button.textContent = caption;
  }
  function toggle(event) {
    if (!event.isTrusted) return;
    enabled = !enabled;
    try { win.sessionStorage.setItem(key, enabled ? '1' : '0'); } catch {}
    if (enabled) unlock();
    else {
      pending = null;
      ctx?.close().catch(() => {});
      ctx = null;
    }
    doc.querySelectorAll('.vq-cues').forEach(paint);
  }
  function mount() {
    const groupsHere = doc.querySelectorAll(groups.join(',') + ',#courses #question');
    for (const group of groupsHere) {
      let button = group.nextElementSibling;
      if (!group.querySelector(group.id === 'question' ? 'button.option' : 'button')) {
        if (button?.matches('.vq-cues')) button.remove();
        continue;
      }
      if (!button?.matches('.vq-cues')) {
        button = doc.createElement('button');
        button.type = 'button';
        button.className = 'vq-cues secondary';
        button.addEventListener('click', toggle);
        group.after(button);
      }
      paint(button);
    }
  }
  // Capture the clicked position, not question content. Some games replace
  // the entire answer list, others wait for a verified server response.
  function click(event) {
    if (!event.isTrusted || !enabled) return;
    const button = event.target.closest?.('button');
    if (!button || button.disabled) return;
    unlock();
    const group = groups.find(selector => button.parentElement?.matches(selector));
    if (group) pending = {group, index: Array.from(button.parentElement.children).indexOf(button),
      until: win.performance.now() + 12000};
  }
  function inspect(records) {
    if (pending) {
      const {group, index, until} = pending;
      const outcome = grade(doc.querySelector(group)?.children[index]);
      if (outcome || win.performance.now() > until || !doc.querySelector(group)) pending = null;
      if (outcome && win.performance.now() <= until) chime(outcome);
    }
    if (records.some(record => record.attributeName === 'lang' ||
        (record.type === 'childList' && [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === 1)))) mount();
  }
  function start() {
    win.addEventListener('vq:round-cue', event => {
      const cue = event.detail;
      if (cue !== 'right' && cue !== 'miss') return;
      chime(cue);
      // Premium appends the verified message immediately after emitting the cue.
      Promise.resolve().then(() => {
        const message = doc.querySelector('#courses #feedback > p:not(.muted)');
        if (message) message.dataset.vqCue = cue;
      });
    });
    if (!Audio || !win.MutationObserver || !doc.body) return;
    mount();
    const observer = new win.MutationObserver(inspect);
    observer.observe(doc.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['class']});
    observer.observe(doc.documentElement, {attributes: true, attributeFilter: ['lang']});
    doc.addEventListener('click', click, true);
    win.addEventListener('vq:game-state', event => {
      if (event.detail?.type === 'finish' && event.detail.completed) chime('award');
    });
    win.addEventListener('vq:achievement', () => chime('award'));
    win.addEventListener('pagehide', () => {
      pending = null;
      ctx?.suspend().catch(() => {});
    });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start, {once:true});
  else start();
})(typeof window !== 'undefined' ? window : null);
