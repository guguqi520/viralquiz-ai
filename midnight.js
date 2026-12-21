/* Midnight Files. Standalone, five-case chapters. Only free data is bundled.
   All private responses and scores live in this view, never in browser storage. */
(()=>{
 "use strict";
 const root=window, doc=document;
 const source=doc.documentElement.dataset.screen;
 const locale=()=>root.VQLocale?.get()||"en";
 const local=url=>root.VQLocale?.withLocale(url)||url;
 const strings={
  "en": {
    "language": "English",
    "title": "Midnight Files",
    "strap": "Spot the lie. Break the spell. Find the way out.",
    "count": "600 mysteries",
    "detective": "Detective",
    "detectiveHint": "Whose story falls apart?",
    "horror": "Strange Rules",
    "horrorHint": "One wrong move and it notices.",
    "ghost": "Ghost Stories",
    "ghostHint": "Who came back with you?",
    "escape": "Escape Room",
    "escapeHint": "Crack the last lock.",
    "twist": "Hidden Truth",
    "twistHint": "Ask two questions. Rebuild the story.",
    "languageLabel": "Story language",
    "allGames": "All games",
    "eyebrow": "Fiction   /   Mystery",
    "intro": "Five cases per chapter. Choose an answer to reveal the truth.",
    "free": "Free",
    "premium": "Premium",
    "noTimer": "No timer",
    "timer": "60s per case",
    "begin": "Open chapter {n} →",
    "choose": "Choose a chapter",
    "files": "Files",
    "locked": "This chapter needs Premium.",
    "expired": "Sign in again to continue.",
    "failure": "Could not open this file. Check your connection.",
    "plans": "Explore Premium",
    "signIn": "Sign in",
    "retry": "Retry",
    "freeChapter": "Choose a free chapter",
    "loading": "Opening the file…",
    "checking": "Checking…",
    "timeout": "Time’s up",
    "solved": "Case solved",
    "missed": "Missed a clue",
    "answer": "Answer",
    "done": "Chapter complete",
    "nextChapter": "Next chapter",
    "back": "Choose another file",
    "next": "Next case"
  },
  "zh": {
    "language": "简体中文",
    "title": "午夜档案",
    "strap": "找出说谎者，识破怪谈，逃出密室。",
    "count": "600 道悬疑题",
    "detective": "侦探破案",
    "detectiveHint": "谁的口供露出了破绽？",
    "horror": "规则怪谈",
    "horrorHint": "遵守哪条规则才能躲过它？",
    "ghost": "鬼故事",
    "ghostHint": "多出来的那个人，是谁？",
    "escape": "密室逃脱",
    "escapeHint": "机关合拢前，找到出口。",
    "twist": "海龟汤反转",
    "twistHint": "追问两次，还原离奇结局。",
    "languageLabel": "故事语言",
    "allGames": "所有游戏",
    "eyebrow": "虚构故事   /   悬疑推理",
    "intro": "每章五道谜题。选定答案，揭开背后的真相。",
    "free": "免费",
    "premium": "会员专享",
    "noTimer": "不限时",
    "timer": "每题 60 秒",
    "begin": "开启第 {n} 章 →",
    "choose": "选择章节",
    "files": "档案室",
    "locked": "本章需要有效会员资格。",
    "expired": "请重新登录后继续。",
    "failure": "档案暂时无法打开，请检查网络。",
    "plans": "查看会员方案",
    "signIn": "重新登录",
    "retry": "重试",
    "freeChapter": "选择免费章节",
    "loading": "正在打开档案…",
    "checking": "核对中…",
    "timeout": "时间到",
    "solved": "推理正确",
    "missed": "漏掉了线索",
    "answer": "答案",
    "done": "本章完成",
    "nextChapter": "下一章",
    "back": "返回档案室",
    "next": "下一题"
  },
  "zh-TW": {
    "language": "繁體中文",
    "title": "午夜檔案",
    "strap": "揪出說謊的人，破解怪談，逃出密室。",
    "count": "600 道推理謎題",
    "detective": "偵探辦案",
    "detectiveHint": "誰的說詞有破綻？",
    "horror": "規則怪談",
    "horrorHint": "遵守哪條規則才能躲過它？",
    "ghost": "鬼故事",
    "ghostHint": "跟你回來的還有誰？",
    "escape": "密室逃脫",
    "escapeHint": "解開最後一道鎖，找出出口。",
    "twist": "海龜湯",
    "twistHint": "問兩個問題，還原故事的真相。",
    "languageLabel": "故事語言",
    "allGames": "全部遊戲",
    "eyebrow": "虛構故事   /   懸疑推理",
    "intro": "每章五道謎題。選出答案，揭開真相。",
    "free": "免費",
    "premium": "會員專屬",
    "noTimer": "不限時",
    "timer": "每題 60 秒",
    "begin": "開始第 {n} 章 →",
    "choose": "選擇章節",
    "files": "檔案室",
    "locked": "這一章限會員遊玩。",
    "expired": "請重新登入以繼續。",
    "failure": "無法開啟檔案，請檢查網路連線。",
    "plans": "查看會員方案",
    "signIn": "重新登入",
    "retry": "重試",
    "freeChapter": "選擇免費章節",
    "loading": "正在開啟檔案…",
    "checking": "核對中…",
    "timeout": "時間到",
    "solved": "推理正確",
    "missed": "漏掉了線索",
    "answer": "答案",
    "done": "完成本章",
    "nextChapter": "下一章",
    "back": "回到檔案室",
    "next": "下一題"
  },
  "es": {
    "language": "Español",
    "title": "Expedientes de medianoche",
    "strap": "Descubre la mentira y encuentra la salida.",
    "count": "600 misterios",
    "detective": "Detectives",
    "detectiveHint": "¿Qué coartada no encaja?",
    "horror": "Reglas extrañas",
    "horrorHint": "Un solo error y te descubre.",
    "ghost": "Fantasmas",
    "ghostHint": "¿Quién volvió contigo?",
    "escape": "Sala de escape",
    "escapeHint": "Abre la última cerradura.",
    "twist": "Giro inesperado",
    "twistHint": "Haz dos preguntas y reconstruye la historia.",
    "languageLabel": "Idioma de las historias",
    "allGames": "Juegos",
    "eyebrow": "Ficción   /   Misterio",
    "intro": "Cada capítulo tiene cinco casos. Elige una respuesta para descubrir la verdad.",
    "free": "Gratis",
    "premium": "Premium",
    "noTimer": "Sin límite",
    "timer": "60 s por caso",
    "begin": "Abrir capítulo {n} →",
    "choose": "Elige un capítulo",
    "files": "Archivos",
    "locked": "Este capítulo requiere Premium.",
    "expired": "Vuelve a iniciar sesión para continuar.",
    "failure": "No se pudo abrir el archivo. Revisa tu conexión.",
    "plans": "Ver Premium",
    "signIn": "Iniciar sesión",
    "retry": "Reintentar",
    "freeChapter": "Elegir un capítulo gratis",
    "loading": "Abriendo el archivo…",
    "checking": "Comprobando…",
    "timeout": "Se acabó el tiempo",
    "solved": "Caso resuelto",
    "missed": "Se te escapó una pista",
    "answer": "Respuesta",
    "done": "Capítulo completado",
    "nextChapter": "Siguiente capítulo",
    "back": "Volver a los archivos",
    "next": "Siguiente caso"
  },
  "pt-BR": {
    "language": "Português (Brasil)",
    "title": "Arquivos da meia-noite",
    "strap": "Desvende a mentira e encontre a saída.",
    "count": "600 mistérios",
    "detective": "Detetive",
    "detectiveHint": "Qual depoimento não bate?",
    "horror": "Regras sinistras",
    "horrorHint": "Um deslize e a criatura te vê.",
    "ghost": "Fantasmas",
    "ghostHint": "Quem voltou com você?",
    "escape": "Fuja da sala",
    "escapeHint": "Abra a última fechadura.",
    "twist": "Reviravolta",
    "twistHint": "Faça duas perguntas e desvende a história.",
    "languageLabel": "Idioma das histórias",
    "allGames": "Jogos",
    "eyebrow": "Ficção   /   Mistério",
    "intro": "São cinco casos por capítulo. Escolha uma resposta para descobrir a verdade.",
    "free": "Grátis",
    "premium": "Premium",
    "noTimer": "Sem limite",
    "timer": "60 s por caso",
    "begin": "Abrir capítulo {n} →",
    "choose": "Escolha um capítulo",
    "files": "Arquivos",
    "locked": "Este capítulo é exclusivo para assinantes Premium.",
    "expired": "Entre na sua conta de novo para continuar.",
    "failure": "Não foi possível abrir o arquivo. Confira sua conexão.",
    "plans": "Conheça o Premium",
    "signIn": "Entrar",
    "retry": "Tentar de novo",
    "freeChapter": "Escolher um capítulo grátis",
    "loading": "Abrindo o arquivo…",
    "checking": "Conferindo…",
    "timeout": "Tempo esgotado",
    "solved": "Caso resolvido",
    "missed": "Uma pista passou despercebida",
    "answer": "Resposta",
    "done": "Capítulo concluído",
    "nextChapter": "Próximo capítulo",
    "back": "Voltar aos arquivos",
    "next": "Próximo caso"
  },
  "de": {
    "language": "Deutsch",
    "title": "Mitternachtsakten",
    "strap": "Entlarve die Lüge und finde den Ausweg.",
    "count": "600 Rätsel",
    "detective": "Detektivfälle",
    "detectiveHint": "Welche Aussage passt nicht?",
    "horror": "Düstere Regeln",
    "horrorHint": "Ein Fehler und es entdeckt dich.",
    "ghost": "Geister",
    "ghostHint": "Wer ist dir nach Hause gefolgt?",
    "escape": "Escape Room",
    "escapeHint": "Knack das letzte Schloss.",
    "twist": "Die Wendung",
    "twistHint": "Stell zwei Fragen und finde heraus, was geschah.",
    "languageLabel": "Sprache der Fälle",
    "allGames": "Alle Spiele",
    "eyebrow": "Fiktion   /   Rätsel",
    "intro": "Fünf Fälle pro Kapitel. Wähle eine Antwort und erfahre, was geschah.",
    "free": "Kostenlos",
    "premium": "Premium",
    "noTimer": "Ohne Zeitlimit",
    "timer": "60 s pro Fall",
    "begin": "Kapitel {n} öffnen →",
    "choose": "Kapitel wählen",
    "files": "Akten",
    "locked": "Für dieses Kapitel brauchst du Premium.",
    "expired": "Melde dich erneut an, um weiterzuspielen.",
    "failure": "Die Akte lässt sich nicht öffnen. Prüfe deine Verbindung.",
    "plans": "Premium ansehen",
    "signIn": "Anmelden",
    "retry": "Erneut versuchen",
    "freeChapter": "Kostenloses Kapitel wählen",
    "loading": "Akte wird geöffnet…",
    "checking": "Wird geprüft…",
    "timeout": "Zeit abgelaufen",
    "solved": "Fall gelöst",
    "missed": "Du hast etwas übersehen",
    "answer": "Lösung",
    "done": "Kapitel abgeschlossen",
    "nextChapter": "Nächstes Kapitel",
    "back": "Zurück zu den Akten",
    "next": "Nächster Fall"
  },
  "fr": {
    "language": "Français",
    "title": "Dossiers de minuit",
    "strap": "Déjouez le mensonge et trouvez la sortie.",
    "count": "600 énigmes",
    "detective": "Enquêtes",
    "detectiveHint": "Quel témoignage se contredit ?",
    "horror": "Règles étranges",
    "horrorHint": "Un faux pas et la créature vous repère.",
    "ghost": "Fantômes",
    "ghostHint": "Qui vous a suivi au retour ?",
    "escape": "Évasion",
    "escapeHint": "Ouvrez la dernière serrure.",
    "twist": "Coup de théâtre",
    "twistHint": "Posez deux questions et reconstituez les faits.",
    "languageLabel": "Langue des histoires",
    "allGames": "Tous les jeux",
    "eyebrow": "Fiction   /   Mystère",
    "intro": "Cinq énigmes par chapitre. Choisissez une réponse pour découvrir la vérité.",
    "free": "Gratuit",
    "premium": "Premium",
    "noTimer": "Sans limite",
    "timer": "60 s par énigme",
    "begin": "Ouvrir le chapitre {n} →",
    "choose": "Choisir un chapitre",
    "files": "Dossiers",
    "locked": "Ce chapitre est réservé aux membres Premium.",
    "expired": "Reconnectez-vous pour continuer.",
    "failure": "Impossible d’ouvrir le dossier. Vérifiez votre connexion.",
    "plans": "Découvrir Premium",
    "signIn": "Se connecter",
    "retry": "Réessayer",
    "freeChapter": "Choisir un chapitre gratuit",
    "loading": "Ouverture du dossier…",
    "checking": "Vérification…",
    "timeout": "Temps écoulé",
    "solved": "Énigme résolue",
    "missed": "Un indice vous a échappé",
    "answer": "Réponse",
    "done": "Chapitre terminé",
    "nextChapter": "Chapitre suivant",
    "back": "Retour aux dossiers",
    "next": "Énigme suivante"
  },
  "ja": {
    "language": "日本語",
    "title": "真夜中の事件簿",
    "strap": "嘘を見抜き、密室から脱出しよう。",
    "count": "謎解き全600問",
    "detective": "探偵の推理",
    "detectiveHint": "証言のどこに矛盾がある？",
    "horror": "怪異の掟",
    "horrorHint": "一つでも破れば、見つかる。",
    "ghost": "怪談",
    "ghostHint": "ついてきたのは誰？",
    "escape": "密室脱出",
    "escapeHint": "最後の鍵を開けよう。",
    "twist": "水平思考クイズ",
    "twistHint": "二つの質問で意外な真相に迫ろう。",
    "languageLabel": "物語の言語",
    "allGames": "全ゲーム",
    "eyebrow": "フィクション   /   ミステリー",
    "intro": "各章は全5問。答えを選ぶと真相がわかります。",
    "free": "無料",
    "premium": "会員限定",
    "noTimer": "時間制限なし",
    "timer": "1問60秒",
    "begin": "第{n}章を始める →",
    "choose": "章を選択",
    "files": "事件簿",
    "locked": "この章は会員限定です。",
    "expired": "もう一度ログインしてください。",
    "failure": "事件簿を開けません。通信状況をご確認ください。",
    "plans": "会員プランを見る",
    "signIn": "ログイン",
    "retry": "再試行",
    "freeChapter": "無料の章を選ぶ",
    "loading": "事件簿を開いています…",
    "checking": "判定中…",
    "timeout": "時間切れ",
    "solved": "正解！",
    "missed": "手がかりを見逃したようです",
    "answer": "正解",
    "done": "この章をクリア",
    "nextChapter": "次の章へ",
    "back": "事件簿に戻る",
    "next": "次の問題へ"
  },
  "ko": {
    "language": "한국어",
    "title": "한밤의 사건 파일",
    "strap": "거짓말을 간파하고 탈출구를 찾으세요.",
    "count": "미스터리 600문제",
    "detective": "탐정 수사",
    "detectiveHint": "누구의 증언이 앞뒤가 안 맞을까?",
    "horror": "규칙 괴담",
    "horrorHint": "한 번만 어겨도 들킨다.",
    "ghost": "귀신 이야기",
    "ghostHint": "누가 따라온 걸까?",
    "escape": "방 탈출",
    "escapeHint": "마지막 자물쇠를 열어라.",
    "twist": "반전 추리",
    "twistHint": "질문 두 개로 진실을 밝혀내세요.",
    "languageLabel": "이야기 언어",
    "allGames": "전체 게임",
    "eyebrow": "가상 이야기   /   추리",
    "intro": "한 장에 다섯 문제씩, 답을 고르면 진실이 드러납니다.",
    "free": "무료",
    "premium": "회원 전용",
    "noTimer": "시간 제한 없음",
    "timer": "문제당 60초",
    "begin": "{n}장 시작 →",
    "choose": "챕터 선택",
    "files": "사건 파일",
    "locked": "이 장은 프리미엄 회원 전용입니다.",
    "expired": "계속하려면 다시 로그인하세요.",
    "failure": "파일을 열 수 없습니다. 인터넷 연결을 확인하세요.",
    "plans": "프리미엄 보기",
    "signIn": "로그인",
    "retry": "다시 시도",
    "freeChapter": "무료 챕터 선택",
    "loading": "파일을 여는 중…",
    "checking": "확인 중…",
    "timeout": "시간 종료",
    "solved": "사건 해결",
    "missed": "단서를 놓쳤어요",
    "answer": "정답",
    "done": "챕터 완료",
    "nextChapter": "다음 챕터",
    "back": "사건 파일로 돌아가기",
    "next": "다음 문제"
  },
  "id": {
    "language": "Bahasa Indonesia",
    "title": "Berkas Tengah Malam",
    "strap": "Bongkar kebohongan dan cari jalan keluar.",
    "count": "600 misteri",
    "detective": "Detektif",
    "detectiveHint": "Kesaksian siapa yang janggal?",
    "horror": "Aturan ganjil",
    "horrorHint": "Salah langkah, ia melihatmu.",
    "ghost": "Kisah hantu",
    "ghostHint": "Siapa yang ikut pulang?",
    "escape": "Ruang terkunci",
    "escapeHint": "Buka kunci terakhir.",
    "twist": "Di balik kisah",
    "twistHint": "Ajukan dua pertanyaan dan ungkap kisah sebenarnya.",
    "languageLabel": "Bahasa cerita",
    "allGames": "Semua gim",
    "eyebrow": "Fiksi   /   Misteri",
    "intro": "Lima kasus per bab. Pilih jawaban untuk mengungkap kebenaran.",
    "free": "Gratis",
    "premium": "Premium",
    "noTimer": "Tanpa batas",
    "timer": "60 dtk per soal",
    "begin": "Buka bab {n} →",
    "choose": "Pilih bab",
    "files": "Berkas",
    "locked": "Bab ini khusus anggota Premium.",
    "expired": "Masuk lagi untuk melanjutkan.",
    "failure": "Berkas tidak bisa dibuka. Periksa koneksimu.",
    "plans": "Lihat Premium",
    "signIn": "Masuk",
    "retry": "Coba lagi",
    "freeChapter": "Pilih bab gratis",
    "loading": "Membuka berkas…",
    "checking": "Memeriksa…",
    "timeout": "Waktu habis",
    "solved": "Kasus terpecahkan",
    "missed": "Ada petunjuk yang terlewat",
    "answer": "Jawaban",
    "done": "Bab selesai",
    "nextChapter": "Bab berikutnya",
    "back": "Kembali ke berkas",
    "next": "Kasus berikutnya"
  }
};
 const books={
  "detective": "M16 16l6 6 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0 M6 10q0-4 4-4",
  "horror": "M1 12Q12-4 23 12Q12 28 1 12Z M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M12 2V0",
  "ghost": "M4 21V10a8 8 0 0 1 16 0v11l-4-3-4 3-4-3z M9 9v3 M15 9v3",
  "escape": "M3 22h18 M5 22V3h14v19 M5 3l10 3v16 M11 13h1",
  "twist": "M21 11a9 9 0 1 0-16 6L3 22l6-2a9 9 0 0 0 12-9Z M9 8a3 3 0 1 1 5 2l-2 2v1 M12 16h.01"
};
 const languageKey=tag=>tag==="zh-CN"?"zh":Object.hasOwn(strings,tag)?tag:"en";
 const languageTag=key=>key==="zh"?"zh-CN":key;
 let lang,file,tier,edition,chapter,timed,current,serial=0,handle=0,screen;
 const adventures=()=>root.VQMidnightAdventures;
 const storyMode=()=>tier==="free"&&edition==="story"&&!!adventures();
 const storyWords=()=>adventures().ui(lang);
 const best=new Map();
 const t=key=>strings[lang][key];
 const name=()=>t(file);
 const code=n=>String(n).padStart(2,"0");
 const own=()=>root.VQPlayer?.identityScope;
 const scope=()=>root.VQNativeSession?.identityScope;
 const allowed=()=>!root.VQNativeAge?.enabled||root.VQNativeAge.allowed();
 const active=()=>typeof mode!=="undefined"&&mode==="midnight"&&screen?.isConnected;
 function el(kind,cls,text){
  const n=doc.createElement(kind);n.className=cls;
  if(text!==undefined)n.textContent=text;return n;
 }
 function btn(label,action,cls="mn-btn",pressed){
  const n=el("button",cls,label);n.type="button";
  if(pressed!==undefined)n.setAttribute("aria-pressed",String(pressed));
  n.onclick=()=>{if(n.isConnected&&!n.disabled)action(n);};return n;
 }
 function symbol(key){
  const ns="http://www.w3.org/2000/svg", svg=doc.createElementNS(ns,"svg"),path=doc.createElementNS(ns,"path");
  svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");
  path.setAttribute("d",books[key]);svg.append(path);return svg;
 }
 function scene(){
  const n=el("span","mn-scene");n.setAttribute("aria-hidden","true");
  for(const c of ["moon","tower","door","steps","mist"])n.append(el("i","mn-"+c));return n;
 }
 function mount(){
  const entry=doc.getElementById("midnight-entry");if(!entry)return;
  const copy=strings[languageKey(locale())];
  const link=el("a","mn-banner");
  link.href=local("index.html?quiz=midnight&tier="+(source==="premium-library"?"premium":"free"));
  const words=el("span","mn-caption");
  words.append(el("small","",source==="premium-library"?copy.premium:(adventures()?.ui(languageKey(locale())).story||copy.free)),el("strong","",copy.title),el("span","",copy.strap));
  link.append(scene(),words,el("span","mn-go","↗"));entry.replaceChildren(link);
 }
 function stop(){
  ++serial;clearInterval(handle);if(current?.playing)root.VQPlayer.end(false);
  current=null;screen=null;
 }
 function open(params=new URLSearchParams()){
  stop();mode="midnight";
  const requested=params.get("stories");
  lang=languageKey(requested==="zh-CN"||Object.hasOwn(strings,requested)?requested:locale());
  file=Object.hasOwn(books,params.get("file"))?params.get("file"):"detective";
  tier=params.get("tier")==="premium"?"premium":"free";
  edition=tier==="premium"||params.get("edition")==="classic"||(!params.has("edition")&&params.has("pack"))?"classic":"story";
  chapter=Number(params.get("pack"))||1;
  if(!Number.isInteger(chapter)||chapter<1||chapter>size())chapter=1;
  timed=params.get("clock")==="1";
  lobby();
 }
 const size=()=>tier==="premium"?20:storyMode()?2:4;
 function frame(back,to,redraw){
  try{root.VQGameAudio?.setScene("midnight")}catch{}
  const wrap=el("section","mn-frame");wrap.lang=languageTag(lang);wrap.dataset.tier=tier;wrap.dataset.edition=storyMode()?"story":"classic";
  const bar=el("div","mn-nav");
  const language=el("select","mn-language");
  language.setAttribute("aria-label",t("languageLabel"));
  for(const [key,words] of Object.entries(strings)){
   const option=el("option","",words.language);
   option.lang=languageTag(key);option.value=key;option.selected=key===lang;
   language.append(option);
  }
  language.onchange=()=>{
   if(!language.isConnected||!active())return;
   lang=languageKey(language.value);redraw();
   screen?.querySelector(".mn-language")?.focus({preventScroll:true});
  };
  bar.append(btn("← "+back,to,"mn-minor"),language);wrap.append(bar);
  screen=wrap;app.replaceChildren(wrap);return wrap;
 }
 function focus(n){
  n.tabIndex=-1;n.focus({preventScroll:true});
  if(n.getBoundingClientRect().top<0||n.getBoundingClientRect().top>innerHeight*.4)
   n.scrollIntoView({block:"start",behavior:"instant"});
 }
 function toggle(items,selected,change){
  const n=el("div","mn-toggle");
  for(const [key,label] of items)n.append(btn(label,()=>change(key),"mn-btn",key===selected));
  return n;
 }
 function lobby(scroll=true){
  const oldFocus=scroll?null:[...screen?.querySelectorAll("button")||[]].indexOf(doc.activeElement);
  stop();
  const card=frame(t("allGames"),()=>home(),()=>lobby(false));
  const intro=el("div","mn-intro"),heading=el("h1","",t("title"));
  intro.dataset.file=file;
  intro.append(scene(),el("small","",t("eyebrow")),heading,
   el("p","",storyMode()?storyWords().summary:t("intro")));
  const list=el("div","mn-files");
  for(const key of Object.keys(books)){
   const n=btn("",()=>{file=key;chapter=1;lobby(false);},"mn-file",key===file);
   n.dataset.file=key;n.append(symbol(key),el("b","",t(key)),el("small","",t(key+"Hint")));list.append(n);
  }
  const controls=el("div","mn-controls");
  controls.append(toggle([["free",t("free")],["premium",t("premium")]],tier,k=>{tier=k;edition=k==="free"?"story":"classic";chapter=1;lobby(false);}),
   toggle([[false,t("noTimer")],[true,t("timer")]],timed,k=>{timed=k;lobby(false);}));
  if(tier==="free"&&adventures())controls.append(toggle([["story",storyWords().story],["classic",storyWords().classic]],edition,k=>{edition=k;chapter=1;lobby(false);}));
  const chapters=el("div",storyMode()?"mn-chapters mn-story-chapters":"mn-chapters");
  for(let i=1;i<=size();i++){
   const score=best.get([own(),file,tier,storyMode()?"story":"classic",i,timed].join("/"));
   const episode=storyMode()?adventures().get(file,i-1,lang):null;
   const n=btn(episode?episode.title+(score===undefined?"":" · "+score+"/10"):code(i)+(score===undefined?"":" · "+score+"/5"),()=>{chapter=i;lobby(false);},"mn-chip",chapter===i);
   n.dataset.pack=String(i);chapters.append(n);
  }
  const start=btn(t("begin").replace("{n}",code(chapter)),begin,"mn-start");
  card.append(intro,list,controls,el("h2","mn-choose",name()+"   /   "+(storyMode()?storyWords().choose:t("choose"))),chapters);
  if(storyMode()){
   const episode=adventures().get(file,chapter-1,lang),preview=el("article","mn-story-preview");
   const fox=el("img","mn-guide");fox.src=file==="detective"?"art-fox-detective.webp":"art-fox-lantern.webp";fox.alt="";
   const text=el("div","");text.append(el("small","",storyWords().summary),el("h3","",episode.title),el("p","",episode.intro));preview.append(fox,text);card.append(preview);
   if(episode.id==="empty-corridor"&&root.VQGameFilm)card.append(root.VQGameFilm("echo",languageTag(lang),episode.title));
   else {const location=sceneImage(episode);if(location)card.append(location);}
  }
  card.append(start);
  if(scroll)focus(heading);
  else if(oldFocus>=0)card.querySelectorAll("button")[oldFocus]?.focus({preventScroll:true});
 }
 const destination=()=>"index.html?"+new URLSearchParams({quiz:"midnight",file,tier,clock:timed?"1":"0",pack:String(chapter),stories:lang,edition:storyMode()?"story":"classic"});
 // Story artwork is deliberately illustrative, never an answer-bearing picture.
 // Exact, accessible evidence remains the localized board text. Optional
 // short reconstructions are generated only from the current stage's facts.
 const locations=new Set(["moonstone","blue-envelope","fourth-bell","empty-corridor","last-train","lantern-window","observatory","clockwork-garden","weightless-parcel","silent-applause"]);
 const mediaCopy={
  en:["Illustration · not evidence","Replay evidence","Evidence visualization"],
  zh:["场景示意 · 非物证","重播线索动画","物证可视化"],
  "zh-TW":["場景示意 · 非物證","重播線索動畫","物證視覺化"],
  es:["Ilustración · no es una prueba","Repetir la prueba visual","Visualización de la prueba"],
  "pt-BR":["Ilustração · não é uma prova","Repetir a evidência","Visualização da evidência"],
  de:["Illustration · kein Beweis","Beweis erneut ansehen","Beweisvisualisierung"],
  fr:["Illustration · pas une preuve","Rejouer l’indice","Visualisation de l’indice"],
  ja:["場面イメージ・証拠ではありません","手掛かりを再生","証拠の可視化"],
  ko:["장면 일러스트 · 증거 아님","단서 다시 재생","증거 시각화"],
  id:["Ilustrasi · bukan bukti","Putar ulang petunjuk","Visualisasi bukti"]
 };
 function sceneImage(episode){
  if(!locations.has(episode.id))return null;
  const copy=mediaCopy[lang]||mediaCopy.en,figure=el("figure","mn-location");
  const img=el("img","mn-location-img");img.src="art-mn-"+episode.id+".webp";
  img.alt="";img.width=768;img.height=432;img.decoding="async";
  img.onerror=()=>figure.hidden=true;
  figure.append(img,el("figcaption","mn-location-label",copy[0]));return figure;
 }
 function evidenceMedia(episode,index,p){
  let visual=null,animate=false;
  const make=cls=>el("div",cls);
  function timeline(parts){
   const n=make("mn-visual-timeline");
   parts.forEach((val,i)=>{const node=make("mn-visual-node");node.style.setProperty("--delay",String(i*.45)+"s");node.append(make("mn-visual-dot"),el("b","",val));n.append(node);});return n;
  }
  function clock(label,h,m){
   const n=make("mn-visual-clock"),face=make("mn-clockface");
   const hour=make("mn-clockhand mn-hour"),minute=make("mn-clockhand mn-minute");
   hour.style.setProperty("--angle",(h%12*30+m*.5)+"deg");minute.style.setProperty("--angle",m*6+"deg");
   face.append(hour,minute);n.append(face,el("b","",label));return n;
  }
  const key=episode.id+":"+index;
  if(key==="moonstone:0"){
   visual=make("mn-visual-clocks");visual.append(clock(p.board[0],21,14),clock(p.board[1],21,10));
  }else if(key==="blue-envelope:2"){
   visual=make("mn-visual-seal");visual.append(el("span","mn-seal-mark","☾ ● ●"));
  }else if(key==="fourth-bell:2"){
   // Symbols are the game's original abstract waveform notation, not real audio.
   visual=make("mn-visual-wave");
   for(const val of ["◆◆●","●▲●"]){const line=make("mn-visual-wave-line");[...val].forEach((shape,j)=>{const token=el("b","",shape);token.style.setProperty("--delay",String(j*.40+(val==="●▲●"?1.2:0))+"s");line.append(token);});visual.append(line);}animate=true;
  }else if(key==="empty-corridor:2"){
   visual=timeline(["0 ms","450 ms","900 ms"]);animate=true;
  }else if(key==="last-train:1"){
   visual=make("mn-visual-seats");
   for(const row of p.board){const n=make("mn-visual-seat");n.append(el("span","mn-seat-icon",row.includes("👤")?"👤":"—"),el("b","",row));visual.append(n);}
  }else if(key==="lantern-window:7"){
   visual=timeline(["19:00:12","19:00:20"]);animate=true;
  }else if(key==="observatory:0"){
   visual=make("mn-visual-batteries");
   p.board.forEach((row,i)=>{const n=make("mn-visual-battery"),meter=make("mn-visual-charge"),fill=make("mn-visual-charge-fill");fill.style.width=[90,0,80,100][i]+"%";meter.append(fill);n.append(meter,el("b","",row));visual.append(n);});
  }else if(key==="clockwork-garden:3"){
   visual=timeline(["→","↑","←","↓"]);animate=true;
  }else if(key==="weightless-parcel:0"){
   visual=make("mn-visual-scales");
   for(const [icon,mass] of [["📦 + ▰","4,860 g"],["▰","4,700 g"]]){const n=make("mn-visual-scale");n.append(el("span","",icon),el("b","",mass));visual.append(n);}
  }else if(key==="silent-applause:5"){
   visual=timeline(["1","2","3","4"]);animate=true;
  }
  if(!visual)return null;
  const copy=mediaCopy[lang]||mediaCopy.en,box=el("div","mn-evidence-media");
  box.append(el("small","mn-media-heading",copy[2]),visual);visual.classList.add("mn-visual-evidence");visual.setAttribute("aria-hidden","true");
  if(animate){
   const replay=btn("▶ "+copy[1],()=>{visual.classList.remove("mn-replaying");void visual.offsetWidth;visual.classList.add("mn-replaying");try{root.VQGameAudio?.evidence(episode.id)}catch{} },"mn-media-replay");
   box.append(replay);
  }
  return box;
 }
 function begin(){
  if(!active()||doc.hidden)return;
  const dest=destination();
  const view=screen;
  const resume=()=>{if(view===screen&&active())begin();};
  if(!root.VQPlayer?.require(resume,dest))return;
  if(!allowed()||!own())return;
  const r={owner:own(),scope:scope(),i:0,score:0,playing:false,serial:++serial};
  current=r;
  if(storyMode()){
   r.story=true;r.playing=true;r.recovered=[];r.submitted=false;r.input="";
   root.VQPlayer.begin("logic","home",10);storyLoad(r);
  }else load(r);
 }
 function valid(r){
  return r===current&&r.serial===serial&&active()&&own()===r.owner&&scope()===r.scope&&allowed();
 }
 async function guard(r,action){
  if(!active()||doc.hidden||current!==r||r.checking)return;
  // The native signal expires while a player is reading. Pause and re-check
  // the same account before continuing. Never transfer play to another user.
  if(!allowed()&&r.scope===scope()){
   r.checking=true;const view=screen;view.inert=true;
   try{
    await root.VQNativeAge.guard({interactive:true});
    if(r!==current||!active()||doc.hidden||scope()!==r.scope)return;
    await root.VQPlayer.ensure();
   }catch{if(current===r&&active())lobby();return;}
   finally{r.checking=false;view.inert=false;}
  }
  if(r!==current||!active()||doc.hidden)return;
  if(!valid(r)){lobby();return;}
  action();
 }
 function failed(r,err,retry){
  if(!active()||r!==current)return;
  clearInterval(handle);
  const locked=err.status===403,signIn=err.status===401||err.message==="session_changed";
  const card=frame(t("files"),()=>lobby(),()=>failed(r,err,retry));
  const title=el("h2","",locked?t("locked"):
   signIn?t("expired"):t("failure"));
  const link=el("a","mn-start",locked?t("plans"):t("signIn"));
  link.href=local(locked?"plans.html":"member-login.html?next="+encodeURIComponent(destination()));
  card.append(title,locked||signIn?link:btn(t("retry"),()=>guard(r,retry),"mn-start"));
  if(locked)card.append(btn(t("freeChapter"),()=>{tier="free";chapter=1;lobby();},"mn-minor"));
  focus(title);
 }
 function storyLoad(r){
  if(!valid(r))return;
  clearInterval(handle);r.input="";r.submitted=false;r.choice=null;r.remaining=60000;
  storyRender(r,true);
  if(timed){
   let last=performance.now();
   handle=setInterval(()=>{
    const now=performance.now(),delta=now-last;last=now;
    if(doc.hidden||r.submitted||r.checking)return;
    if(!valid(r)){void guard(r,()=>{});return;}
    r.remaining=Math.max(0,r.remaining-delta);
    const timer=screen.querySelector(".mn-clock");if(timer)timer.textContent=Math.ceil(r.remaining/1000)+"s";
    if(!r.remaining)storySubmit(r,null);
   },200);
  }
 }
 function storySubmit(r,value){
  if(!valid(r)||r.submitted)return;
  clearInterval(handle);
  const episode=adventures().get(file,chapter-1,lang),p=adventures().puzzle(episode,r.i);
  r.submitted=true;r.choice=value;r.correct=value===p.solution;
  if(r.correct)r.score++;
  root.VQPlayer.answer(r.correct,value===null);
  if([1,3,5,7].includes(r.i))r.recovered.push(r.i>>1);
  if(r.i===9){
   r.playing=false;root.VQPlayer.end(true);
   const key=[r.owner,file,tier,"story",chapter,timed].join("/");
   best.set(key,Math.max(r.score,best.get(key)||0));
  }
  storyRender(r,false,true);
 }
 function storyRender(r,scroll=false,showAnswer=false){
  const episode=adventures().get(file,chapter-1,lang),w=storyWords(),p=adventures().puzzle(episode,r.i);
  const card=frame(t("files"),()=>lobby(),()=>storyRender(r));
  const top=el("div","mn-story-head"),fox=el("img","mn-guide");
  fox.src=file==="detective"?"art-fox-detective.webp":"art-fox-lantern.webp";fox.alt="";
  const meta=el("div","");meta.append(el("small","",lang==="zh"?"剧情向导 · 折纸狐奇奇":lang==="zh-TW"?"劇情嚮導 · 摺紙狐奇奇":w.guide),el("h1","",episode.title),el("p","",name()+" · "+(r.i+1)+" / 10"));
  top.append(fox,meta);if(timed&&!r.submitted)top.append(el("span","mn-clock",Math.ceil(r.remaining/1000)+"s"));
  const progress=el("div","mn-story-progress");progress.setAttribute("role","progressbar");progress.setAttribute("aria-valuenow",String(r.i+(r.submitted?1:0)));progress.setAttribute("aria-valuemin","0");progress.setAttribute("aria-valuemax","10");
  for(let i=0;i<10;i++){const node=el("i","");if(i<r.i||(i===r.i&&r.submitted))node.classList.add("complete");else if(i===r.i)node.classList.add("current");progress.append(node);}
  card.append(top,progress);
  const storyText=el("section","mn-story-context");if(r.i%2===0){const location=sceneImage(episode);if(location)storyText.append(location);}storyText.append(el("p","",episode.intro));
  if(r.recovered.length){
   const ledger=el("details","mn-evidence"),summary=el("summary","",w.evidence+" · "+r.recovered.length+" / 4"),items=el("ol","");
   ledger.open=r.i>=8||r.submitted&&r.i%2===1;
   for(const index of r.recovered)items.append(el("li","",episode.evidence[index]));
   ledger.append(summary,items);storyText.append(ledger);
  }
  // A case notebook retains the recovered records in their original order;
  // current choices and the finale are never included before submission.
  if(r.i>0||r.submitted&&r.i<9){
   const records=el("details","mn-evidence mn-notebook"),max=Math.min(9,r.i+(r.submitted?1:0));
   records.append(el("summary","",w.proof+" · "+max+" / 9"));
   const list=el("ol","");
   for(let index=0;index<max;index++){
    const entry=adventures().puzzle(episode,index),item=el("li","");
    item.append(el("span","mn-notebook-prompt",entry.prompt),el("b","mn-notebook-answer",adventures().proof(entry)));list.append(item);
   }
   records.append(list);storyText.append(records);
  }
  card.append(storyText);
  const challenge=el("section","mn-story-board");
  challenge.append(el("small","",r.i===9?w.deduce:w.lock),el("h2","mn-prompt",p.prompt||w["p"+r.i]));
  const media=evidenceMedia(episode,r.i,p);if(media)challenge.append(media);
  for(const row of p.board)challenge.append(el("div","mn-record",row));
  if(p.kind==="choice"){
   const choices=el("div","mn-options");
   for(const [index,o] of p.options.entries()){
    const val=typeof o==="string"?o:o.value, label=typeof o==="string"?o:o.text;
    const n=btn("",()=>guard(r,()=>storySubmit(r,val)),"mn-option");
    n.append(el("b","",String.fromCharCode(65+index)),el("span","",label));n.disabled=r.submitted;
    if(r.submitted&&val===p.solution)n.classList.add("mn-right");
    else if(r.submitted&&val===r.choice)n.classList.add("mn-wrong");
    choices.append(n);
   }challenge.append(choices);
  }else{
   const input=el("div","mn-input-display",r.input||"—");input.setAttribute("aria-live","polite");
   const keys=el("div",p.kind==="code"?"mn-keypad":"mn-sequence");
   const max=p.solution.length;
   const update=()=>{input.textContent=r.input||"—";submit.disabled=r.submitted||r.input.length===0;};
   for(const v of p.kind==="code"?["1","2","3","4","5","6","7","8","9","0"]:p.options){
    const n=btn(v,()=>guard(r,()=>{
     const next=p.kind==="code"?r.input+v:(r.input?r.input+" ":"")+v;
     if(next.length<=max&&(!p.options||!r.input.split(" ").includes(v))){r.input=next;update();}
    }),"mn-key");n.disabled=r.submitted;keys.append(n);
   }
   const actions=el("div","mn-input-actions"),clear=btn(w.clear,()=>guard(r,()=>{r.input="";update();}),"mn-minor");
   const submit=btn(w.submit,()=>guard(r,()=>storySubmit(r,r.input)),"mn-btn");clear.disabled=r.submitted;submit.disabled=r.submitted||!r.input;
   actions.append(clear,submit);challenge.append(input,keys,actions);
  }
  card.append(challenge);
  if(r.submitted){
   const box=el("section","mn-truth");box.dataset.outcome=r.correct?"correct":"review";
   box.append(el("strong","",r.choice===null?t("timeout"):r.correct?t("solved"):t("missed")));
   if(r.i<9){
    const solution=adventures().proof(p);
    box.append(el("p","",w.proof+" · "+solution));
    if([1,3,5,7].includes(r.i))box.append(el("p","",episode.evidence[r.i>>1]));
    box.append(btn(w.continue+" →",()=>guard(r,()=>{r.i++;storyLoad(r);}),"mn-start"));
   }else{
    box.classList.add("mn-ending");box.append(el("h2","",w.truth),el("p","",episode.ending),el("p","",t("done")+" · "+r.score+" / 10"));
    const link=el("a","mn-start mn-upgrade",w.premium+" →");link.href=local("plans.html");
    const offer=el("div","mn-offer");offer.append(el("strong","",w.benefit),link);box.append(offer);
    if(chapter<2)box.append(btn(w.next.trim()+" →",()=>guard(r,()=>{chapter++;lobby();}),"mn-minor"));
    box.append(btn(t("back"),()=>lobby(),"mn-minor"));
   }
   card.append(box);if(showAnswer)focus(box);
  }
  root.VQQuestionFeedback?.attach(card,{surface:"midnight",mode:"midnight-"+file,questionRef:"mnf3-"+episode.id+"-"+String(r.i+1).padStart(2,"0"),locale:languageTag(lang),timed:timed&&!r.submitted});
  if(scroll)focus(top);
 }
 async function load(r){
  const at=(chapter-1)*5+r.i;
  r.id=(tier==="premium"?"mn1-":"mnf1-")+file+"-"+String(at+1).padStart(3,"0");
  const card=frame(t("files"),()=>lobby(),()=>{});
  card.querySelector(".mn-language").hidden=true;
  card.append(el("p","",t("loading")));
  try{
   const data=tier==="premium"?await root.VQPlayer.midnightCase(r.id,-1,r.owner):root.VQMidnightFree[file][at];
   if(!valid(r)){if(current===r&&active())lobby();return;}
   if(!Object.keys(strings).every(key=>data?.q?.[key]?.[1]?.length===4))throw Error("missing_case");
   if(!r.playing){root.VQPlayer.begin(tier==="premium"?"premium":"logic","home",5);r.playing=true;}
   r.q=data.q;r.a=null;r.choice=null;r.revealed=new Set();r.busy=false;r.remaining=60000;
   render(r,true);
   if(timed){
    let last=performance.now();
    handle=setInterval(()=>{
     const now=performance.now(),delta=now-last;last=now;
     if(doc.hidden||r.busy||r.a||r.checking)return;
     if(!valid(r)){void guard(r,()=>{});return;}
     r.remaining=Math.max(0,r.remaining-delta);
     const timer=screen.querySelector(".mn-clock");if(timer)timer.textContent=Math.ceil(r.remaining/1000)+"s";
     if(!r.remaining)answer(r,-1);
    },200);
   }
  }catch(err){failed(r,err,()=>load(r));}
 }
 async function answer(r,choice){
  if(!valid(r)||r.busy||r.a)return;
  clearInterval(handle);r.busy=true;r.choice=choice;
  for(const node of screen.querySelectorAll(".mn-option,.mn-clue"))node.disabled=true;
  const status=screen.querySelector(".mn-status");
  if(status)status.textContent=t("checking");
  try{
   const data=tier==="premium"?await root.VQPlayer.midnightCase(r.id,Math.max(0,choice),r.owner):root.VQMidnightFree[file][(chapter-1)*5+r.i];
   if(!valid(r)){if(current===r&&active())lobby();return;}
   if(!Number.isInteger(data?.a?.k)||!Object.keys(strings).every(key=>data.a[key]))throw Error("missing_answer");
   r.a=data.a;r.busy=false;
   const correct=choice===r.a.k;
   if(correct)r.score++;
   root.VQPlayer.answer(correct,choice<0);
   if(r.i===4){
    r.playing=false;root.VQPlayer.end(true);
    const key=[r.owner,file,tier,"classic",chapter,timed].join("/");
    best.set(key,Math.max(r.score,best.get(key)||0));
   }
   render(r,false,true);
  }catch(err){
   r.busy=false;failed(r,err,()=>answer(r,choice));
  }
 }
 function render(r,scroll=false,showAnswer=false){
  const card=frame(t("files"),()=>lobby(),()=>render(r));
  const [prompt,options,clues]=r.q[lang];
  const top=el("div","mn-row");
  top.append(symbol(file),el("b","",name()+"   /   "+code(chapter)+"   ·   "+(r.i+1)+" / 5"));
  if(timed&&!r.a)top.append(el("span","mn-clock",Math.ceil(r.remaining/1000)+"s"));
  const question=el("h2","mn-prompt",prompt);
  card.append(top,question);
  if(clues.length){
   const asks=el("div","mn-asks");
   for(const [i,label] of clues.entries()){
    const end=Math.max(label.lastIndexOf("?"),label.lastIndexOf("？"))+1;
    const visible=r.a||r.revealed.has(i);
    const ask=btn((visible?"✓ ":"＋ ")+(visible?label:label.slice(0,end)),()=>guard(r,()=>{
     r.revealed.add(i);render(r);screen.querySelectorAll(".mn-clue")[i]?.focus();
    }),"mn-clue");
    ask.disabled=!!visible||r.busy;asks.append(ask);
   }
   card.append(asks);
  }
  const answers=el("div","mn-options");
  for(const [i,text] of options.entries()){
   const n=btn("",()=>guard(r,()=>answer(r,i)),"mn-option");
   const good=i===r.a?.k,miss=r.a&&r.choice===i&&!good;
   n.append(el("b","",good?"✓":miss?"✕":"ABCD"[i]),el("span","",text));
   n.disabled=!!r.a||r.busy;
   if(good||miss)n.classList.add(good?"mn-right":"mn-wrong");
   answers.append(n);
  }
  const status=el("div","mn-status",r.busy?t("checking"):"");status.setAttribute("role","status");
  card.append(answers,status);
  if(r.a){
   const box=el("section","mn-truth");
   box.append(el("strong","",r.choice<0?t("timeout"):r.choice===r.a.k?t("solved"):t("missed")),
    el("p","",t("answer")+" · "+options[r.a.k]),el("p","",r.a[lang]));
   if(r.i===4){
    box.append(el("h2","",t("done")+"   "+r.score+" / 5"));
    if(tier==="free"){const upgrade=el("a","mn-start mn-upgrade",t("plans")+" →");upgrade.href=local("plans.html");box.append(upgrade);}
    if(chapter<size())box.append(btn(t("nextChapter")+" →",()=>guard(r,()=>{chapter++;begin();}),"mn-start"));
    box.append(btn(t("back"),()=>lobby(),"mn-minor"));
   }else box.append(btn(t("next")+" →",()=>guard(r,()=>{r.i++;load(r);}),"mn-start"));
   card.append(box);if(showAnswer)focus(box);
  }
  root.VQQuestionFeedback?.attach(card,{surface:"midnight",mode:"midnight-"+file,questionRef:r.id,locale:languageTag(lang),timed:timed&&!r.a});
  if(scroll)focus(top);
 }
 function interrupt(){if(current&&active())lobby(false);}
 root.addEventListener("vq:native-session-changed",()=>{if(current&&scope()!==current.scope)interrupt();});
 root.addEventListener("vq:native-age-state",()=>{if(!allowed()&&!current?.checking)interrupt();});
 root.addEventListener("pagehide",interrupt);
 if(source!=="index")mount();
 root.VQMidnight=Object.freeze({mount,open,stop});
})();
