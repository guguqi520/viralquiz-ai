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
  endScene?.();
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
  endScene?.();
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
   const prologue=root.VQGameFilm?.(episode.id==="empty-corridor"?"echo":episode.id,languageTag(lang),episode.title);
   const location=prologue||sceneImage(episode);if(location)card.append(location);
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
 // A stage owns its diagrams, shot boundaries and labels. Only trusted static
 // drawing functions feed the SVG. Neither account nor answer data enter it.
 const guide={
  en:["Inspect evidence","Pin","Unpin","Zoom","Fit","Scene replay","Back to evidence","Clip unavailable. All evidence is below.","Compare the views. Choose your answer below.","Original records","Pinned","Scene only · silent"],
  zh:["勘查证物","固定对照","取消固定","放大","还原","回看现场","返回证物","片段暂不可用。下方可查看全部记录。","切换图证比对细节，在下方作答。","原始记录","已固定","剧情片段 · 静音"],
  "zh-TW":["勘查物證","固定比對","取消固定","放大","還原","重看現場","返回物證","片段暫時無法播放。下方可查看完整記錄。","切換圖證比對細節，在下方作答。","原始記錄","已固定","劇情片段 · 靜音"],
  es:["Examinar pistas","Fijar","Soltar","Ampliar","Ajustar","Ver escena","Volver a las pistas","Vídeo no disponible. Consulta los datos abajo.","Compara las vistas y responde debajo.","Registros originales","Fijada","Escena sin sonido"],
  "pt-BR":["Examinar pistas","Fixar","Desafixar","Ampliar","Ajustar","Rever cena","Voltar às pistas","Vídeo indisponível. Confira os dados abaixo.","Compare as imagens e responda abaixo.","Registros originais","Fixada","Cena sem som"],
  de:["Spuren prüfen","Anheften","Lösen","Vergrößern","Einpassen","Szene ansehen","Zurück zu den Spuren","Video nicht verfügbar. Alle Daten stehen unten.","Vergleiche die Bilder und antworte unten.","Originaldaten","Angeheftet","Szene ohne Ton"],
  fr:["Examiner les indices","Épingler","Détacher","Agrandir","Ajuster","Revoir la scène","Retour aux indices","Vidéo indisponible. Consulte les données ci-dessous.","Compare les vues et réponds en dessous.","Relevés originaux","Épinglé","Scène sans son"],
  ja:["証拠を調べる","固定","固定解除","拡大","元に戻す","場面を再生","証拠に戻る","再生できません。下の記録をご覧ください。","図を切り替えて比べ、下で回答しましょう。","元の記録","固定中","場面映像・音声なし"],
  ko:["증거 조사","고정","고정 해제","확대","원래 크기","장면 재생","증거로 돌아가기","영상을 볼 수 없습니다. 아래 기록을 확인하세요.","그림을 바꿔 보며 비교한 뒤 아래에서 답하세요.","원본 기록","고정됨","무음 장면"],
  id:["Periksa bukti","Sematkan","Lepas","Perbesar","Sesuaikan","Putar adegan","Kembali ke bukti","Klip tidak tersedia. Lihat catatan di bawah.","Bandingkan tampilan dan jawab di bawah.","Catatan asli","Disematkan","Adegan tanpa suara"]
 };
 const moonTimes=adventures()?.calibration||[];
 const clockSources={
  en:['Camera','Museum clock'],zh:['监控','博物馆标准钟'],'zh-TW':['監視器','博物館標準鐘'],
  es:['Cámara','Museo'],'pt-BR':['Câmera','Museu'],de:['Kamera','Museumsuhr'],
  fr:['Caméra','Musée'],ja:['監視カメラ','館内の標準時計'],ko:['감시 카메라','박물관 표준시계'],id:['Kamera','Jam museum']
 };
 const exhibits=(()=>{
  const esc=t=>String(t).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const label=(x,y,t,size=15,fill="#f3f7ff",anchor="middle")=>`<text x="${x}" y="${y}" font-family="ui-monospace,monospace" font-weight="700" font-size="${size}" fill="${fill}" text-anchor="${anchor}">${esc(t)}</text>`;
  const stroke=(x,y,a,b,c="#69e6d9",w=2)=>`<line x1="${x}" y1="${y}" x2="${a}" y2="${b}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
  const rect=(x,y,w,h,fill="#142d42",r=7,c="none")=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${c}"/>`;
  const dot=(x,y,r,fill="#69e6d9",c="none")=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${c}"/>`;
  // Hand-drawn evidence. A plate displays the observation, never the expected response.
const detective = (() => {
  const ink='#0d1930',ivory='#fff1d2',mint='#85e6e3',gold='#f9c877',blue='#97c8ff',rust='#ff987f',frost='#cff7ff',
    tag=(n)=>'ABCD'[n],
    series=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join(''),
    path=(d,fill='none',c='none',w=1)=>`<path d="${d}" fill="${fill}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`,
    put=(x,y,content,k=1,angle=0)=>`<g transform="translate(${x} ${y}) rotate(${angle}) scale(${k})">${content}</g>`,
    arrow=(x,y,end,c=mint)=>stroke(x,y,end-4,y,c,1.8)+path(`M${end-7} ${y-5}l7 5-7 5Z`,c),
    dial=(x,y,time,k=1,col=gold)=>{
      const [h,m]=time.split(':').map(Number);
      return put(x,y,dot(0,0,47,'#071523',col)+dot(0,0,43,'#182336','#806543')+
        series(60,i=>put(0,0,stroke(0,-41,0,i%5?-38:-34,i%5?'#6e829b':col,i%5?1:2),1,6*i))+
        put(0,0,stroke(0,5,0,-22,ivory,4),1,h*30+m*.5)+put(0,0,stroke(0,7,0,-33,col,2.6),1,m*6)+dot(0,0,4,col),k)
    },
    gem=(x,y,k=1)=>put(x,y,path('M-30 0 -17 -15 17 -15 30 0 0 25Z','#6493c2',frost,1.4)+path('M-30 0H30L10 2 0 25-10 2Z','#bad9ff',frost)+path('M-17 -15 -10 2 0 -15 10 2 17 -15M-10 2H10L0 25','#82c6d8',frost)+path('M-6 -16h12M0 -22v12','none',ivory,2),k),
    lock=(x,y,k=1)=>put(x,y,path('M-10 0V-8a10 10 0 0 1 20 0V0','none',gold,4)+rect(-16,-3,32,24,'#3b302b',4,gold)+dot(0,6,4,gold)+stroke(0,9,0,14,gold,3),k),
    cam=(x,y,k=1)=>put(x,y,path('M-29 -15H20L11 5H-24Z','#1d435a',mint,2)+path('M19 -11 27 -9 21 7 13 4Z',mint)+path('M-4 6v10h-21v-6','none',mint,3)+dot(-17,-6,3,rust),k,12),
    seal=(x,y,sym,c=mint,k=1)=>put(x,y,sym==='▲'?path('M0 -11 11 9H-11Z',c):sym==='◆'?path('M0 -12 12 0 0 12-12 0Z',c):dot(0,0,10,c),k),
    card=(x,y,w,h,c=gold)=>rect(x+3,y+3,w,h,'#050e1a',8)+rect(x,y,w,h,'#192739',7,c)+series(2,i=>dot(x+10+i*(w-20),y+10,2,c)),
    tab=(t,x,y,c=gold)=>dot(x,y,13,ink,c)+label(x,y+5,t,15,c),
    barcode=(x,y,w=142)=>series(35,i=>rect(x+i*w/35,y,(1+((i*i+3*i)%5))*.68,12+i%3,'#86a2bb',0)),
    clockBoard=focus=>moonTimes.map((time,n)=>{
      const y=36+66*n,tone=n?gold:mint,source=(clockSources[lang]||clockSources.en)[n];
      return rect(5,y-30,310,60,n===focus?'#193047':ink,8,n===focus?tone:'#40546b')+
        (n?dial(38,y,time,.54,gold):cam(38,y,.84))+
        label(132,y+6,source,16,ivory)+label(259,y+9,time,27,tone);
    }).join(''),
    sourceLabel=(x,y,v,t,k=1)=>put(x,y,path('M-65 -19H48L65 0 48 19H-65Z','#1d4055',mint)+dot(50,0,3,ink,mint)+label(-24,7,v,20)+seal(23,0,t),k),
    vault=(i)=>{
      const [v,t,n]=[['G-17','◆','036'],['G-17','◆','063'],['R-17','◆','063'],['G-17','●','063']][i];
      return lock(40,31,.8)+label(149,38,'G-17',20,gold)+seal(205,31,'◆',gold,.8)+label(252,38,'063',20,gold)+stroke(23,55,297,55,'#45617e',1)+card(25,66,269,54,mint)+tab(tag(i),52,93,mint)+label(128,101,v,22)+seal(190,93,t)+label(245,101,n,22)
    },
    permit=(i)=>{
      const [v,a,b]=[['R-08',0,10],['G-17',20,30],['R-17',20,40],['R-08',20,30]][i],
       stamp=n=>n<10?'20:'+String(50+n):'21:'+String(n-10).padStart(2,'0');
      return card(12,9,296,117)+tab(tag(i),39,39)+label(95,46,v,20,ivory)+label(224,45,stamp(a)+'–'+stamp(b),16,mint)+
       stroke(39,82,281,82,'#53637a',2)+series(9,j=>stroke(40+30*j,76,40+30*j,88,ivory,1))+
       rect(40+6*a,78,(b-a)*6,8,mint,4)+path('M178 62h12l-6 8Z',gold)+stroke(184,71,184,99,gold,2)+label(184,115,'21:14',14,gold)
    },
    signature=i=>card(30,16,260,106)+tab(tag(i),56,43)+label(154,42,'D  /  S-09',16,gold)+stroke(52,99,263,99,'#53637a',1)+
       path(['M59 95Q99 34 105 67T64 79Q80 104 124 82L136 76Q141 90 161 72','M61 96C118 23 113 108 74 83L132 66 105 96 155 77','M60 91C131 32 89 102 69 75Q100 65 106 81T155 81','M56 91Q118 47 89 72T130 85L115 63 155 86'][i],'none',mint,2.1)+label(221,90,['S-90','G-09','S-09','R-08'][i],22),
    moon=[
      clockBoard,
      i=>cam(50,39,.72)+label(114,48,'21:18',22,mint)+label(225,48,'− 4 min',18,gold)+stroke(32,62,283,62,'#47617d',1)+dial(72,98,['21:22','21:14','21:18','21:10'][i],.63)+label(195,108,['21:22','21:14','21:18','21:10'][i],28,ivory)+tab('?',271,98,gold),
      i=>gem(74,34,.92)+sourceLabel(197,35,'M-42','▲')+stroke(35,63,285,63,'#42657d',1)+tab(tag(i),50,97)+sourceLabel(184,97,i%3?'M-42':'M-24',i%2?'●':'▲',1.32),
      i=>card(21,17,278,102,mint)+barcode(52,37,207)+label(85,91,['M-24','M-42','M-61','M-81'][i],22)+arrow(129,83,181,gold)+label(233,91,['G-17','R-08','R-17','G-08'][i],22,mint),
      vault,
      i=>rect(62,93,196,34,'#163347',7,mint)+rect(98,97,124,26,ink,4)+label(160,117,i?'124 g':'86 g',21,mint)+path('M50 83H270L254 92H66Z','#617f91',frost)+(i?path('M103 33 128 18H218L193 33ZM103 33V80H193V33ZM193 33 218 18V64L193 80Z','#26445a',mint,1.6)+lock(148,53,.84):gem(160,49,1.31)),
      permit,signature,
      i=>tab(['C','A','B'][i],36,28)+dial(99,71,['21:14','20:52','21:10'][i],.98)+[rect(191,57,56,9,'#283957',2,frost)+path('M184 56Q190 45 194 25Q195 21 201 21H237Q243 21 244 25Q248 45 254 56L244 53L231 57L214 52L202 57Z','#295a74',mint,1.8)+path('M197 31H241M205 36L201 52M218 36L214 50M233 36L240 50','none',frost,1.4),lock(219,42,.88),card(192,23,54,35,mint)+stroke(201,41,237,41,mint)][i]+label(220,101,['21:14','20:52','21:10'][i],24),
      i=>[cam(42,37,.73)+label(113,46,'21:14',19,mint)+dial(44,99,'21:10',.61)+label(113,107,'21:10',19,gold)+label(232,81,'+ 4 min',23),moon[3](1),vault(1),signature(2)][i]
    ];
  const wax=(x,y,type=2,k=1)=>{
    const marks=['om','smm','omm','mom'][type];
    return put(x,y,path('M-43 -12Q-37 -30 -26 -34T-6 -41Q8 -48 20 -37T41 -15Q48 -2 40 16T14 42Q-2 49 -18 38T-42 17Q-47 4 -43 -12Z','#203c95',blue,1.3)+dot(0,0,36,'#294a9a','#709bfe')+dot(0,0,32,'#173475','#5a8bde')+
      [...marks].map((m,i)=>put((i-(marks.length-1)*.5)*17,0,m==='o'?path('M6 -12A13 13 0 1 0 6 12Q-9 1 6 -12Z',ivory):m==='s'?path('M0 -11 3 -4 11 -3 5 2 7 11 0 7 -7 11 -5 2 -11 -3 -3 -4Z',ivory):dot(0,0,3.8,ivory))).join(''),k)
  },
  letter=(x,y,k=1,type=2)=>put(x,y,rect(-66,-42,132,84,'#224c86',4,blue)+path('M-64 39 -11 -3 11 -3 64 39','#326499',blue)+path('M-64 -40 0 8 64 -40Z','#447bb3','#b4ddff',1.6)+wax(0,6,type,.42),k),
  hotelRow=(i,key,t,sym)=>{
    const grid=series(5,j=>stroke(28,25+22*j,292,25+22*j,'#27445f',1));
    return rect(14,11,292,116,'#172845',5,'#506380')+grid+series(6,j=>dot(22+55*j,15,2,gold))+tab(tag(i),45,69,blue)+label(113,77,key,19,ivory)+label(253,77,t,19,ivory)+(sym.length===1?label(180,77,sym,23,gold):wax(180,69,sym==='moon'?2:1,.61))
  },
  floorZone=i=>{
    const ends=[[201,209],[210,214],[215,219],[220,229]][i],n=ends[1]-ends[0]+1, w=242/n;
    return tab(tag(i),40,30,gold)+label(146,37,ends.join('–'),20,ivory)+label(260,36,'217',18,blue)+
    series(n,j=>rect(39+j*w,57,w-2,36,'#294562',1,blue)+stroke(43+j*w,92,45+j*w,86,blue,1.6))+
    stroke(31,103,287,103,gold,1.6)+series(16,j=>rect(37+j*16,109,7,7,'#253d5b',1))
  },
  hotel=[
    i=>tab(tag(i),24,20,blue)+letter(83,61,.69)+label(83,118,['18:12','18:03','18:09','18:20'][i],21,ivory)+stroke(160,19,160,122,'#435e83',1)+lock(233,58,1.49)+label(233,118,'18:05',21,gold),
    i=>dial(84,68,i?'18:05':'18:03',1.12,blue)+(i?lock(224,42,1.12):letter(224,42,.61))+label(224,105,i?'18:05':'18:03',26,ivory),
    i=>letter(80,65,1.06)+wax(80,71,2,.72)+stroke(160,20,160,118,'#49607e',1)+tab(tag(i),181,26,gold)+wax(241,68,i,1.19),
    i=>wax(70,69,i,.97)+tab(tag(i),21,22,gold)+arrow(126,68,185,gold)+card(199,26,81,85,blue)+label(240,82,['D','F','L','D'][i],36,ivory),
    floorZone,
    i=>letter(72,45,.74)+label(72,112,'217',27,ivory)+rect(158,13,132,112,'#19334d',8,'#7890a7')+
      series(4,j=>{const x=195+58*(j%2),y=94-51*Math.floor(j/2);return dot(x,y,21,i===j?'#225b99':ink,i===j?ivory:'#52718c')+label(x,y+7,1+j,20,i===j?ivory:blue)}),
    i=>hotelRow(i,i===1?'L-271':'L-217',i===0?'18:30':'18:03',i===2?'star':'moon'),
    i=>hotelRow(i,i===2?'L-271':'L-217',['18:30','18:03','18:03','18:01'][i],['I','R','R','I'][i]),
    i=>tab(['A','C','B'][i],39,28,blue)+dial(100,68,['18:05','17:46','18:03'][i],1,blue)+[lock(224,42,1.12),letter(224,40,.52)+dot(237,43,18,'none',gold)+stroke(250,57,267,75,gold,4),letter(224,42,.58)][i]+label(224,109,['18:05','17:46','18:03'][i],23,ivory),
    i=>[hotel[0](1),hotel[3](2),floorZone(2),hotel[7](1)][i]
  ];
  const bellIcon=(x,y,k=1)=>put(x,y,dot(0,-23,6,ink,gold)+dot(0,18,7,gold)+path('M-24 16Q-17 11 -17 -4A17 17 0 1 1 17 -4Q17 11 24 16ZM-20 10H20','#724638',gold,2.2)+path('M-10 -5Q-9 -12 -5 -12M-28 -14Q-33 0 -28 8M28 -14Q33 0 28 8','none',ivory,2.7),k),
  speaker=(x,y,k=1,c=rust)=>put(x,y,rect(-25,-31,50,62,'#242237',6,c)+dot(0,-17,6,ink,c)+dot(0,9,16,ink,c)+dot(0,9,7,'#494256',c)+series(4,i=>dot(19*(i%2?1:-1),25*(i>1?1:-1),1.5,c)),k),
  mic=(x,y,k=1,c=mint)=>put(x,y,rect(-10,-25,20,35,ink,10,c)+path('M-16 -5v6a16 16 0 1 0 32 0v-6M0 17v8M-10 25h20','none',c,2.5)+series(4,j=>stroke(-6,-17+j*6,6,-17+j*6,c,1.6)),k),
  trace=(x,y,kind,c=rust)=>put(x,y,series(27,j=>{
    const delta=Math.abs(j-13)/13,amp=(kind==='◆'?1-delta:kind==='▲'?j/26:Math.sqrt(1-delta*delta))*18+1;
    return stroke(2*j-26,-amp,2*j-26,amp,c,1.2)
  })+seal(0,37,kind,gold,.77)),
  module=(x,y,c=rust)=>put(x,y,rect(-40,-30,80,60,'#171e2f',5,c)+series(5,j=>stroke(12*j-24,-39,12*j-24,-30,c,3)+stroke(12*j-24,30,12*j-24,39,c,3))+dot(-32,-22,2,c)),
  restart=(x,y,c=rust)=>put(x,y,path('M9 -12A15 15 0 1 0 15 0M-2 -11H10V-23','none',c,3)),
  stampBell=(time,k,stamp)=>bellIcon(75,57,1.13)+label(75,115,'× 3',17,gold)+rect(128,16,167,104,'#261e2f',9,'#a8665e')+series(16,j=>stroke(142+j*9,82,142+j*9,j%5?91:99,gold,1.2))+dot(142+k*9,82,5,rust)+label(211,63,time,30,ivory)+(stamp?tab(stamp,25,24,rust):label(211,113,'5 min',13,gold)),
  circuit=(n,v)=>speaker(64,63,.96)+label(64,119,n,18,rust)+stroke(95,61,132,61,rust,2)+path('M132 61h11l6 -9 10 18 6 -9h42','none',rust,2)+series(3,j=>dot(106+j*11,61,2.2,ivory))+module(238,61)+label(238,68,v,20,ivory),
  bell=[
    i=>stampBell(['20:00','20:05','20:10','20:13'][i],[0,5,10,13][i]),
    i=>stampBell(['20:10','20:00','20:05'][i],[10,0,5][i],tag(i)),
    i=>mic(45,45,.8,rust)+tab(tag(i),45,103,rust)+rect(77,15,222,108,'#201d2f',7,'#824e4a')+stroke(90,58,288,58,'#94554c',1)+series(3,j=>trace(120+68*j,58,['◆◆●','●●▲','●▲●','▲●●'][i][j])),
    i=>circuit(i+1,['T-02','T-02','P-07','P-09'][i]),
    i=>module(72,69)+label(72,76,'P-07',20,gold)+stroke(112,69,135,69,rust,2)+dot(139,69,4,ink,rust)+stroke(142,68,175,i?69:45,rust,2)+dot(176,69,4,ink,rust)+stroke(181,69,210,69,rust,2)+dot(251,56,25,i?'#4a3536':ink,rust)+(i?restart(251,56,gold):path('M242 47 260 65M260 47 242 65','none',rust,3))+label(247,116,i?'20:13':'20:11',21,ivory),
    i=>tab(tag(i),39,32,rust)+module(104,70)+label(104,77,['T-02','P-07','P-09','P-07'][i],20,gold)+stroke(145,71,184,71,rust,2)+bellIcon(238,43,.85)+label(238,100,i===1?'20:10':'20:13',23,ivory),
    i=>card(16,12,288,114,rust)+series(12,j=>dot(49+20*j,30,2.3,'#8c676a'))+label(88,81,['20:00','20:05','20:10','20:13'][i],24,ivory)+arrow(141,72,178,rust)+rect(192,46,81,51,ink,4,rust)+label(233,82,i===3?'07':'01',29,gold),
    i=>tab(tag(i),38,31,rust)+['rr7','r77','r7','77'][i].split('').map((t,j,arr)=>{
       const x=164+83*(j-(arr.length-1)/2);
       return rect(x-35,36,70,69,'#211f30',6,'#a57165')+(t==='r'?restart(x,71):label(x,80,'07',26,gold))
    }).join(''),
    i=>tab(['C','A','B'][i],34,31,rust)+[bellIcon(81,70,.94),module(91,70,rust)+path('M81 60 101 80M101 60 81 80','none',rust,3),restart(85,70)][i]+label(218,79,['20:13:02','20:11:00','20:13:00'][i],25,ivory),
    i=>[series(3,j=>bellIcon(60+j*100,53,.9)+label(60+j*100,104,['20:00','20:05','20:10'][j],18,ivory)),circuit(3,'P-07'),bell[4](1),bell[6](3)][i]
  ];
  const screen=(x,y,on)=>put(x,y,rect(-23,-16,46,30,on?'#23656d':'#101a2e',3,mint)+stroke(0,14,0,21,mint,2)+stroke(-13,21,13,21,mint,2)+(on?series(3,j=>stroke(-16,6*j-7,14-j*5,6*j-7,mint,1.2)):'')+dot(17,9,1.5,on?ivory:'#566577')),
   slot=(x,y,contents)=>rect(x-48,y-24,96,48,'#183647',7,'#60939f')+contents,
   monitorRow=(y,on,count)=>slot(91,y,screen(73,y-2,on)+label(123,y+8,on,21,ivory))+arrow(148,y,180,mint)+slot(236,y,series(count,j=>path(`M${202+j*12} ${y-14}q14 14 0 28`,'none',mint,3))+label(264,y+8,count,21,ivory)),
   echoTrace=(times,range,target=-1)=>{
     const x=t=>31+258*t/range;
     return rect(13,11,294,117,'#0d2639',6,'#456d7e')+series(15,j=>stroke(34+j*18,22,34+j*18,92,'#1d4253',1))+stroke(22,59,298,59,'#608495',1)+label(160,30,'ms',12,mint)+times.map((t,j)=>{
       const c=j===target?gold:j?mint:frost,amp=26-j*4;
       return put(x(t),59,series(13,n=>{
         const h=Math.exp(-Math.abs(n-5)*.29)*(n%3?.73:1.1)*amp;
         return stroke(n*2.1-12,-h,n*2.1-12,h,c,1.7)
       })+label(t===range?-5:0,54,t,15,c)+(j===target?path('M-6 -37H6L0 -30Z',gold):''))
     }).join('')
   },
   floor=idx=>{
     let x=28;
     return series(3,j=>{
       const w=[4,2,5][j]*24, left=x, mid=left+w/2; x+=w;
       return rect(left,22,w,71,j===idx?'#1d5564':'#1c344a',1,mint)+
         (j===1?series(6,n=>stroke(mid-9,32+n*10,mid+9,32+n*10,'#609da6',1.7)):series(3,n=>rect(left+10,31+19*n,w-20,12,'#11263e',2,'#476879')+series(6,a=>stroke(left+16+a*11,34+19*n,left+16+a*11,41+19*n,'#61929c',2))))+
          stroke(left,100,left,112,blue,1)+stroke(left,106,x,106,blue,1)+stroke(x,100,x,112,blue,1)+label(mid,127,[4,2,5][j]+' m',15,j===idx?gold:ivory)
     })
   },
   wall=(x,y,entry,scale)=>put(x,y,series(4,j=>{
     const at=j*53,closed=entry[j]==='1';
     return rect(at,0,41,22,closed?'#73bfc7':'#10223a',1,mint)+(closed?series(4,n=>stroke(at+2+n*9,19,at+11+n*9,3,'#295a6c',1.8)):path(`M${at+4} 20V3Q${at+28} 3 ${at+37} 20`,'none',blue,1.3))
   }),scale),
   device=(x,y,v,k=1)=>put(x,y,(v==='M'?mic(0,0,1.03):v==='D'?module(0,0,mint)+series(5,j=>stroke(-25+12*j,-20+j*3,-25+12*j,20-j*3,mint,3)):speaker(0,0,.97,mint))+label(0,62,v,18,ivory),k),
   room=[
    i=>tab(tag(i),20,69,mint)+[0,1].map(r=>{
      const y=38+62*r,a=Number(['0110','0111','1101','0010'][i][2*r]),b=Number(['0110','0111','1101','0010'][i][2*r+1]);
      return slot(94,y,(r?mic(76,y,.66,a?mint:'#7993ac'):screen(76,y-2,a))+label(124,y+8,a,22,ivory))+arrow(149,y,180)+slot(237,y,(r?mic(219,y,.66,b?mint:'#7993ac'):screen(219,y-2,b))+label(266,y+8,b,22,ivory))
    }).join(''),
    i=>tab(tag(i),19,69,mint)+monitorRow(38,0,[2,2,0,0][i])+monitorRow(100,1,[2,0,2,0][i]),
    i=>echoTrace([0,450,900],900,i),
    i=>echoTrace([[200,450,900],[200,650,1100],[200,600,1000],[200,700,1150]][i],1150),
    floor,
    i=>path('M22 24V51H42V36H33V24Z','none',blue,2)+wall(67,25,'1101',1.13)+stroke(25,68,294,68,'#3a627f',1)+tab(tag(i),33,100,mint)+wall(67,88,['1001','1101','1100','0101'][i],1.13),
    i=>[...['ODM','MOD','MDO','DMO'][i]].map((v,j)=>device(56+j*104,56,v,.9)+(j<2?arrow(98+j*104,56,118+j*104):'')).join(''),
    i=>echoTrace([[0,450,900,1350],[0,450,800],[0,900],[0,450,900]][i],1350),
    i=>i===0?device(81,56,'D')+arrow(137,56,191)+device(243,56,'S'):device(81,56,'M')+arrow(137,56,191)+device(243,56,'D'),
    i=>[room[1](2),room[2](2),floor(1),room[6](2)][i]
   ];
  return {moon,hotel,bell,room};
})();

// The lantern, the clockwork exhibit and the acoustic desk have separate visual keys.
const ghostAmber='#ffd687',ghostIce='#85e1ee',ghostWhite='#f3f8ff',ghostDark='#081726',ghostMuted='#89a9c5',ghostPink='#ffa2b7',ghostJade='#77e7c5';
const ghostRun=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const ghostG=(x,y,body,scale=1)=>`<g transform="translate(${x} ${y}) scale(${scale})">${body}</g>`;
const ghostP=(d,c=ghostIce,w=2,fill='none')=>`<path d="${d}" fill="${fill}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const ghostArrow=(x,y,l=30,a=0,c=ghostAmber)=>`<g transform="translate(${x} ${y}) rotate(${a})">${ghostP('M0 0H'+l+'m-7 -6 7 6-7 6',c,2.6)}</g>`;
const ghostPlate=(x,y,w,h,c=ghostMuted)=>rect(x,y,w,h,'#10263a',6,c)+[x+6,x+w-6].map(xx=>[y+6,y+h-6].map(yy=>dot(xx,yy,1.6,c)).join('')).join('');
const ghostStar=(x,y,t,r=1,c=ghostAmber)=>ghostG(x,y,({'★':ghostP('M0 -12 3 -4 12 -4 5 2 7 11 0 6-7 11-5 2-12-4-3-4Z',c,1,c),'◆':ghostP('M0 -12 11 0 0 12-11 0Z',c,1,c),'▲':ghostP('M0 -11 12 10H-12Z',c,1,c),'●':dot(0,0,11,c)})[t],r);
const ghostPerson=(x,y,r=1,c=ghostIce)=>ghostG(x,y,dot(0,-12,7.6,c)+ghostP('M-13 14V7C-13 -7 13 -7 13 7V14Z',c,1,c),r);
const ghostChair=(x,y,r=1,head=false,c=ghostIce)=>ghostG(x,y,rect(-23,-25,46,43,'#284457',8,c)+rect(-17,-19,34,25,'#193043',5,c)+stroke(-12,-12,12,-12,'#3e5869',2)+stroke(-12,-5,12,-5,'#3e5869',2)+rect(-25,10,50,9,'#416478',4,c)+[-1,1].map(d=>rect(d*24-4,3,8,13,'#244058',2,c)+stroke(d*17,19,d*17,26,c,4)).join('')+(head?ghostPerson(0,-1,1.1,ghostAmber):''),r);
const ghostSensor=(x,y,z)=>ghostG(x,y,rect(0,0,63,30,ghostDark,4,ghostMuted)+(z?ghostP('M8 21h5V9h16v12h5',ghostIce):stroke(8,21,34,21,ghostIce))+label(49,22,z,19,ghostWhite));
const ghostClock=(x,y,s=0,r=1)=>ghostG(x,y,dot(0,0,26,'#142334',ghostAmber)+dot(0,0,22,'none','#705d42')+ghostRun(12,i=>{const a=i*Math.PI/6;return stroke(Math.sin(a)*18,-Math.cos(a)*18,Math.sin(a)*22,-Math.cos(a)*22,ghostAmber,1.6)})+rect(-5,-31,10,5,ghostAmber,1)+label(0,-5,'s',12,ghostWhite)+stroke(0,0,Math.sin(s*Math.PI/30)*19,-Math.cos(s*Math.PI/30)*19,ghostIce,2.5)+dot(0,0,3,ghostAmber),r);
const ghostFilm=(x,y,r=1)=>ghostG(x,y,rect(-24,-7,36,21,'#463d36',4,ghostAmber)+ghostP('M12 -2 23 -8V13L12 8Z',ghostAmber,1,ghostAmber)+[-14,4].map(k=>dot(k,-15,9,ghostDark,ghostAmber)+ghostRun(4,j=>dot(k+Math.cos(j*1.57)*5,-15+Math.sin(j*1.57)*5,1.7,ghostAmber))).join('')+ghostP('M-5 14 -15 24M-5 14 5 24',ghostAmber,3)+rect(-19,-2,19,10,ghostDark,1),r);
const ghostRailIcon=(x,y,key,s=17)=>key==='K'?ghostClock(x,y,s,.91):key==='B'?ghostChair(x,y,.86):key==='V'?ghostPerson(x,y,1.18,ghostAmber):key==='L'?ghostG(x,y,rect(-21,-17,42,34,'#122d3c',5,ghostIce)+ghostP('M-28 2H-13L-9 -4 8 -4 13 2H28',ghostJade,2.3)+dot(-13,2,3,ghostJade)+dot(13,2,3,ghostJade)):key==='S'?ghostG(x,y,ghostP('M-8 8H8V3C23 -22 -23 -22 -8 3Z',ghostAmber,1.6,'#775c2f')+stroke(-7,13,7,13,ghostAmber,3)+stroke(-4,18,4,18,ghostAmber,3)):ghostFilm(x,y);
const ghostSeats=i=>[['A0','B1'],['B0','C1'],['A1','B1'],['B1','D0']][i].map(([k,z],j)=>ghostG(18+147*j,9,ghostPlate(0,0,137,120)+label(68,25,k,18,ghostAmber)+ghostChair(67,57,.93)+ghostSensor(36,85,+z))).join('');
const ghostSeatFrame=i=>ghostPlate(13,10,294,118)+rect(23,20,124,98,ghostDark,4,'#395b76')+ghostChair(84,71,1.42,i===0||i===2)+label(177,54,'B',24,ghostAmber)+ghostSensor(214,32,+[1,0,0,1][i])+stroke(171,78,281,78,ghostMuted,1)+ghostRun(17,j=>rect(174+j*6,88,2+(j%2),j%3?13:18,ghostMuted,0));
const ghostFloor=(coords,kind='')=>ghostG(19,4,ghostRun(4,c=>label(50+40*c,16,'ABCD'[c],14,ghostIce)+label(14,37+25*c,c+1,14,ghostIce)+ghostRun(4,r=>{const k='ABCD'[c]+(r+1),on=coords.includes(k),x=50+40*c,y=32+25*r;return rect(x-19,y-11,38,23,on?'#624a2e':'#122838',2,on?ghostAmber:'#2d475d')+(on?(kind?ghostStar(x,y,kind,.67):dot(x,y,5,ghostAmber)):dot(x,y,1.5,'#557087'))}))+coords.map((k,j)=>label(235,coords.length===1?49:45+j*29,k,19,ghostWhite)).join('')+(kind?ghostStar(235,87,kind,1.55):''));
const ghostRailPath=i=>[...['KBF','KLF','FBK','KBL'][i]].map((k,j)=>ghostG(55+105*j,68,ghostPlate(-37,-49,74,98)+ghostRailIcon(0,-12,k)+label(0,37,k,20,ghostWhite)+(j!==2?ghostArrow(40,-6,24):''))).join('');
const ghostLog=(key,sec,x)=>ghostG(x,66,ghostPlate(-61,-55,122,111)+label(-33,-22,key,21,ghostAmber)+ghostRailIcon(13,-22,key,sec)+rect(-50,13,100,33,ghostDark,4)+label(0,36,'00:'+sec,20,ghostWhite));
const ghostRailLog=i=>ghostLog('K',i===2?20:17,83)+ghostLog(i===1?'S':'P',[20,20,17,23][i],237);
const ghostTicket=(k,m,b)=>rect(15,12,290,114,'#26333f',5,ghostMuted)+ghostRun(15,j=>rect(22+19*j,18,10,6,ghostDark,1)+rect(22+19*j,114,10,6,ghostDark,1))+rect(22,30,276,78,ghostDark,3)+label(56,77,k,22)+ghostStar(121,70,m,1.4)+stroke(161,37,161,101,ghostMuted,1)+ghostChair(209,68,1)+label(266,77,b,22);
const ghostRailTime=(k,s)=>ghostG(160,68,ghostPlate(-139,-45,278,90)+ghostRailIcon(-97,1,k,s)+label(-41,9,k,22,ghostIce)+rect(-12,-25,134,50,ghostDark,6)+label(55,9,'00:'+s,25,ghostAmber));
// Lantern courtyard. The two columns are the same instrument observed before and after a turn.
const ghostLantern=(x,y,spin=false,r=1)=>ghostG(x,y,ghostP('M-10 -19Q0 -39 10 -19',ghostAmber)+rect(-13,-19,26,37,'#85532e',9,ghostAmber)+[-6,0,6].map(a=>ghostP('M'+a+' -17v33','#ffcb73',1.5)).join('')+dot(0,-1,6,'#ffebad')+rect(-11,-22,22,5,'#20182e',2,ghostAmber)+rect(-11,16,22,5,'#20182e',2,ghostAmber)+stroke(0,21,0,28,ghostAmber,3)+(spin?ghostP('M-19 3C-32 10 2 16 20 7Q28 2 17 -2M21 5 17 -2 25 -4',ghostJade,2.6):''),r);
const ghostWindow=(x,y,lit=false,r=1)=>ghostG(x,y,rect(-23,-24,46,47,'#18364e',3,ghostIce)+rect(-19,-20,38,39,'#15455c',1,'#6cafc2')+stroke(-18,15,15,-18,'#477486',1.5)+stroke(-11,16,17,-12,'#477486',1.5)+stroke(-22,-1,22,-1,ghostIce,2)+stroke(0,-23,0,22,ghostIce,2)+rect(-26,21,52,5,'#507589',2,ghostIce)+(lit?dot(8,-10,7,'#ffbf58')+dot(8,-10,4,'#fff3bb'):''),r);
const ghostMirror=(x,y,r=1)=>ghostG(x,y,ghostP('M-21 21 21 -21',ghostMuted,9)+ghostP('M-23 19 19 -23',ghostIce,4)+ghostP('M-6 -16 -14 -6 M-4 -12 -9 -6M10 1 21 -13',ghostWhite,1.6),r);
const ghostOptic=(x,y,k,r=1)=>k==='L'?ghostLantern(x,y,false,r):k==='M'?ghostMirror(x,y,r):ghostWindow(x,y,false,r);
const ghostLamps=i=>[[0,1,0,1],[1,1,0,1],[0,1,1,1],[0,0,1,0]][i].map((k,j)=>{const x=j%2?234:57,y=j<2?36:102;return ghostG(x,y,ghostPlate(-32,-29,103,58,'#50758b')+(j<2?ghostLantern(1,0,k,.79):ghostWindow(1,0,false,.75))+label(48,8,k,23,j<2?ghostAmber:ghostIce)+(j%2?'':ghostArrow(86,0,45,0,j<2?ghostAmber:ghostIce)))}).join('');
const ghostTrace=(x,y,move=true)=>ghostG(x,y,dot(0,0,10,'#553d2e',ghostAmber)+dot(0,0,5,'#ffeb9c')+(move?ghostArrow(20,0,49):stroke(24,0,65,0,ghostAmber,3)));
const ghostLampTest=i=>ghostRun(2,j=>ghostG(15,j*64+5,ghostPlate(0,0,290,58,'#50758b')+ghostLantern(33,29,j,.75)+label(70,36,j,20,ghostAmber)+stroke(94,9,94,49,ghostMuted,1)+ghostWindow(133,29,false,.74)+ghostTrace(185,29,[[0,1],[1,1],[1,0],[0,0]][i][j])));
const ghostPads=(x,y,b,s=1)=>ghostG(x,y,[...b].map((z,j)=>ghostG(66*j,0,ghostP('M7 1H61L54 46H0Z',z==='1'?ghostAmber:ghostIce,1.6,z==='1'?'#613c26':'#122c41')+ghostP('M0 46v5h54v-5l7-45v5l-7 45',ghostMuted,1,'#263b4c')+label(30,31,z,21,ghostWhite))).join(''),s);
const ghostSensorSheet=i=>ghostWindow(61,35,true,.88)+ghostTrace(194,35,i!==1)+ghostPads(29,61,['010','000','000','100'][i],1.36);
const ghostFloorPair=i=>ghostRun(2,j=>ghostG(16,8+j*64,ghostP('M34 12Q15 40 49 43A21 21 0 1 1 34 12',ghostAmber,1,'#aa804e')+label(68,35,j?'Ⅱ':'Ⅰ',18,ghostWhite)+ghostPads(91,4,j?['100','010','001','000'][i]:'000')));
const ghostOptics=i=>[...['LWM','LMW','MLW','WML'][i]].map((k,j)=>ghostG(55+105*j,68,ghostPlate(-37,-53,74,106,'#3c6b77')+ghostOptic(0,-11,k)+label(0,42,k,21,ghostWhite)+(j!==2?ghostArrow(40,-8,24):''))).join('');
const ghostReflection=i=>ghostPlate(18,10,284,118,'#4e7185')+ghostMirror(160,69,1.28)+(i===0?ghostArrow(160,114,44,-90)+ghostArrow(169,69,70):ghostArrow(160,23,44,90)+ghostArrow(151,69,70,180))+dot(160,69,5,'#fff4b3')+label(62,44,i?'↓ ↔ ←':'↑ ↔ →',16,ghostWhite);
const ghostRoute=i=>{const a=['B1 B3 B2','B3 B2 B1','A1 A2 A3','B1 B2 B3'][i].split(' ');return rect(46,22,248,74,'#16354c',1,ghostIce)+ghostRun(3,j=>label(87+82*j,17,j+1,15,ghostIce)+ghostRun(2,k=>rect(49+j*82,25+35*k,78,33,'#1e4356',2,'#4e859b')+stroke(53+j*82,53+35*k,82+j*82,29+35*k,'#36657b',1.2)))+label(29,46,'A',16,ghostIce)+label(29,82,'B',16,ghostIce)+a.map((t,j)=>{let x=87+(+t[1]-1)*82,y=t[0]==='A'?41:76;return dot(x,y,13,ghostAmber)+label(x,y+5,j+1,14,ghostDark)+label(72+j*95,123,t,17,ghostWhite)+(j<2?ghostArrow(98+j*95,117,41):'')}).join('')};
const ghostInstant=i=>ghostPlate(16,10,288,118,'#4d7d89')+rect(29,44,68,53,'#143e56',1,ghostIce)+ghostRun(2,j=>stroke(52+j*22,44,52+j*22,97,ghostIce,1.5))+stroke(29,70,97,70,ghostIce,1.5)+dot(i?85:41,83,7,ghostAmber)+dot(i?85:41,83,4,'#fff8ce')+label(197,53,i?'B3':'B1',21,ghostAmber)+rect(109,66,175,39,ghostDark,4)+label(197,93,i?'19:00:20':'19:00:12',22,ghostWhite);
const ghostOpticLink=pair=>ghostOptic(67,59,pair[0],1.18)+ghostOptic(253,59,pair[1],1.18)+ghostArrow(112,59,96)+label(67,120,pair[0],20,ghostWhite)+label(253,120,pair[1],20,ghostWhite);
// A concert hall's daily counter, admission gate and sample library are separate instruments.
const ghostMeter=(x,y,key,n,c=ghostJade)=>ghostG(x,y,rect(0,0,292,53,'#172437',6,'#4d6374')+label(22,34,key,19,ghostWhite)+ghostRun(12,j=>rect(43+16*j,13,12,27,j<n?c:'#2e4157',2,j<n?c:'#4e6479'))+rect(242,8,41,37,ghostDark,4)+label(263,34,n,20,c));
const ghostMix=(k,a,b)=>ghostMeter(14,11,k[0],a,ghostJade)+ghostMeter(14,74,k[1],b,ghostPink);
const ghostBars=(x,y,n,c=ghostJade,amp=18)=>ghostG(x,y,ghostRun(n,j=>{const h=Math.max(3,Math.round(amp*(.19+.78*Math.abs(Math.sin(j*.62)*Math.cos(j*.29)))**.6));return stroke(4*j,-h,4*j,h,c,j%4?1.35:2.3)}));
const ghostPage=(x,y,r=1)=>ghostG(x,y,ghostP('M-22 -28H8L23 -13V28H-22Z',ghostIce,2,'#122638')+ghostP('M8 -28V-13H23M-13 -3H10M-13 5H14M-13 13H5',ghostIce,2),r);
const ghostColumn=i=>ghostPlate(22,9,276,120,'#6b6684')+ghostPage(66,68,1.14)+rect(116,24,161,89,ghostDark,5)+ghostBars(139,49,30,ghostPink,14)+stroke(133,70,260,70,ghostMuted,1)+([()=>ghostRun(4,j=>dot(150+j*31,90,12,'none',ghostJade)+label(150+j*31,95,j+1,15,ghostJade)),()=>label(196,98,'19:30',21,ghostJade),()=>label(196,98,12,21,ghostJade),()=>label(196,98,'R / S',21,ghostJade)][i]());
const ghostSection=i=>{const counts=['0001','0000','0100','1001'][i];return ghostP('M13 19Q160 -1 307 19',ghostPink,3)+ghostRun(4,j=>ghostG(17+60*j,26,rect(0,0,54,92,'#261d34',6,'#70475d')+ghostRun(4,k=>ghostChair(15+24*(k%2),17+25*Math.floor(k/2),.37,k===0&&counts[j]==='1',ghostPink))+rect(8,59,38,26,ghostDark,4)+label(27,79,counts[j],18)))+label(260,101,'=',18,ghostPink)+label(286,101,[1,0,1,2][i],23,ghostWhite)};
const ghostGate=i=>ghostPlate(16,11,288,116,'#696381')+ghostG(39,22,rect(0,0,58,93,'#132639',3,ghostIce)+rect(7,8,44,80,ghostDark,2,ghostMuted)+stroke(29,8,29,88,ghostMuted)+dot(23,52,2,ghostIce)+dot(35,52,2,ghostIce)+rect(14,14,30,16,'#421f31',3,ghostPink)+stroke(20,22,38,22,ghostPink,4))+ghostArrow(i?144:116,35,42,0,ghostJade)+label(241,42,i?'Ⅱ':'Ⅰ',20,ghostJade)+rect(126,54,143,53,ghostDark,5)+ghostRun(3,j=>rect(135+j*43,58,38,45,'#2a3c50',4)+stroke(135+j*43,81,173+j*43,81,'#546278',1)+label(154+j*43,91,'108'[j],26,ghostWhite));
const ghostSample=(shape,y,letter='')=>ghostG(15,y,rect(0,0,290,55,'#12263a',4,'#546481')+(letter?label(23,35,letter,18,ghostWhite):ghostP('M17 19 31 27 17 35Z',ghostJade,1.8,ghostJade))+stroke(46,7,46,48,ghostMuted,1)+[...shape].map((k,j)=>ghostStar(89+j*78,28,k,1.18,ghostPink)+ghostBars(56+j*78,28,4,ghostJade,11)+ghostBars(111+j*78,28,4,ghostJade,11)).join(''));
const ghostPlayback=i=>ghostPlate(15,11,290,116,'#58617e')+ghostP('M32 50 51 65 32 80Z',ghostJade,1.8,ghostJade)+ghostRun(4,j=>ghostG(68+55*j,64,rect(0,-30,47,60,ghostDark,4,'#4c637a')+ghostBars(5,0,10,ghostPink,23)+label(23,48,j+1,14,ghostJade)))+dot(36,30,12,'#3f2f46',ghostPink)+label(36,35,i+1,15,ghostWhite);
const ghostReel=(x,y,r=1)=>ghostG(x,y,rect(-30,-20,60,40,'#353045',4,ghostPink)+rect(-22,-11,44,16,ghostDark,8,ghostMuted)+[-14,14].map(v=>dot(v,-3,7,'#4a3650',ghostPink)+dot(v,-3,3,ghostWhite)).join('')+ghostP('M-18 19 -13 11H13L18 19',ghostPink,1.5),r);
const ghostLibrary=i=>{const [sample,mode,n]=['CL3','CT2','BT3','CT3'][i];return ghostPlate(15,11,290,116,'#675472')+ghostReel(62,58,1.13)+label(62,107,sample,20,ghostPink)+rect(115,26,83,85,ghostDark,5)+ghostBars(127,50,16,ghostJade,16)+label(157,96,mode,23,ghostWhite)+ghostRun(+n,j=>ghostP('M'+(216+22*j)+' 40l12 10 -12 10Z',ghostJade,1.4,ghostJade))+label(246,96,'×'+n,21,ghostWhite)};
const ghostShowTime=i=>ghostPlate(12,12,296,114,'#6b6588')+[()=>ghostPage(63,68,1.27),()=>ghostG(64,68,ghostBars(-31,-20,16,ghostJade,14)+ghostBars(-31,17,16,ghostPink,14)),()=>ghostReel(63,68,1.25)][i]()+label(133,77,'CBA'[i],24,ghostPink)+rect(157,39,134,59,ghostDark,6)+label(224,77,['22:00','19:33','19:30'][i],23,ghostWhite);
const ghostClosedHall=()=>ghostG(8,4,ghostSection(1),.72)+ghostG(221,5,rect(0,0,72,88,'#132639',5,ghostIce)+rect(8,11,56,75,ghostDark,2,ghostMuted)+stroke(36,12,36,86,ghostMuted)+dot(28,55,3,ghostIce)+dot(44,55,3,ghostIce)+rect(15,18,42,21,'#421f31',3,ghostPink)+stroke(24,28,48,28,ghostPink,4))+label(112,122,'108',20,ghostWhite)+ghostArrow(145,115,36,0,ghostJade)+label(222,122,'108',20,ghostWhite);

// Night observatory, brass garden and freight desk, in a 320 × 138 inspection window.
const escapeInk='#091b2c',escapeIce='#80f5ec',escapeLine='#456786',escapeGold='#ffcf78',escapeBark='#382e28',escapeIvory='#ffedc5',escapeTag='#ff987e';
const escapeFour=['A','B','C','D'];
const escapeRepeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const escapeG=(x,y,content,k=1,a=0)=>'<g transform="translate('+x+' '+y+') rotate('+a+') scale('+k+')">'+content+'</g>';
const escapePath=(d,fill='none',c='none',w=2)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';
const escapeArrow=(x,y,a=0,c=escapeIce,k=1)=>escapeG(x,y,escapePath('M-12 0H11M5 -6L11 0 5 6','none',c,2.4),k,a);
function escapeSky(body){
 return escapeRepeat(21,i=>dot(7+(i*71)%304,8+(i*i*11)%123,i%4 ? .85:1.4,'#6586ab'))+
 escapePath('M4 120Q72 16 227 5M97 134Q214 117 314 29','none','#183851',1)+
 escapeRepeat(6,i=>escapeG(i<3?0:320,28+(i%3)*40,stroke(0,0,14,0,escapeLine,1)+dot(14,0,2,escapeIce),1,i<3?0:180))+body;
}
function escapeIcon(key,x,y,k=1){
 const c=escapeIce;
 let glyph;
 if(key==='B')glyph=rect(-20,-12,37,24,escapeInk,4,c)+rect(18,-6,4,12,c,1)+escapePath('M2 -10L-9 2H-2L-4 10 7 -2H1Z',c);
 if(key==='F')glyph=rect(-15,-18,30,36,escapeInk,2,c)+escapeRepeat(3,j=>rect(-10,-13+10*j,20,6,j===0?escapeGold:c,1));
 if(key==='P')glyph=rect(-19,-14,38,27,escapeInk,4,c)+escapeRepeat(6,i=>rect(-13+i%3*10,-9+9*Math.floor(i/3),7,6,i===4?escapeGold:c,1))+stroke(-21,17,21,17,c);
 if(key==='S')glyph=escapePath('M-20 14H-9V4H2V-6H13V-16H20M-18 0L-4 -14M-14 -14H-4V-4','none',c,3);
 if(key==='E')glyph=escapePath('M4 -3V-18H-14V17H4V9','none',c,3)+escapeArrow(11,3,0,c,.86);
 return escapeG(x,y,glyph,k);
}
function escapeBattery(id,v,p){
 return escapeSky(
 rect(27,29,151,80,'#163448',11,escapeIce)+rect(179,54,8,30,escapeIce,3)+
 rect(35,37,135,64,escapeInk,6)+
 (p>0?rect(40,42,125*p/100,54,'#44d3c9',3):'')+
 escapeRepeat(9,j=>stroke(40+(j+1)*12.5,42,40+(j+1)*12.5,96,'#153440',2))+
 rect(79,48,46,42,escapeInk,8,escapeIce)+label(102,77,id,24,escapeIce)+
 label(242,58,v+' V',24)+stroke(203,69,281,69,escapeLine,1)+label(242,98,p+'%',24,escapeIce));
}
function escapePower(i){
 return escapeSky(escapeRepeat(20,j=>escapeG(89,69,stroke(0,-53,0,-42,!i&&j<16?escapeIce:escapeLine,4.7),1,-133+j*14))+
 label(89,76,i?'−15':'80',29,i?escapeGold:escapeIce)+label(89,112,i?'P':'C',17)+
 stroke(150,66,177,66,escapeLine,2)+escapeArrow(168,66)+
 escapeIcon(i?'P':'B',235,66,1.65)+label(235,121,i?'80 − 15 = ?':'12 V',16,escapeIce));
}
function escapeRoute(route){
 const pin={A:[41,71],P:[104,31],L:[160,104],S:[216,31],E:[279,71]};
 const edge=(a,b,on)=>{
 const [x,y]=pin[a],[u,v]=pin[b],angle=Math.atan2(v-y,u-x)*180/Math.PI;
 return stroke(x,y,u,v,on?escapeIce:'#284960',on?3:1.5)+(on?escapeArrow((x+u)/2,(y+v)/2,angle,escapeIce,.82):'');
 };
 return escapeSky(['AP','AL','PL','PS','LS','LE','SE'].map(s=>edge(...s,false)).join('')+
 escapeRepeat(route.length-1,i=>edge(route[i],route[i+1],true))+
 Object.entries(pin).map(([k,[x,y]])=>dot(x,y,19,escapeInk,k==='L'?escapeTag:'#81adce')+label(x,y+7,k,21,k==='L'?escapeTag:'#f2fbff')).join('')+
 escapePath('M182 107L194 119M194 107L182 119','none',escapeTag,2.5));
}
function escapeFloors(a){
 const Y=n=>114-n*18;
 return escapeSky(escapeRepeat(6,j=>label(36,Y(j)+5,j,14,'#9abbcc')+stroke(51,Y(j),291,Y(j),escapeLine,.75))+
 escapeRepeat(2,j=>escapeG(77+j*94,Y(a[j]),escapePath('M0 0H47V'+(Y(a[j+1])-Y(a[j]))+'H94','none',escapeIce,2.5)+escapeArrow(66,Y(a[j+1])-Y(a[j]),0,escapeIce,.61)))+
 a.map((n,j)=>dot(77+j*94,Y(n),15,escapeInk,escapeIce)+label(77+j*94,Y(n)+6,n,18,escapeIce)).join(''));
}
function escapeEvents(seq,code=''){
 const left=code?137:93,step=code?67:134;
 return escapeSky((code?rect(19,26,78,87,'#193653',7,escapeLine)+label(58,71,code,24,escapeIce)+escapeRepeat(10,j=>rect(30+j*6,83,2+j%2,11,'#8fb8d6',0)):'')+
 [...seq].map((k,j)=>{
 const x=left+j*step;
 return dot(x,57,code?21:32,escapeInk,escapeLine)+escapeIcon(k,x,57,code ? .79:1.12)+label(x,112,k,20,escapeIce)+
 (j?escapeArrow(x-step/2,57,0,escapeIce,code ? .65:1.1):'');
 }).join(''));
}
function escapeConsole(b,code){
 return escapeSky(rect(22,21,276,96,'#203c55',12,'#5a89a8')+rect(30,29,260,80,escapeInk,7)+
 escapeIcon('B',79,52,.85)+label(79,94,'B='+b,22,escapeIce)+stroke(125,41,125,97,escapeLine,1)+
 [...code].map((n,i)=>rect(145+i*46,41,39,56,'#163948',5,'#426d7a')+label(165+i*46,79,n,30,escapeIce)).join(''));
}
function escapeStation(i){
 return escapeSky(dot(160,69,57,'#142d42',escapeLine)+dot(160,69,49,escapeInk,'#46708d')+
 escapeIcon(['F','S','E'][i],160,50,.97)+label(160,102,[3,2,1][i],30,escapeIce)+
 escapeRepeat(3,j=>rect(52,40+22*j,26,14,i===j?escapeIce:'#31495e',2)+rect(242,40+22*j,26,14,i===j?escapeIce:'#31495e',2)));
}

// Ornamental lattice and brass clockwork.
function escapeGear(x,y,r){
 return escapeG(x,y,escapeRepeat(10,j=>escapeG(0,0,rect(-2.6,-24,5.2,9,'#876236',1),1,j*36))+
 dot(0,0,18,'#63472a','#976d3d')+dot(0,0,12,'#142b2b',escapeGold)+dot(0,0,4,escapeGold),r/24);
}
function escapeGarden(body){
 const vine=escapePath('M7 122Q32 106 16 73T22 9','none','#537b58',1.75)+
 escapeRepeat(5,i=>escapeG(17+Math.sin(i*1.8)*5,26+i*20,escapePath('M0 0Q-1 -11 11 -14Q13 -5 0 0Z',i%2?'#65976c':'#3c745c'),.9,i%2?-64:8));
 return rect(2,2,316,134,'#0f2625',10,'#344940')+vine+escapeG(320,138,vine,1,180)+
 escapeGear(15,15,12)+escapeGear(305,123,12)+body;
}
function escapeSymbol(k,x,y,c=escapeGold,s=1){
 if(k==='●')return dot(x,y,10*s,c);
 const d={'◆':'M0 -13L12 0L0 13L-12 0Z','▲':'M0 -12L13 10H-13Z','■':'M-10 -10H10V10H-10Z','★':'M0 -14L4 -5L13 -4L6 3L8 12L0 7L-8 12L-6 3L-13 -4L-4 -5Z'}[k];
 return escapeG(x,y,escapePath(d,c),s);
}
function escapeWall(bits){
 return escapeGarden(label(160,28,'W',18,escapeGold)+stroke(45,22,135,22,'#987c50',1)+stroke(185,22,275,22,'#987c50',1)+
 [...bits].map((b,i)=>{
 const x=54+i*72;
 return rect(x,40,68,64,b==='1'?'#ac7c44':'#0c1f1d',4,escapeGold)+
 (b==='1'?escapePath('M'+(x+1)+' 61h66m-66 21h66m-33 -42v21m0 21v22m-19 -43v21m38 -21v21','none','#473a2b',2):
 '<path d="M'+(x+34)+' 43v57" stroke="#60897b" stroke-width="2" stroke-dasharray="5 6"/>')+
 rect(x+27,110,14,18,b==='1'?escapeGold:'none',1,escapeGold);
 }).join(''));
}
function escapeGates(bits){
 return escapeGarden([...bits].map((b,i)=>escapeG(72+i*88,13,
 escapePath('M-31 82V30Q0 -13 31 30V82Z','#0a1819','#aa864d',3)+
 escapeRepeat(2,j=>escapeG(j?26:-26,0,rect(j?-27:0,30,27,51,'#392f25',2,'#ac8145')+
 stroke(j?-14:14,34,j?-14:14,77,'#a5793d',2)+dot(j?-21:21,58,2,escapeGold),1,0))+
 (b==='1'?rect(-20,27,40,54,'#173e38',3,escapeGold)+escapePath('M-19 79L-3 46H3L19 79Z','#668976')+dot(0,37,4,escapeIvory):escapeGear(0,54,12))+
 label(0,109,b,22,escapeIvory))).join('')+
 escapeArrow(116,66,0,escapeGold,.64)+escapeArrow(204,66,0,escapeGold,.64));
}
function escapeLane(path){
 return escapeGarden([...path].map((k,j)=>{
 const x=70+90*j;
 return escapePath('M'+(x-25)+' 95V62a25 25 0 1 1 50 0V95Z',escapeBark,escapeGold)+
 escapeRepeat(3,p=>stroke(x-14+14*p,77,x-14+14*p,94,'#795334',2))+
 label(x,70,k,24,escapeIvory)+escapeGear(x,26,11)+stroke(x-25,100,x+25,100,escapeGold)+
 (j?escapeArrow(x-45,69,0,escapeGold,.87):'');
 }).join('')+escapeRepeat(3,i=>dot(70+i*90,116,3,'#78a483')));
}
function escapePlot(i){
 const [x,y]=[[1,2],[2,2],[3,2],[2,3]][i];
 return escapeGarden(escapeRepeat(3,j=>stroke(54+j*38,18,54+j*38,94,'#678772')+stroke(54,18+j*38,130,18+j*38,'#678772')+
 label(54+j*38,120,j+1,15,escapeIvory)+label(37,23+j*38,3-j,15,escapeIvory))+
 escapeRepeat(9,j=>dot(54+(j%3)*38,18+Math.floor(j/3)*38,4,'#759e80'))+
 dot(92,56,7,escapeGold)+dot(16+x*38,132-y*38,13,'none',escapeIvory)+
 label(226,37,'(2,2)',17,escapeGold)+escapeRepeat(4,j=>escapeArrow(181+30*j,66,-90*j,escapeGold,.85))+
 rect(179,88,95,33,escapeBark,6,'#977140')+label(226,111,'('+x+','+y+')',19,escapeIvory));
}
function escapeMedal(x,y,code,symbol,lock=false){
 return escapeG(x,y,
 (lock?rect(-43,-42,86,87,'#bf8e4d',9,escapeGold)+escapeRepeat(4,j=>dot((j%2?1:-1)*34,(j<2?-1:1)*33,3,escapeBark)):
 dot(0,0,44,'#987347',escapeGold)+dot(0,0,39,escapeBark,escapeGold))+
 escapeSymbol(symbol,0,-11,lock?'#192627':escapeGold,1.4)+
 label(0,25,code,18,lock?'#151e21':escapeIvory));
}
function escapeRing(pair){
 return escapeGarden(escapePath('M92 49V28Q160 -7 228 28V49','none','#ba9661',4)+
 pair.map(([k,s],j)=>escapeMedal(92+136*j,77,k,s)).join(''));
}
function escapeLock(k,s,teeth){
 return escapeGarden(escapeGear(52,30,16)+escapeGear(264,102,17)+
 escapeMedal(teeth?102:160,69,k,s,true)+(teeth?
 [...teeth].map((n,i)=>rect(160+i*27,43,25,50,escapeBark,3,'#a87842')+label(172+i*27,76,n,22,escapeIvory)).join(''):
 escapeRepeat(2,j=>stroke(j?208:46,69,j?274:112,69,'#b78749',3)+escapeGear(79+162*j,69,19))));
}
function escapeNotches(active){
 return escapeGarden(escapeRepeat(5,j=>label(43,90-15*j,j+1,13,escapeIvory)+stroke(57,85-15*j,271,85-15*j,'#425d4c',1))+
 rect(57,100,214,9,'#a97740',2,escapeGold)+
 [2,5,1,3].map((n,i)=>rect(66+52*i,100-n*15,38,n*15,i===active?escapeIvory:'#c89951',2,escapeGold)+
 escapeRepeat(n-1,j=>stroke(68+i*52,85-j*15,102+i*52,85-j*15,'#987a47',1))+
 label(85+i*52,128,n,17,escapeIvory)).join(''));
}
function escapeCompass(i){
 return escapeGarden(dot(160,69,43,escapeBark,'#9c7943')+dot(160,69,39,'#18322e',escapeGold)+
 escapeRepeat(16,j=>escapeG(160,69,stroke(0,-38,0,-34,'#927a54',2),1,j*22.5))+
 ['N','E','S','W'].map((n,j)=>label([160,223,160,97][j],[20,76,131,76][j],n,18,escapeIvory)).join('')+
 escapeG(160,69,escapePath('M0 -33L13 -5H5V3H-5V-5H-13Z',escapeGold)+escapePath('M-4 0V25H4V0Z','#628b76')+dot(0,0,5,escapeBark,escapeGold),1,i*90));
}

// Dispatch bench. Keep the entered values on each receipt, including anomalous totals.
function escapeFreight(inner){
 const l='<path d="M9 21H311 M9 117H311" stroke="#354654" stroke-width="1" stroke-dasharray="7 5"/>';
 return rect(2,2,316,134,'#192231',9,'#454e5b')+l+
 escapeRepeat(20,j=>stroke(13+j*15,9,13+j*15+(j%2?4:0),14,j%2?'#9c6658':'#6d777d',1.7))+
 escapeRepeat(4,j=>dot(j%2?310:10,j<2?27:109,2,'#75818e'))+inner;
}
function escapeBox(x,y,k=1){
 const outline='#4b372a';
 return escapeG(x,y,
 escapePath('M-37 -17L-7 -31L37 -21L7 -5Z','#f5c489',outline,1.2)+
 escapePath('M-37 -17L7 -5V30L-37 18Z','#ba8052',outline,1.2)+
 escapePath('M7 -5L37 -21V14L7 30Z','#935b38',outline,1.2)+
 escapePath('M10 -27L20 -25L-9 -10V-1L-19 -4V-12Z','#ffe3a5')+
 escapePath('M-30 0L-12 5V19L-30 14Z','#fff1d9')+
 escapeRepeat(5,j=>stroke(-28+3*j,4+j*.8,-28+3*j,11+j*.8,'#503d37',j%2?2:1)),k);
}
function escapeStand(x,y,k=1){
 return escapeG(x,y,rect(-45,-14,90,9,'#a6b9cf',2)+rect(-36,-5,10,15,'#64788c',1)+rect(26,-5,10,15,'#64788c',1)+
 stroke(-28,-4,28,10,'#9cacbe',2)+stroke(-28,10,28,-4,'#9cacbe',2)+rect(-42,10,84,5,'#b8c6d0',2),k);
}
function escapeMass(both){
 return escapeFreight(escapeStand(84,86)+(both?escapeBox(84,46,.82):'')+
 rect(29,102,110,6,'#7c8da0',2)+rect(39,109,90,12,'#405063',3)+dot(84,115,3,escapeTag)+
 rect(151,34,146,73,'#334455',7,'#506476')+rect(157,40,134,61,'#111e2a',4)+
 label(224,60,both?'P + S':'S',16,escapeTag)+label(224,88,both?'4860 g':'4700 g',22,escapeIvory));
}
function escapeInvoice(p,s,total){
 return escapeFreight(escapeBox(48,64,.66)+escapeStand(48,97,.64)+
 rect(90,17,195,111,escapeIvory,2,'#c6a78b')+
 escapeRepeat(10,j=>dot(98+20*j,17,2.4,'#192231')+dot(98+20*j,128,2.4,'#192231'))+
 label(117,46,'P',17,'#803a2c')+label(117,75,'+ S',17,'#803a2c')+label(117,110,'=',18,'#803a2c')+
 label(259,46,p+' g',19,escapeInk,'end')+label(259,75,s+' g',19,escapeInk,'end')+
 stroke(103,85,268,85,'#977666',1)+label(259,110,total+' g',19,escapeInk,'end'));
}
function escapeWaybill(seal,no){
 return escapeFreight(rect(34,25,252,90,'#c08a55',5,'#f6c896')+
 rect(101,25,29,90,'#e4bc86',1)+stroke(115,25,115,115,'#a9784f',1)+
 rect(45,48,104,41,'#76393a',6,'#ff907d')+dot(52,68,3,escapeIvory)+dot(142,68,3,escapeIvory)+label(97,76,seal,22,escapeIvory)+
 rect(163,36,107,68,'#fff4dc',3)+escapeRepeat(24,j=>rect(176+j*3.4,45,[2,1,2,2,1,1,1][j%7],20,escapeInk,0))+
 label(217,94,no,24,escapeInk));
}
function escapeSeal(pattern){
 return escapeFreight(escapeRepeat(2,j=>stroke(15,72+j*4,305,72+j*4,'#cfa476',2))+
 escapePath('M45 48H275L295 75L275 102H45L25 75Z','#77383e','#ed876f',2)+
 dot(45,75,5,escapeInk,'#ecb89c')+dot(275,75,5,escapeInk,'#ecb89c')+
 label(99,82,'Q-76',21,escapeIvory)+stroke(139,57,139,93,'#d78f7e',1)+
 [...pattern].map((s,j)=>escapeSymbol(s,165+j*39,75,escapeIvory,1.04)).join('')+
 escapeArrow(203,32,0,escapeTag,.79));
}
function escapeShipment(id,time){
 const event=id==='A'?escapeBox(81,51,.77)+escapeStand(81,89,.99):
 id==='B'?escapeStand(81,82)+escapePath('M47 51Q48 29 70 29H96Q114 29 114 47V54H99','none',escapeTag,2)+escapeArrow(51,51,145,escapeTag,.97):
 escapeBox(73,70,.98)+escapeArrow(123,69,0,escapeTag);
 return escapeFreight(event+stroke(149,33,149,105,'#455768',1.5)+dot(223,45,18,'#432f37',escapeTag)+
 label(223,52,id,21,escapeIvory)+label(223,96,time,25,escapeIvory));
}
function escapeReceipt(code,time){
 const [h,m]=time.split(':').map(Number);
 const dial=dot(100,96,14,'none','#833c34')+
  escapeG(100,96,stroke(0,0,0,-7,'#733227',2.5),1,h%12*30+m*.5)+
  escapeG(100,96,stroke(0,0,0,-11,'#833c34',1.6),1,m*6)+dot(100,96,1.6,'#733227');
 return escapeFreight(escapeG(37,41,rect(-13,-17,26,34,'#29303d',3,escapeTag)+escapeRepeat(3,j=>stroke(-7,-9+j*8,7,-9+j*8,escapeTag,1.5)),1,-13)+
 rect(60,12,200,114,escapeIvory,3)+escapeRepeat(15,j=>dot(67+j*13.2,126,2.4,'#192231'))+
 escapeRepeat(30,j=>rect(87+5*j,23,j%3?1.7:3.5,12,escapeInk,0))+
 label(160,63,code,23,escapeInk)+stroke(80,74,240,74,'#ba9277',1)+
 dial+label(179,104,time,22,'#733227'));
}
function escapeSample(i){
 const icon=[
 rect(-18,-27,36,54,'#456781',8,'#9db6c9')+rect(-13,-34,26,8,escapeTag,1)+escapeSymbol('★',0,0,escapeIvory),
 escapeBox(0,0),
 escapeRepeat(4,j=>escapeG(0,21-j*13,escapePath('M-36 -4L-7 -17L36 -6L6 8Z','#adc8d6','#507183',1.5)))
 ][i];
 return escapeFreight(escapeG(78,68,icon)+rect(146,37,139,63,'#0f1e2c',7,'#536171')+label(215,78,[85,45,30][i]+' g',25,escapeIvory)+
 escapeRepeat(3,j=>rect(174+30*j,111,23,5,i===j?escapeTag:'#57626e',2)));
}
function escapeTagCheck(code,shape,mass){
 return escapeFreight(escapePath('M36 69L68 30H275V109H68Z',escapeIvory,'#c69c7c',1)+
 dot(62,69,6,'#273748')+stroke(12,69,61,69,'#dbac81',2)+
 dot(105,69,21,'#723939')+escapeSymbol(shape,105,69,escapeIvory,1.09)+
 label(201,62,code,23,escapeInk)+stroke(152,71,252,71,'#b9907d',1)+label(201,97,mass+' g',20,escapeInk));
}
function escapeLedger([a,op,b,sum]){
 return escapeFreight(rect(21,31,278,76,'#0f1c2b',6,'#536476')+
 escapeRepeat(3,j=>label([67,165,254][j],56,'g',15,escapeTag))+
 label(67,85,a,20,escapeIvory)+label(121,85,op,21,escapeTag)+label(165,85,b,20,escapeIvory)+label(199,85,'=',21,escapeTag)+label(254,85,sum,20,escapeIvory));
}

  return {
   "moonstone": [
  [.25,1.88,moonTimes,detective.moon[0]],
  [6.18,7.82,['21:22','21:14','21:18','21:10'],detective.moon[1]],
  [3.71,5.39,['A','B','C','D'],detective.moon[2]],
  [4.08,5.61,['M-24','M-42','M-61','M-81'],detective.moon[3]],
  [5.69,7.26,['A','B','C','D'],detective.moon[4]],
  [3.62,5.12,['86 g','124 g'],detective.moon[5]],
  [10.6,11.72,['A','B','C','D'],detective.moon[6]],
  [5.97,7.17,['A','B','C','D'],detective.moon[7]],
  [.61,1.87,['C','A','B'],detective.moon[8]],
  [3.67,5.65,['21:14','M-42','G-17','D'],detective.moon[9]]
],
"blue-envelope": [
  [2.04,3.8,['A','B','C','D'],detective.hotel[0]],
  [2.55,3.91,['18:03','18:05'],detective.hotel[1]],
  [4.08,5.83,['A','B','C','D'],detective.hotel[2]],
  [7.1,8.11,['A','B','C','D'],detective.hotel[3]],
  [.36,1.93,['A','B','C','D'],detective.hotel[4]],
  [6.07,7.13,['1','2','3','4'],detective.hotel[5]],
  [4.33,5.92,['A','B','C','D'],detective.hotel[6]],
  [4.8,6.02,['A','B','C','D'],detective.hotel[7]],
  [2.84,4.63,['A','C','B'],detective.hotel[8]],
  [3.98,5.68,['18:03','☾','217','R'],detective.hotel[9]]
],
"fourth-bell": [
  [.18,2.31,['20:00','20:05','20:10','20:13'],detective.bell[0]],
  [2.53,3.87,['A','B','C'],detective.bell[1]],
  [4.11,5.85,['A','B','C','D'],detective.bell[2]],
  [4.28,5.56,['1','2','3','4'],detective.bell[3]],
  [5.05,6.53,['20:11','20:13'],detective.bell[4]],
  [4.56,6.21,['A','B','C','D'],detective.bell[5]],
  [10.78,11.84,['20:00','20:05','20:10','20:13'],detective.bell[6]],
  [4.66,5.91,['A','B','C','D'],detective.bell[7]],
  [2.45,4.48,['C','A','B'],detective.bell[8]],
  [.62,2.36,['×3','3','P-07','07'],detective.bell[9]]
],
"empty-corridor": [
  [.23,2.18,['A','B','C','D'],detective.room[0]],
  [2.7,4.56,['A','B','C','D'],detective.room[1]],
  [4.35,6.1,['0','450','900'],detective.room[2]],
  [4.82,6.49,['A','B','C','D'],detective.room[3]],
  [.69,2.42,['4 m','2 m','5 m'],detective.room[4]],
  [6.91,7.97,['A','B','C','D'],detective.room[5]],
  [3.34,5.08,['A','B','C','D'],detective.room[6]],
  [4.11,5.68,['A','B','C','D'],detective.room[7]],
  [1.05,2.32,['D→S','M→D'],detective.room[8]],
  [.4,1.94,['0/1','ms','m','M'],detective.room[9]]
],

"last-train":[
 [.38,2.18,['①','②','③','④'],ghostSeats],
 [4.84,6.17,['A','B','C','D'],ghostSeatFrame],
 [.74,2.22,['①','②','③'],i=>ghostFloor([['B2','C3','D4'],['A1','C3','D4'],['A1','B2','C3']][i])],
 [.23,1.85,['A1','B2','C3','D4'],i=>ghostFloor([['A1','B2','C3','D4'][i]],'★◆▲●'[i])],
 [2.62,4.21,['A','B','C','D'],ghostRailPath],
 [2.46,3.99,['K','F'],i=>i?ghostFilm(67,66,1.36)+ghostArrow(110,65,54)+label(138,50,'+3 s',16,ghostAmber)+ghostLog('F','??',239):ghostClock(77,68,17,1.84)+ghostLog('K',17,229)],
 [2.78,4.19,['A','B','C','D'],ghostRailLog],
 [5.19,7.27,['A','B','C','D'],i=>ghostTicket(i===1?'C2':'C3',i===2?'●':'▲',i?'B':'A')],
 [4.97,6.77,['V','K','F'],i=>ghostRailTime('VKF'[i],[21,17,20][i])],
 [.49,2.11,['B','C3','F','P'],i=>[()=>ghostSeatFrame(2),()=>ghostFloor(['C3'],'▲'),()=>ghostRailPath(1),()=>ghostRailLog(0)][i]()],
],
"lantern-window":[
 [.41,1.96,['A','B','C','D'],ghostLamps],
 [4.9,6.48,['A','B','C','D'],ghostLampTest],
 [1.03,2.13,['A','B','C','D'],ghostSensorSheet],
 [.67,1.93,['A','B','C','D'],ghostFloorPair],
 [5.65,7.62,['A','B','C','D'],ghostOptics],
 [2.44,4.22,['↑ ↔ →','↓ ↔ ←','← ╱ ?'],i=>i===2?ghostPlate(18,10,284,118,'#4e7185')+ghostMirror(160,69,1.28)+ghostArrow(234,69,66,180)+dot(155,69,15,ghostDark,ghostIce)+label(155,76,'?',21,ghostIce):ghostReflection(i)],
 [4.93,7.56,['A','B','C','D'],ghostRoute],
 [6.46,7.68,['B1','B3'],ghostInstant],
 [5.22,7.24,['M·W','L·M'],i=>ghostOpticLink(i?'LM':'MW')],
 [2.87,4.39,['L','000','M','B1–3'],i=>[()=>ghostLampTest(0),()=>ghostFloorPair(3),()=>ghostOpticLink('LM'),()=>ghostRoute(3)][i]()],
],
"silent-applause":[
 [3.3,4.39,['A','B','C','D'],i=>ghostMix('RS',...[ [0,10],[4,9],[0,12],[8,8] ][i])],
 [.22,1.94,['A','B','C','D'],ghostColumn],
 [2.04,3.28,['A','B','C','D'],ghostSection],
 [4.42,5.53,['Ⅰ','Ⅱ'],ghostGate],
 [5.6,7.09,['A','B','C','D'],i=>ghostSample('◆▲◆',9)+ghostSample(['◆◆▲','▲◆◆','◆▲◆','◆▲●'][i],74,'ABCD'[i])],
 [6.22,7.66,['①','②','③'],ghostPlayback],
 [3.36,4.49,['A','B','C','D'],ghostLibrary],
 [6.62,7.76,['A','B','C','D'],i=>ghostMix('TL',...[ [12,0],[6,6],[0,12],[8,4] ][i])],
 [7.93,9.72,['C','B','A'],ghostShowTime],
 [.68,1.91,['R / S','0000','◆▲◆','T'],i=>[()=>ghostColumn(3),()=>ghostClosedHall(),()=>ghostSample('◆▲◆',9)+ghostSample('◆▲◆',74,'C'),()=>ghostLibrary(3)][i]()],
],

"observatory":[
 [2.56,4.05,escapeFour,i=>escapeBattery(escapeFour[i],[9,12,12,6][i],[90,0,80,100][i])],
 [3.71,5.22,['C','−15'],escapePower],
 [6.29,7.73,escapeFour,i=>escapeRoute(['ALE','APSE','ALSE','APLE'][i])],
 [6.33,7.57,escapeFour,i=>escapeFloors([[3,4,5],[3,2,0],[3,2,1],[3,4,2]][i])],
 [2.84,4.72,escapeFour,i=>escapeEvents(['PB','BP','PP','BB'][i])],
 [3.94,5.41,['I','II','III'],escapeStation],
 [2.49,4.33,escapeFour,i=>escapeConsole([0,1,1,1][i],['321','123','312','321'][i])],
 [3.53,5.32,['I','II'],i=>escapeEvents(['BP','PS'][i])],
 [4.12,5.39,escapeFour,i=>escapeEvents(['BPS','BPS','PBS','BSP'][i],['321','123','321','321'][i])],
 [0.31,2.27,['01','02','03','04'],i=>[()=>escapeBattery('C',12,80),()=>escapeRoute('APSE'),()=>escapeEvents('BP'),()=>escapeConsole(1,'321')][i]()]
],
"clockwork-garden":[
 [3.48,5.24,escapeFour,i=>escapeWall(['101','111','011','110'][i])],
 [2.14,3.32,escapeFour,i=>escapeGates(['010','100','001','000'][i])],
 [0.16,1.85,escapeFour,i=>escapeLane(['IEX','INX','IEI','ISX'][i])],
 [5.53,7.17,['(1,2)','(2,2)','(3,2)','(2,3)'],escapePlot],
 [3.91,5.31,escapeFour,i=>escapeRing([
  [['N-6','▲'],['S-4','●']],
  [['N-6','▲'],['S-4','◆']],
  [['N-6','●'],['S-4','◆']],
  [['N-6','▲'],['N-8','▲']]
 ][i])],
 [3.52,4.75,escapeFour,i=>escapeLock(['S-4','N-4','S-6','S-4'][i],['●','◆','◆','◆'][i])],
 [2.06,3.23,['I','II','III','IV'],escapeNotches],
 [4.05,5.42,escapeFour,i=>escapeLock(['S-4','S-4','N-4','S-4'][i],['◆','◆','◆','●'][i],['2513','2531','2513','2513'][i])],
 [10.12,11.69,['↑ N','→ E','↓ S','← W'],escapeCompass],
 [0.72,1.94,['01','02','03','04'],i=>[()=>escapeWall('111'),()=>escapeLane('IEI'),
  ()=>escapeGarden(escapeMedal(92,69,'N-6','●')+escapePath('M196 95L228 39L260 95Z','none',escapeGold)+label(228,115,'N-6',16,escapeIvory)+label(228,86,'?',23,escapeGold)),
  ()=>escapeGarden(escapeMedal(92,69,'S-4','◆')+escapeMedal(228,69,'S-4','◆',true))][i]()]
],
"weightless-parcel":[
 [1.44,3.09,['P + S','S'],i=>escapeMass(i===0)],
 [5.18,6.49,escapeFour,i=>escapeInvoice(...[['160','4600','4860'],['260','4700','4860'],['160','4700','4860'],['160','4700','4700']][i])],
 [2.03,3.28,escapeFour,i=>escapeWaybill(['Q-67','Q-76','O-76','Q-76'][i],['153','135','153','153'][i])],
 [5.78,7.06,escapeFour,i=>escapeSeal(['◆▲●','◆●▲','●◆▲','◆●■'][i])],
 [4.04,6.17,['B','C','A'],i=>escapeShipment(['B','C','A'][i],['10:21','10:28','10:04'][i])],
 [6.27,7.88,escapeFour,i=>escapeReceipt(['P-153','S-4700','S-4700','S-7400'][i],['10:21','10:31','10:21','10:21'][i])],
 [2.19,3.39,['I','II','III'],escapeSample],
 [4.35,5.95,escapeFour,i=>escapeTagCheck(['X-85','X-58','X-85','X-85'][i],['★','★','◆','★'][i],[85,85,85,58][i])],
 [6.64,8.02,escapeFour,i=>escapeLedger([['4700','−','160','4860'],['4700','+','160','4860'],['4860','+','160','4700'],['4700','+','260','4860']][i])],
 [10.58,11.73,['01','02','03','04'],i=>[()=>escapeMass(true),()=>escapeWaybill('Q-76','153'),()=>escapeReceipt('S-4700','10:21'),()=>escapeTagCheck('X-85','★',85)][i]()]
],

  };
 })();
 let endScene=null;
 function inspect(episode,index){
  const stage=exhibits[episode.id]?.[index];if(!stage)return null;
  const [from,to,views,draw]=stage,c=guide[lang]||guide.en;
  const box=el("section","mn-lab"),bar=el("div","mn-lab-bar"),stageId=episode.id+"-"+code(index+1);
  box.dataset.stage=stageId;box.setAttribute("aria-label",c[0]);
  const readout=el("span","mn-lab-count"),tools=el("div","mn-lab-tools"),slides=el("div","mn-slides");
  const live=el("div","mn-plate"),reference=el("div","mn-plate"),pinned=el("div","mn-pinned"),hint=el("div","mn-hint",c[8]);
  const sheet=el("div","mn-sheet"),wrap=el("div","mn-wrap"),status=el("div","mn-hint"),name=el("b","");
  const capture=el("div","mn-capture"),player=el("div","mn-lab-player");
  readout.setAttribute("aria-live","polite");status.setAttribute("role","status");
  bar.append(el("b","",c[0]+" · "+code(index+1)),readout);
  let selected=0,hold=null,large=false,closing=null;
  function plate(where,n){
   const svg=doc.createElementNS("http://www.w3.org/2000/svg","svg");
   svg.setAttribute("viewBox","0 0 320 138");svg.setAttribute("aria-hidden","true");svg.innerHTML=draw(n);
   where.replaceChildren(svg);where.scrollLeft=0;
  }
  function choose(n){
   selected=n;plate(live,n);readout.textContent=(n+1)+" / "+views.length+" · "+views[n];
   Array.from(slides.children).forEach((a,i)=>a.setAttribute("aria-pressed",String(i===n)));
  }
  const pin=btn(c[1],()=>{
   hold=hold===null?selected:null;pinned.hidden=hold===null;
   if(hold!==null){
    name.textContent=c[10]+" · "+views[hold];plate(reference,hold);choose((selected+1)%views.length);
   }else reference.replaceChildren();
   pin.textContent=hold===null?c[1]:c[2];pin.setAttribute("aria-pressed",String(hold!==null));
  },"mn-lab-tool",false);
  const zoom=btn(c[3],()=>{
   large=!large;wrap.classList.toggle("mn-large",large);
   zoom.textContent=large?c[4]:c[3];zoom.setAttribute("aria-pressed",String(large));
   for(const v of [live,reference])v.scrollLeft=large?(v.scrollWidth-v.clientWidth)/2:0;
  },"mn-lab-tool",false);
  function show(){
   if(closing){closing();return;}
   endScene?.();
   const film=episode.id==="empty-corridor"?"echo":episode.id;
   const v=el("video","mn-scene-video");v.muted=true;v.defaultMuted=true;v.playsInline=true;
   v.disablePictureInPicture=true;v.setAttribute("aria-label",episode.title+" · "+c[11]);
   v.setAttribute("preload","none");v.setAttribute("playsinline","");
   let raf=0,started=false,timeout;
   function close(failed=false){
    if(closing!==close)return;
    cancelAnimationFrame(raf);clearTimeout(timeout);
    closing=null;endScene=null;v.onloadedmetadata=v.onseeked=v.onerror=v.onended=null;
    v.pause();v.removeAttribute("src");v.load();player.replaceChildren();
    toggle.replaceChildren(pic,doc.createTextNode("▶ "+c[5]));toggle.setAttribute("aria-expanded","false");
    capture.hidden=true;sheet.hidden=false;pin.hidden=zoom.hidden=false;
    status.textContent=failed?c[7]:"";status.hidden=!failed;
   }
   function tick(){
    if(closing!==close)return;
    if(!v.isConnected||doc.hidden||v.currentTime>=to-.025){close();return;}
    raf=requestAnimationFrame(tick);
   }
   function play(){
    if(started||closing!==close)return;
    if(v.currentTime<from-.065||v.currentTime>=to){close(true);return;}
    started=true;v.style.visibility="visible";
    v.play().then(()=>clearTimeout(timeout)).catch(()=>close(true));tick();
   }
   closing=endScene=close;
   sheet.hidden=true;capture.hidden=false;pin.hidden=zoom.hidden=true;status.hidden=true;
   toggle.textContent="‹ "+c[6];toggle.setAttribute("aria-expanded","true");
   player.replaceChildren(v);v.style.visibility="hidden";
   v.onloadedmetadata=()=>{if(to>v.duration+.02)return close(true);v.onseeked=play;v.currentTime=from;};
   v.onerror=()=>close(true);v.onended=()=>close();
   timeout=setTimeout(()=>close(true),8000);
   v.src="vq-film-"+film+".mp4?cut=e1b31ee1a6b5#t="+from+","+to;v.load();
  }
  const toggle=btn("▶ "+c[5],show,"mn-lab-tool mn-cut");
  toggle.setAttribute("aria-expanded","false");toggle.dataset.start=from;toggle.dataset.end=to;
  const pic=el("img","mn-mini");pic.src="art-mn-"+episode.id+".webp";pic.alt="";pic.onerror=()=>pic.hidden=true;
  toggle.prepend(pic);
  views.forEach((v,i)=>{
   const slide=btn(v,()=>choose(i),"mn-slide",i===0);
   if(views===moonTimes)slide.setAttribute("aria-label",(clockSources[lang]||clockSources.en)[i]+" "+v);
   slides.append(slide);
  });
  choose(0);pinned.hidden=capture.hidden=status.hidden=true;pinned.append(name,reference);wrap.append(pinned,live);
  live.tabIndex=reference.tabIndex=0;live.setAttribute("aria-label",c[0]);reference.setAttribute("aria-label",c[10]);
  sheet.append(wrap,slides,hint);tools.append(pin,zoom,toggle);
  capture.append(player,el("div","mn-hint",c[11]));box.append(bar,sheet,capture,tools,status);
  return box;
 }
 function evidenceMedia(episode,index,p){
  let visual=null,animate=false;
  const make=cls=>el("div",cls);
  function timeline(parts){
   const n=make("mn-visual-timeline");
   parts.forEach((val,i)=>{const node=make("mn-visual-node");node.style.setProperty("--delay",String(i*.45)+"s");node.append(make("mn-visual-dot"),el("b","",val));n.append(node);});return n;
  }
  const key=episode.id+":"+index;
  if(key==="blue-envelope:2"){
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
   for(const [icon,mass] of [["📦 + ▰","4860 g"],["▰","4700 g"]]){const n=make("mn-visual-scale");n.append(el("span","",icon),el("b","",mass));visual.append(n);}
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
  const storyText=el("section","mn-story-context");if(r.i===0)storyText.append(el("p","",episode.intro));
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
  if(storyText.childElementCount)card.append(storyText);
  const challenge=el("section","mn-story-board");
  challenge.append(el("small","",r.i===9?w.deduce:w.lock),el("h2","mn-prompt",p.prompt||w["p"+r.i]));
  const lab=inspect(episode,r.i);
  if(lab)challenge.append(lab);
  const media=evidenceMedia(episode,r.i,p);
  if(media?.querySelector(".mn-media-replay"))challenge.append(media);
  if(p.board.length){
   const log=el("details","mn-log");
   log.append(el("summary","",(guide[lang]||guide.en)[9]+" · "+p.board.length));
   const timeSources=episode.id==="moonstone"&&r.i===0?(clockSources[lang]||clockSources.en):null;
   p.board.forEach((row,i)=>log.append(el("div","mn-record",timeSources?timeSources[i]+" · "+row.slice(-5):row)));
   log.open=!lab||r.submitted;challenge.append(log);
  }
  if(p.kind==="choice"){
   const choices=el("div","mn-options");
   for(const [index,o] of p.options.entries()){
    const val=typeof o==="string"?o:o.value, label=typeof o==="string"?o:o.text;
    const n=btn("",()=>guard(r,()=>storySubmit(r,val)),"mn-option");
    if(typeof o!=="string")n.append(el("b","",String.fromCharCode(65+index)));
    else n.classList.add("mn-value-option");
    n.append(el("span","",label));n.disabled=r.submitted;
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
    let solution=adventures().proof(p);
    if(episode.id==="moonstone"&&r.i===0){
     const [camera,museum]=adventures().calibration;
     solution=camera+" − "+museum+" = "+solution+" "+({zh:"分钟","zh-TW":"分鐘",ja:"分",ko:"분",id:"menit"}[lang]||"min");
    }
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
