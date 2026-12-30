/* Only this guide has two reading editions. Keep the site preference intact. */
(() => {
  'use strict';
  const root = document.documentElement;
  const locale = window.VQLocale?.get() || new URLSearchParams(location.search).get('lang') || navigator.language;
  const chinese = /^zh(?:-|$)/i.test(locale);
  function applyEdition() {
    root.lang = chinese ? 'zh-CN' : 'en';
    document.title = chinese ? '十种解谜技巧与变式练习 | ViralQuiz' : 'How to solve ten types of brain puzzles | ViralQuiz';
  }
  applyEdition();
  if (chinese) {
    document.querySelector('meta[name="description"]').content =
      '用十道原创例题练习方向、镜像、混合与线索推理，再用十道变式验证思路。无需登录。';
  }

  function linkToCurrentLesson() {
    const hash = /^#[a-z-]+$/.test(location.hash) ? location.hash : '';
    for (const link of document.querySelectorAll('a.switch')) {
      link.hash = hash;
    }
  }
  document.addEventListener('DOMContentLoaded', () => {
    // The shared catalogue applies the site locale first, including on zh-TW.
    applyEdition();
    linkToCurrentLesson();
  }, { once: true });
  window.addEventListener('hashchange', linkToCurrentLesson);
})();
