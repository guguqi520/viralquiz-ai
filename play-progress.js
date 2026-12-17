/* Presentation only. Daily rewards come from daily-habit status. The two
 * local counters describe homepage games and never affect account progress. */
(function (root) {
  'use strict';
  const days = [3, 7, 14, 30];
  const rows = {
    en: ['Next milestone', 'All four milestones earned', 'Earned', 'Goal', 'Home games on this device', 'First round', 'Perfect five', 'All three categories', 'day'],
    'zh-CN': ['下个里程碑', '已点亮全部四个里程碑', '已获得', '目标', '本设备 · 首页小游戏', '完成首局', '五题全对', '玩遍三类', '天'],
    'zh-TW': ['下個里程碑', '已點亮全部四個里程碑', '已獲得', '目標', '本裝置 · 首頁小遊戲', '完成首局', '五題全對', '玩遍三類', '天'],
    es: ['Próximo hito', 'Cuatro hitos logrados', 'Conseguido', 'Meta', 'Juegos de inicio en este dispositivo', 'Primera ronda', 'Cinco aciertos', 'Tres categorías', 'día'],
    'pt-BR': ['Próximo marco', 'Quatro marcos alcançados', 'Conquistado', 'Meta', 'Jogos da página inicial neste aparelho', 'Primeira rodada', 'Cinco acertos', 'Três categorias', 'dia'],
    ja: ['次の目標', '4つの目標をすべて達成', '達成済み', '目標', 'この端末のホームゲーム', '初プレイ完了', '5問全問正解', '3つのジャンルを制覇', '日'],
    de: ['Nächster Meilenstein', 'Alle vier Meilensteine erreicht', 'Erreicht', 'Ziel', 'Startseitenspiele auf diesem Gerät', 'Erste Runde', 'Fünf Richtige', 'Alle drei Kategorien', 'Tag'],
    fr: ['Prochaine étape', 'Les quatre étapes sont atteintes', 'Obtenu', 'Objectif', 'Jeux de l’accueil sur cet appareil', 'Première partie', 'Sans-faute', 'Les trois catégories', 'jour'],
    id: ['Target berikutnya', 'Keempat target tercapai', 'Tercapai', 'Target', 'Game beranda di perangkat ini', 'Ronde pertama', 'Lima jawaban benar', 'Ketiga kategori', 'hari'],
    ko: ['다음 목표', '목표 네 개 모두 달성', '달성', '목표', '이 기기의 홈 게임', '첫 게임 완료', '다섯 문제 모두 정답', '세 분야 모두 완료', '일']
  };
  const copy = () => {
    const code = root.VQLocale?.get?.() || 'en';
    const [next, all, earned, goal, local, first, perfect, trio, day] = rows[code] || rows.en;
    const daily = root.VQDailyHabitCopy?.[code] || root.VQDailyHabitCopy?.en;
    const separator = /^(zh-CN|zh-TW|ja|ko)$/.test(code) ? '' : ' ';
    const duration = n => String(n) + separator + (n === 1 ? day : daily.days);
    return {next, all, earned, goal, local, first, perfect, trio, daily, duration};
  };
  function node(tag, classname, label) {
    const part = root.document.createElement(tag);
    part.className = classname;
    if (label != null) part.textContent = label;
    return part;
  }
  const valid = value => Number.isSafeInteger(value) && value >= 0;
  function account(progress) {
    if (!valid(progress?.current) || !valid(progress.best) ||
        progress.best < progress.current || !Array.isArray(progress.achievements)) return null;
    const list = days.map(day => progress.achievements.find(item => item?.milestone === day));
    if (list.some(item => typeof item?.earned !== 'boolean')) return null;
    const earned = list.filter(item => item.earned).map(item => item.milestone);
    return {current: progress.current, best: progress.best, earned,
      next: days.find(day => !earned.includes(day)) || null};
  }
  function highlights({stats, freeQuest} = {}) {
    const awards = [];
    if (valid(stats?.played) && stats.played > 0) {
      awards.push('first');
      if (stats.best === 5) awards.push('perfect');
    }
    if (Array.isArray(freeQuest) && ['logic', 'trivia', 'visual'].every(id => freeQuest.includes(id))) awards.push('trio');
    return awards;
  }
  function milestones(model, strings) {
    const group = node('span', 'vq-run-medals');
    const row = node('span', 'vq-run-medal-row');
    const hint = node('small', 'vq-run-hint', strings.daily.milestones + ' · ' + strings.daily.days);
    hint.setAttribute('aria-hidden', 'true');
    group.append(hint, row);
    row.setAttribute('role', 'list');
    row.setAttribute('aria-label', strings.daily.milestones);
    for (const day of days) {
      const got = model?.earned.includes(day);
      const item = node('span', 'vq-run-medal', String(day));
      const label = (got ? strings.earned : strings.goal) + ' · ' + strings.duration(day);
      item.title = label;
      item.setAttribute('role', 'listitem');
      item.setAttribute('aria-label', label);
      if (got) item.classList.add('is-earned');
      if (day === model?.next) item.classList.add('is-next');
      row.append(item);
    }
    return group;
  }
  function meter(model, strings) {
    const box = node('span', 'vq-run-meter');
    if (!model.next) {
      box.append(node('span', 'vq-run-done', '✓ ' + strings.all));
      return box;
    }
    const label = strings.next + ' · ' + model.current + ' / ' + strings.duration(model.next);
    const bar = node('progress', 'vq-run-bar');
    bar.max = model.next;
    bar.value = Math.min(model.current, model.next);
    bar.setAttribute('aria-label', label);
    box.append(node('span', 'vq-run-label', label), bar);
    return box;
  }
  function draw(link, state) {
    if (!link?.isConnected) return;
    const strings = copy(), daily = strings.daily;
    const title = link.querySelector('strong');
    const detail = link.querySelector('small');
    const count = link.querySelector('[data-habit-count]');
    if (!daily || !title || !detail || !count) return;
    const model = state?.enrolled === true && state.age_eligible !== false ? account(state.progress) : null;
    link.classList.add('vq-run');
    link.querySelector('.vq-run-medals')?.remove();
    link.querySelector('.vq-run-meter')?.remove();
    link.insertBefore(milestones(model, strings), link.lastElementChild);
    title.textContent = daily.title;
    count.textContent = '';
    detail.textContent = root.VQDailyHabitAPI?.hasSession?.() ? daily.subtitle : daily.signin;
    if (!model) return;
    const today = state.completed_today === true;
    const status = today ? '✓ ' + daily.complete : state.session?.state === 'open' ? daily.resume :
      state.availability?.ready === true ? daily.start : daily.subtitle;
    detail.textContent = status;
    count.append(node('span', 'vq-run-now', daily.current + ' · ' + strings.duration(model.current)),
      node('span', 'vq-run-best', daily.best + ' · ' + strings.duration(model.best)));
    link.insertBefore(meter(model, strings), link.lastElementChild);
  }
  function mount(input) {
    const doc = root.document;
    draw(doc.querySelector('[data-daily-habit-link]'));
    const strip = doc.querySelector('.session-strip');
    if (!strip) return;
    const strings = copy();
    strip.classList.add('vq-local');
    strip.querySelector('.vq-local-awards')?.remove();
    const awards = node('div', 'vq-local-awards');
    awards.append(node('span', 'vq-local-label', strings.local));
    for (const key of highlights(input)) {
      awards.append(node('span', 'vq-local-medal', '✓ ' + strings[key]));
    }
    strip.prepend(awards);
  }
  // Called only after daily-habit-entry has checked the request's session
  // marker and that the same lobby is still mounted. No account data cached.
  function capture(link, state) {
    draw(link, root.VQDailyHabitAPI?.hasSession?.() ? state : null);
  }
  function journey(progress) {
    const card = root.document.getElementById('progress-card');
    if (!card) return;
    card.querySelector('.vq-run-meter')?.remove();
    const model = account(progress);
    if (model) card.append(meter(model, copy()));
  }
  function clearHome() {
    draw(root.document.querySelector('[data-daily-habit-link]'));
  }
  function refreshHome() {
    clearHome();
    if (root.document.querySelector('[data-daily-habit-link]')) void root.VQDailyHabitEntry?.mount();
  }
  if (root.document) {
    root.addEventListener('pagehide', clearHome);
    // Native resume reloads its durable session before we can use it.
    // The first 'loaded' notification is already handled by the lobby.
    let invalidated = false;
    root.addEventListener('pageshow', event => {
      if (event.persisted && !root.VQNativeSession) refreshHome();
    });
    root.addEventListener('vq:native-session-changed', event => {
      const reason = event.detail?.reason;
      if (reason === 'saved' || (invalidated && reason === 'loaded')) refreshHome();
      else if (reason !== 'loaded') clearHome();
      invalidated = reason === 'invalidated';
    });
  }
  root.VQPlayProgress = Object.freeze({mount, capture, journey});
  if (typeof module !== 'undefined' && module.exports) module.exports = {account, highlights, rows};
})(typeof window === 'undefined' ? globalThis : window);
