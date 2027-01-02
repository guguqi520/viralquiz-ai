/* Public web entry points. Account rounds, purchases and the app keep their own gates. */
(function () {
  'use strict';
  const native = !!(window.Capacitor || window.VQNative || window.VQNativeSession);
  const strings = {
    en: ['Play 5 free · IQ & brain teasers','Puzzle field guide','Ten strategies with practice puzzles','Sign in for the full library. We record categories, rounds and active time for your account. Marketing emails are optional.','Six worked examples in your language'],
    'zh-CN':['免登录玩五题 · IQ 与脑筋急转弯','解谜技巧手册','十种解题方法，学完马上练','登录后可玩完整题库。我们会记录账户的答题分类、轮次和活跃时长。推广邮件自愿订阅。','六道例题，逐步讲解'],
    'zh-TW':['免登入玩五題 · IQ 與腦筋急轉彎','解謎技巧手冊','十種解題方法，附練習題（簡體中文、英文）','登入後可玩完整題庫。我們會記錄帳戶的答題分類、回合和遊玩時間。推廣郵件可自行選擇是否訂閱。','六道例題，逐步講解'],
    es:['5 retos gratis de lógica e ingenio','Guía de estrategias','Diez técnicas con ejercicios en inglés y chino','Inicia sesión para acceder a la biblioteca completa. Guardamos categorías, rondas y tiempo de juego en tu cuenta. Los correos promocionales son opcionales.','Seis ejemplos resueltos en tu idioma'],
    'pt-BR':['5 desafios grátis de raciocínio','Guia de estratégias','Dez técnicas com exercícios em inglês e chinês','Entre para acessar a biblioteca completa. Registramos categorias, rodadas e tempo de jogo na sua conta. E-mails promocionais são opcionais.','Seis exemplos resolvidos no seu idioma'],
    ja:['IQ＆ひらめき5問・ログイン不要','解き方ガイド','10のコツと練習問題（英語・中国語）','すべての問題に挑戦するにはログインしてください。種類、ラウンド、プレイ時間をアカウントに記録します。宣伝メールは任意です。','日本語の解説付き例題6問'],
    de:['5 IQ-Rätsel ohne Anmeldung','Rätselstrategien','Zehn Methoden mit Übungen auf Englisch und Chinesisch','Melde dich für die ganze Sammlung an. Kategorien, Runden und Spielzeit werden in deinem Konto gespeichert. Werbe-E-Mails sind freiwillig.','Sechs Beispiele mit Lösungsweg auf Deutsch'],
    fr:['5 défis de logique gratuits','Guide de résolution','Dix méthodes avec exercices en anglais et en chinois','Connectez-vous pour accéder à toute la bibliothèque. Les catégories, les parties et le temps de jeu sont enregistrés dans votre compte. Les e-mails promotionnels sont facultatifs.','Six exemples expliqués en français'],
    ko:['로그인 없이 IQ와 넌센스 5문제','퍼즐 풀이 안내서','풀이법 10가지와 연습 문제 (영어 및 중국어)','전체 문제를 이용하려면 로그인하세요. 유형, 라운드와 이용 시간이 계정에 기록됩니다. 홍보 이메일 수신은 선택 사항입니다.','한국어 풀이가 있는 예제 6개'],
    id:['5 soal logika gratis tanpa masuk','Panduan strategi','Sepuluh teknik dan latihan dalam bahasa Inggris dan Mandarin','Masuk untuk mengakses seluruh koleksi. Kategori, ronde, dan waktu bermain dicatat di akun Anda. Email promosi bersifat opsional.','Enam contoh dengan pembahasan dalam bahasa Anda']
  };
  function init() {
    if (native) {
      document.querySelectorAll('[data-web-practice]').forEach(el => el.remove());
      return;
    }
    const t = strings[document.documentElement.lang] || strings.en;
    document.querySelectorAll('[data-practice-copy]').forEach(el => {
      const line = t[Number(el.dataset.practiceCopy)];
      if (line && el.textContent !== line) el.textContent = line;
    });
    const account = document.getElementById('account-notice');
    if (account) account.textContent = t[3];
    const jump = document.querySelector('[data-practice-jump]');
    if (jump) jump.onclick = event => {
      const dest = document.getElementById('practice');
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || !dest) return;
      event.preventDefault();
      dest.focus({preventScroll:true});
      dest.scrollIntoView({block:'start'});
    };
    if (location.hash === '#practice') document.getElementById('practice')?.scrollIntoView({block:'start'});
  }
  window.addEventListener('vq:home', init);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true});
  else init();
})();
