(function (root) {
  'use strict';

  let catalog = {
    en: {
      title: 'The ViralQuiz community',
      eyebrow: 'PLAY. LEARN. CONNECT.',
      intro: 'Keep the challenge going.',
      body: 'Explore more puzzles, step-by-step solutions and updates from ViralQuiz on Facebook and Instagram.',
      follow: 'Follow ViralQuiz',
      facebook: 'Find us on Facebook',
      instagram: 'Find us on Instagram',
      optional: 'Following is optional. You can play and use your membership without a social media account.',
      privacy: 'Privacy',
      support: 'Contact support',
      back: 'Back to play',
      entryTitle: 'More puzzles to explore',
      entryBody: 'Find ViralQuiz on Facebook and Instagram for more puzzles and step-by-step solutions.',
      resultTitle: 'Enjoyed that puzzle?',
      resultBody: 'Follow ViralQuiz on Facebook or Instagram for more puzzles and step-by-step solutions.',
      resultCTA: 'Find ViralQuiz on social'
    },
    'zh-CN': {
      title: 'ViralQuiz 社区',
      eyebrow: '玩一题 · 学一招 · 一起挑战',
      intro: '让挑战继续。',
      body: '到 Facebook 和 Instagram 看更多趣味题、分步解析和 ViralQuiz 动态。',
      follow: '关注 ViralQuiz',
      facebook: '前往 Facebook',
      instagram: '前往 Instagram',
      optional: '关注完全自愿。无需社交账号，也能玩游戏和使用会员权益。',
      privacy: '隐私',
      support: '联系客服',
      back: '返回游戏',
      entryTitle: '更多好题，等你来解',
      entryBody: '到 Facebook 和 Instagram 找到 ViralQuiz，看看更多题目和分步解析。',
      resultTitle: '这道题有意思吗？',
      resultBody: '关注 ViralQuiz 的 Facebook 或 Instagram，看看更多题目和分步解析。',
      resultCTA: '查看我们的社交主页'
    },
    es: {
      title: 'La comunidad de ViralQuiz',
      eyebrow: 'JUEGA. APRENDE. CONECTA.',
      intro: 'Que siga el reto.',
      body: 'Descubre más acertijos, soluciones paso a paso y novedades de ViralQuiz en Facebook e Instagram.',
      follow: 'Sigue a ViralQuiz',
      facebook: 'Encuéntranos en Facebook',
      instagram: 'Encuéntranos en Instagram',
      optional: 'Seguirnos es opcional. Puedes jugar y usar tu suscripción sin una cuenta en redes sociales.',
      privacy: 'Privacidad',
      support: 'Contactar con soporte',
      back: 'Volver a jugar',
      entryTitle: 'Más acertijos por descubrir',
      entryBody: 'Encuentra a ViralQuiz en Facebook e Instagram para descubrir más acertijos y soluciones paso a paso.',
      resultTitle: '¿Te gustó este acertijo?',
      resultBody: 'Sigue a ViralQuiz en Facebook o Instagram para descubrir más acertijos y soluciones paso a paso.',
      resultCTA: 'ViralQuiz en redes sociales'
    },
    'pt-BR': {
      title: 'A comunidade ViralQuiz',
      eyebrow: 'JOGUE. APRENDA. CONECTE-SE.',
      intro: 'O desafio continua.',
      body: 'Descubra mais desafios, soluções passo a passo e novidades do ViralQuiz no Facebook e no Instagram.',
      follow: 'Siga o ViralQuiz',
      facebook: 'ViralQuiz no Facebook',
      instagram: 'ViralQuiz no Instagram',
      optional: 'Seguir é opcional. Você pode jogar e usar sua assinatura sem ter uma conta nas redes sociais.',
      privacy: 'Privacidade',
      support: 'Fale com o suporte',
      back: 'Voltar ao jogo',
      entryTitle: 'Mais desafios para explorar',
      entryBody: 'Encontre o ViralQuiz no Facebook e no Instagram para ver mais desafios e soluções passo a passo.',
      resultTitle: 'Curtiu este desafio?',
      resultBody: 'Siga o ViralQuiz no Facebook ou no Instagram para ver mais desafios e soluções passo a passo.',
      resultCTA: 'ViralQuiz nas redes sociais'
    },
    ja: {
      title: 'ViralQuiz コミュニティ',
      eyebrow: '遊ぶ。学ぶ。つながる。',
      intro: '次のひらめきを見つけよう。',
      body: 'Facebook と Instagram で、ViralQuiz のパズル、順を追った解説、お知らせをチェック。',
      follow: 'ViralQuiz をフォロー',
      facebook: 'Facebook を見る',
      instagram: 'Instagram を見る',
      optional: 'フォローは任意です。SNS のアカウントがなくても、ゲームや会員向け機能を利用できます。',
      privacy: 'プライバシー',
      support: 'サポートに問い合わせる',
      back: 'ゲームに戻る',
      entryTitle: 'もっとパズルを楽しもう',
      entryBody: 'Facebook と Instagram の ViralQuiz で、ほかのパズルや順を追った解説もチェック。',
      resultTitle: 'このパズル、楽しめましたか？',
      resultBody: 'Facebook または Instagram で ViralQuiz をフォローして、ほかのパズルや順を追った解説も楽しもう。',
      resultCTA: 'ViralQuiz の SNS を見る'
    },
    de: {
      title: 'Die ViralQuiz-Community',
      eyebrow: 'SPIELEN. LERNEN. AUSTAUSCHEN.',
      intro: 'Die nächste Herausforderung wartet.',
      body: 'Entdecke weitere Rätsel, Schritt-für-Schritt-Lösungen und Neuigkeiten von ViralQuiz auf Facebook und Instagram.',
      follow: 'Folge ViralQuiz',
      facebook: 'ViralQuiz auf Facebook',
      instagram: 'ViralQuiz auf Instagram',
      optional: 'Uns zu folgen ist freiwillig. Du kannst auch ohne Social-Media-Konto spielen und dein Abo nutzen.',
      privacy: 'Datenschutz',
      support: 'Support kontaktieren',
      back: 'Zurück zum Spiel',
      entryTitle: 'Weitere Rätsel entdecken',
      entryBody: 'Entdecke ViralQuiz auf Facebook und Instagram mit weiteren Rätseln und Schritt-für-Schritt-Lösungen.',
      resultTitle: 'Hat dir das Rätsel gefallen?',
      resultBody: 'Folge ViralQuiz auf Facebook oder Instagram für weitere Rätsel und Schritt-für-Schritt-Lösungen.',
      resultCTA: 'ViralQuiz in sozialen Medien'
    },
    fr: {
      title: 'La communauté ViralQuiz',
      eyebrow: 'JOUEZ. APPRENEZ. ÉCHANGEZ.',
      intro: 'Le défi continue.',
      body: 'Retrouvez d’autres énigmes, des solutions étape par étape et les actualités de ViralQuiz sur Facebook et Instagram.',
      follow: 'Suivez ViralQuiz',
      facebook: 'Retrouvez-nous sur Facebook',
      instagram: 'Retrouvez-nous sur Instagram',
      optional: 'Nous suivre est facultatif. Vous pouvez jouer et profiter de votre abonnement sans compte sur les réseaux sociaux.',
      privacy: 'Confidentialité',
      support: 'Contacter l’assistance',
      back: 'Retour au jeu',
      entryTitle: 'Encore des énigmes à découvrir',
      entryBody: 'Retrouvez ViralQuiz sur Facebook et Instagram pour découvrir d’autres énigmes et leurs solutions étape par étape.',
      resultTitle: 'Cette énigme vous a plu ?',
      resultBody: 'Suivez ViralQuiz sur Facebook ou Instagram pour découvrir d’autres énigmes et leurs solutions étape par étape.',
      resultCTA: 'ViralQuiz sur les réseaux sociaux'
    }
  };

 const localeExtras=root.VQNewLocales||(typeof module!=="undefined"&&module.exports?require("./i18n-new-locales.js"):null);
 catalog=localeExtras?.extend("community",catalog)||catalog;
  // Match the localized document title without renaming the actual social profiles.
  const current = root.VQLocale?.get?.();
  const name = root.VQLocale?.appName?.();
  if (name && catalog[current]) {
    const page = catalog[current];
    catalog = {...catalog, [current]: {...page, title: page.title.replace('ViralQuiz', name)}};
  }
  for (const copy of Object.values(catalog)) Object.freeze(copy);
  root.VQCommunityCopy = Object.freeze(catalog);
  if (typeof module !== 'undefined' && module.exports) module.exports = catalog;
})(typeof window !== 'undefined' ? window : globalThis);
