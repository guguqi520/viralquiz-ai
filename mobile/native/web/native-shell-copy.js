/* Shared native navigation and compact page copy. No entitlement or price data. */
(function(root){'use strict';
 let catalog={
  en:{home:'Home',premium:'Premium',account:'Account',navigation:'Main navigation',back:'Back',daily:'Daily challenge',dailyNote:'5 questions. One quick round.',start:'Start',games:'Choose a game',gameTrivia:'World Trivia',more:'More to play',random:'Random round',library:'Browse questions',preferences:'Preferences',privacyHelp:'Privacy & help',privacyNote:'Your quiz activity is linked to your account.',accountTitle:'Your account',signInTitle:'Sign in',signInNote:'Sign in to play and keep your progress.',continuePlay:'Continue playing',membership:'Membership',memberGames:'Member challenges',skillPaths:'Skill paths'},
  'zh-CN':{home:'首页',premium:'会员',account:'账户',navigation:'主导航',back:'返回',daily:'每日挑战',dailyNote:'五道题，轻松来一局。',start:'开始挑战',games:'选择玩法',gameTrivia:'知识挑战',more:'更多玩法',random:'随机来一局',library:'浏览题库',preferences:'偏好设置',privacyHelp:'隐私与帮助',privacyNote:'答题记录会与你的账户关联。',accountTitle:'我的账户',signInTitle:'登录',signInNote:'登录后开始答题，保留游戏记录。',continuePlay:'继续游戏',membership:'会员状态',memberGames:'会员挑战',skillPaths:'专项练习'},
  es:{home:'Inicio',premium:'Premium',account:'Cuenta',navigation:'Navegación principal',back:'Volver',daily:'Reto diario',dailyNote:'5 preguntas. Una ronda rápida.',start:'Empezar',games:'Elige un juego',gameTrivia:'Cultura general',more:'Más juegos',random:'Ronda aleatoria',library:'Explorar preguntas',preferences:'Preferencias',privacyHelp:'Privacidad y ayuda',privacyNote:'Tu actividad de juego se vincula a tu cuenta.',accountTitle:'Tu cuenta',signInTitle:'Iniciar sesión',signInNote:'Inicia sesión para jugar y guardar tu progreso.',continuePlay:'Seguir jugando',membership:'Membresía',memberGames:'Retos para miembros',skillPaths:'Rutas de aprendizaje'},
  'pt-BR':{home:'Início',premium:'Premium',account:'Conta',navigation:'Navegação principal',back:'Voltar',daily:'Desafio diário',dailyNote:'5 perguntas. Uma rodada rápida.',start:'Começar',games:'Escolha um jogo',gameTrivia:'Conhecimentos gerais',more:'Mais jogos',random:'Rodada aleatória',library:'Explorar perguntas',preferences:'Preferências',privacyHelp:'Privacidade e ajuda',privacyNote:'Sua atividade nos jogos fica vinculada à sua conta.',accountTitle:'Sua conta',signInTitle:'Entrar',signInNote:'Entre para jogar e guardar seu progresso.',continuePlay:'Continuar jogando',membership:'Assinatura',memberGames:'Desafios para assinantes',skillPaths:'Trilhas de aprendizagem'},
  ja:{home:'ホーム',premium:'プレミアム',account:'アカウント',navigation:'メインナビゲーション',back:'戻る',daily:'今日のチャレンジ',dailyNote:'5問で、気軽にひと遊び。',start:'始める',games:'ゲームを選ぶ',gameTrivia:'知識チャレンジ',more:'ほかの遊び方',random:'ランダムに遊ぶ',library:'問題を探す',preferences:'好みの設定',privacyHelp:'プライバシーとヘルプ',privacyNote:'プレイ記録はアカウントに紐づきます。',accountTitle:'マイアカウント',signInTitle:'ログイン',signInNote:'ログインして遊び、記録を残しましょう。',continuePlay:'ゲームを続ける',membership:'メンバーシップ',memberGames:'メンバー向け問題',skillPaths:'スキル別練習'},
  de:{home:'Start',premium:'Premium',account:'Konto',navigation:'Hauptnavigation',back:'Zurück',daily:'Tagesquiz',dailyNote:'5 Fragen. Eine kurze Runde.',start:'Starten',games:'Spiel auswählen',gameTrivia:'Wissensquiz',more:'Weitere Spiele',random:'Zufällige Runde',library:'Fragen entdecken',preferences:'Einstellungen',privacyHelp:'Datenschutz und Hilfe',privacyNote:'Deine Spielaktivität wird mit deinem Konto verknüpft.',accountTitle:'Dein Konto',signInTitle:'Anmelden',signInNote:'Melde dich an, um zu spielen und deinen Fortschritt zu speichern.',continuePlay:'Weiterspielen',membership:'Mitgliedschaft',memberGames:'Deine Rätsel',skillPaths:'Lernpfade'},
  fr:{home:'Accueil',premium:'Premium',account:'Compte',navigation:'Navigation principale',back:'Retour',daily:'Défi du jour',dailyNote:'5 questions. Une partie rapide.',start:'Commencer',games:'Choisir un jeu',gameTrivia:'Culture générale',more:'Autres jeux',random:'Partie aléatoire',library:'Explorer les questions',preferences:'Préférences',privacyHelp:'Confidentialité et aide',privacyNote:'Votre activité de jeu est liée à votre compte.',accountTitle:'Votre compte',signInTitle:'Se connecter',signInNote:'Connectez-vous pour jouer et garder votre progression.',continuePlay:'Continuer à jouer',membership:'Abonnement',memberGames:'Défis membres',skillPaths:'Parcours pratiques'}
 };
 const memberCatalog={
  en:{memberBadge:'Premium member',memberStatus:'Active',memberHomeTitle:'Your member space',memberHomeNote:'Your challenges and skill practice, ready to play.',memberPlay:'Member challenges',memberPlayNote:'Mix it up. Beat the clock.',memberTraining:'Skill training',memberTrainingNote:'Learn a method. Try it yourself.',memberChallengeTag:'Play',memberTrainingTag:'Train',memberOpen:'Open',memberOtherGames:'More ways to play',memberChecking:'Checking membership…',memberUnavailable:'Membership check unavailable',memberRetry:'Retry',memberAccountTitle:'Your Premium account',memberManage:'Membership settings',memberTabChallenges:'Challenges',memberTabTraining:'Training',memberFree:'No active membership',memberFreeNote:'Choose a plan to access member challenges and skill practice.',memberSignedOut:'Sign in to check membership'},
  'zh-CN':{memberBadge:'高级会员',memberStatus:'已生效',memberHomeTitle:'我的会员专区',memberHomeNote:'会员题库与专项训练，一点即开。',memberPlay:'会员答题',memberPlayNote:'多种题型，限时闯关。',memberTraining:'能力训练',memberTrainingNote:'看懂方法，循序练习。',memberChallengeTag:'挑战',memberTrainingTag:'训练',memberOpen:'进入',memberOtherGames:'其他玩法',memberChecking:'正在确认会员状态…',memberUnavailable:'暂时无法确认会员状态',memberRetry:'重试',memberAccountTitle:'我的会员账户',memberManage:'会员管理',memberTabChallenges:'会员题库',memberTabTraining:'能力训练',memberFree:'尚未开通会员',memberFreeNote:'选择会员套餐，开启会员题库与专项训练。',memberSignedOut:'登录后查看会员状态'},
  es:{memberBadge:'Miembro Premium',memberStatus:'Activo',memberHomeTitle:'Tu espacio de miembro',memberHomeNote:'Tus retos y prácticas, listos para empezar.',memberPlay:'Retos para miembros',memberPlayNote:'Varía los retos. Gana al reloj.',memberTraining:'Entrena habilidades',memberTrainingNote:'Aprende un método y pruébalo.',memberChallengeTag:'Juega',memberTrainingTag:'Practica',memberOpen:'Abrir',memberOtherGames:'Más formas de jugar',memberChecking:'Comprobando membresía…',memberUnavailable:'No se pudo comprobar la membresía',memberRetry:'Reintentar',memberAccountTitle:'Tu cuenta Premium',memberManage:'Gestionar membresía',memberTabChallenges:'Retos',memberTabTraining:'Práctica',memberFree:'Sin membresía activa',memberFreeNote:'Elige un plan para acceder a los retos y prácticas para miembros.',memberSignedOut:'Inicia sesión para ver tu membresía'},
  'pt-BR':{memberBadge:'Assinante Premium',memberStatus:'Ativa',memberHomeTitle:'Seu espaço de assinante',memberHomeNote:'Seus desafios e práticas, prontos para começar.',memberPlay:'Desafios de assinante',memberPlayNote:'Varie os desafios. Vença o relógio.',memberTraining:'Treino de habilidades',memberTrainingNote:'Aprenda um método e pratique.',memberChallengeTag:'Jogue',memberTrainingTag:'Pratique',memberOpen:'Abrir',memberOtherGames:'Mais formas de jogar',memberChecking:'Verificando assinatura…',memberUnavailable:'Não foi possível verificar a assinatura',memberRetry:'Tentar de novo',memberAccountTitle:'Sua conta Premium',memberManage:'Gerenciar assinatura',memberTabChallenges:'Desafios',memberTabTraining:'Treino',memberFree:'Sem assinatura ativa',memberFreeNote:'Escolha um plano para acessar os desafios e as práticas de assinantes.',memberSignedOut:'Entre para ver sua assinatura'},
  ja:{memberBadge:'プレミアム会員',memberStatus:'有効',memberHomeTitle:'メンバー専用スペース',memberHomeNote:'会員向けの問題と練習を、すぐに始めましょう。',memberPlay:'メンバー向け問題',memberPlayNote:'多彩な問題に、時間内で挑戦。',memberTraining:'スキル別練習',memberTrainingNote:'解き方を学び、自分で試す。',memberChallengeTag:'挑戦',memberTrainingTag:'練習',memberOpen:'開く',memberOtherGames:'ほかの遊び方',memberChecking:'メンバーシップを確認中…',memberUnavailable:'メンバーシップを確認できません',memberRetry:'再試行',memberAccountTitle:'プレミアムアカウント',memberManage:'メンバーシップ設定',memberTabChallenges:'問題',memberTabTraining:'練習',memberFree:'有効なメンバーシップなし',memberFreeNote:'プランを選ぶと、会員向けの問題と練習を利用できます。',memberSignedOut:'ログインして会員情報を確認'},
  de:{memberBadge:'Premium-Mitglied',memberStatus:'Aktiv',memberHomeTitle:'Dein Mitgliederbereich',memberHomeNote:'Deine Aufgaben und Übungen sind startklar.',memberPlay:'Deine Rätsel',memberPlayNote:'Neue Aufgaben. Gegen die Zeit.',memberTraining:'Gezielt üben',memberTrainingNote:'Methode lernen. Selbst ausprobieren.',memberChallengeTag:'Spielen',memberTrainingTag:'Üben',memberOpen:'Öffnen',memberOtherGames:'Weitere Spielideen',memberChecking:'Mitgliedschaft wird geprüft…',memberUnavailable:'Mitgliedschaft derzeit nicht prüfbar',memberRetry:'Erneut prüfen',memberAccountTitle:'Dein Premium-Konto',memberManage:'Mitgliedschaft verwalten',memberTabChallenges:'Aufgaben',memberTabTraining:'Üben',memberFree:'Keine aktive Mitgliedschaft',memberFreeNote:'Wähle einen Tarif für Mitgliederaufgaben und gezielte Übungen.',memberSignedOut:'Anmelden, um Mitgliedschaft zu prüfen'},
  fr:{memberBadge:'Membre Premium',memberStatus:'Actif',memberHomeTitle:'Votre espace membre',memberHomeNote:'Vos défis et exercices sont prêts à jouer.',memberPlay:'Défis membres',memberPlayNote:'Variez les défis. Battez le chrono.',memberTraining:'Entraînement ciblé',memberTrainingNote:'Apprenez une méthode et essayez-la.',memberChallengeTag:'Jouer',memberTrainingTag:'Pratiquer',memberOpen:'Ouvrir',memberOtherGames:'Autres façons de jouer',memberChecking:'Vérification de l’abonnement…',memberUnavailable:'Impossible de vérifier l’abonnement',memberRetry:'Réessayer',memberAccountTitle:'Votre compte Premium',memberManage:'Gérer l’abonnement',memberTabChallenges:'Défis',memberTabTraining:'Pratique',memberFree:'Aucun abonnement actif',memberFreeNote:'Choisissez une offre pour accéder aux défis et exercices membres.',memberSignedOut:'Connectez-vous pour voir votre abonnement'}
 };
 for(const [locale,values] of Object.entries(memberCatalog))Object.assign(catalog[locale],values);
 const engagementCatalog={
  "en": {
    "daily": "Can you get all five?",
    "dailyNote": "Five questions. One perfect round?",
    "dailyLabel": "TODAY’S CHALLENGE",
    "start": "Take the challenge →",
    "games": "What will you beat today?",
    "more": "Explore all games",
    "logicNote": "Spot the twist.",
    "visualNote": "Trust your eyes?",
    "memoryNote": "Look once. Remember it.",
    "memberHomeTitle": "Your next challenge",
    "memberHomeNote": "Play a round or practise a skill."
  },
  "zh-CN": {
    "daily": "五题全对？敢试吗？",
    "dailyNote": "五道题，看看你能过几关。",
    "dailyLabel": "今日挑战",
    "start": "不服来挑战 →",
    "games": "今天，先拿下哪一关？",
    "more": "探索全部玩法",
    "logicNote": "别被第一感觉骗了。",
    "visualNote": "你的眼睛够尖吗？",
    "memoryNote": "看一遍，记住了吗？",
    "memberHomeTitle": "下一关，你来选",
    "memberHomeNote": "直接挑战，或挑一项专项练习。"
  },
  "es": {
    "daily": "¿Puedes acertar las cinco?",
    "dailyNote": "Cinco preguntas. ¿Logras una ronda perfecta?",
    "dailyLabel": "RETO DE HOY",
    "start": "Acepta el reto →",
    "games": "¿Qué reto superarás hoy?",
    "more": "Explora todos los juegos",
    "logicNote": "Encuentra el giro.",
    "visualNote": "¿Confías en tus ojos?",
    "memoryNote": "Mira una vez. Recuérdalo.",
    "memberHomeTitle": "Tu próximo reto",
    "memberHomeNote": "Juega una ronda o practica una habilidad."
  },
  "pt-BR": {
    "daily": "Consegue acertar as cinco?",
    "dailyNote": "Cinco perguntas. Uma rodada perfeita?",
    "dailyLabel": "DESAFIO DE HOJE",
    "start": "Encare o desafio →",
    "games": "Qual desafio vai vencer hoje?",
    "more": "Explore todos os jogos",
    "logicNote": "Descubra a pegadinha.",
    "visualNote": "Confia nos seus olhos?",
    "memoryNote": "Olhe uma vez. Lembre depois.",
    "memberHomeTitle": "Seu próximo desafio",
    "memberHomeNote": "Jogue uma rodada ou treine uma habilidade."
  },
  "ja": {
    "daily": "5問全問正解、できる？",
    "dailyNote": "まずは5問。最後まで見抜こう。",
    "dailyLabel": "今日のチャレンジ",
    "start": "挑戦する →",
    "games": "今日はどれに挑戦する？",
    "more": "すべてのゲームを見る",
    "logicNote": "ひねりを見抜こう。",
    "visualNote": "その目、信じられる？",
    "memoryNote": "一度見て、覚えよう。",
    "memberHomeTitle": "次の挑戦を選ぼう",
    "memberHomeNote": "問題に挑戦するか、スキルを練習。"
  },
  "de": {
    "daily": "Schaffst du alle fünf?",
    "dailyNote": "Fünf Fragen. Eine perfekte Runde?",
    "dailyLabel": "DEINE TAGESAUFGABE",
    "start": "Herausforderung starten →",
    "games": "Was knackst du heute?",
    "more": "Alle Spiele entdecken",
    "logicNote": "Entdecke den Kniff.",
    "visualNote": "Traust du deinen Augen?",
    "memoryNote": "Einmal sehen. Gut merken.",
    "memberHomeTitle": "Deine nächste Aufgabe",
    "memberHomeNote": "Eine Runde spielen oder gezielt üben."
  },
  "fr": {
    "daily": "Les cinq bonnes réponses ?",
    "dailyNote": "Cinq questions. À toi le sans-faute !",
    "dailyLabel": "LE DÉFI DU JOUR",
    "start": "Relève le défi →",
    "games": "Quel défi vas-tu relever ?",
    "more": "Découvrir tous les jeux",
    "logicNote": "Trouve le piège.",
    "visualNote": "Tu crois tes yeux ?",
    "memoryNote": "Regarde une fois. Retiens bien.",
    "memberHomeTitle": "Ton prochain défi",
    "memberHomeNote": "Joue une partie ou entraîne une compétence."
  }
};
 for(const [locale,values] of Object.entries(engagementCatalog))Object.assign(catalog[locale],values);
 const localeExtras=root.VQNewLocales||(typeof module!=="undefined"&&module.exports?require("../../../i18n-new-locales.js"):null);
 catalog=localeExtras?.extend("nativeShell",catalog)||catalog;
 const keys=Object.keys(catalog.en);
 for(const values of Object.values(catalog))if(keys.some(key=>typeof values[key]!=='string'||!values[key].trim())||Object.keys(values).length!==keys.length)throw Error('native_shell_locale_incomplete');
 root.VQLocale?.register('nativeShell',catalog);root.VQNativeShellCopy=Object.freeze(catalog);
 if(typeof module!=='undefined'&&module.exports)module.exports={keys,catalog};
})(typeof window!=='undefined'?window:globalThis);
