// Static, non-graphic educational illustrations. No remote images or animation.
function adultEscape(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}

function adultIllustration(question, language = 0) {
  const kinds = ['consent','communication','barrier','test','anatomy-female','anatomy-male','calendar','heart','care','privacy'];
  const kind = kinds.includes(question.visual?.kind) ? question.visual.kind : 'care';
  const labels = (question.visual?.labels || []).slice(0,3).map(pair => String(Array.isArray(pair) ? pair[language] || pair[0] || '' : '').slice(0,45));
  const word = (en,zh) => language ? zh : en;
  const text = (x,y,value,size=18,fill='#edf1ff') => `<text x="${x}" y="${y}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="${size}" fill="${fill}">${adultEscape(value)}</text>`;
  const pill = (x,y,value,width=156) => {
    const units=Array.from(value).reduce((sum,ch)=>sum+(/[\u3000-\u9fff]/.test(ch)?1.8:1),0);
    const size=units>21?12:units>17?14:16;
    return `<rect x="${x-width/2}" y="${y-21}" width="${width}" height="38" rx="19" fill="#263653" stroke="#546184"/>${text(x,y+4,value,size)}`;
  };
  const person = (x,y,color='#ac96ed',flip=false) => `<g transform="translate(${x} ${y})${flip?' scale(-1 1)':''}"><circle cy="-38" r="25" fill="${color}"/><path d="M-42 54V12Q-42-2-24-7Q0-15 24-7Q42-2 42 12V54Z" fill="${color}" opacity=".82"/><path d="M-23 22L-38 49M23 22L38 49" stroke="#18243c" stroke-width="6" stroke-linecap="round"/></g>`;
  const bubble = (x,y,width,value,fill='#293d59') => `<path d="M${x} ${y}h${width}q12 0 12 12v38q0 12-12 12h-${width-24}l-21 17v-17h-3q-12 0-12-12v-38q0-12 12-12Z" fill="${fill}" stroke="#6a7898"/>${text(x+width/2,y+36,value,17)}`;
  const notes = labels.map((value,i) => pill(300+(i-(labels.length-1)/2)*174,306,value)).join('');
  let art = '';
  if (kind === 'consent') {
    art = `${person(150,179)}${person(450,179,'#74cbd3',true)}<path d="M225 167H375" stroke="#7e8aa9" stroke-width="3" stroke-dasharray="7 9"/><rect x="269" y="135" width="62" height="62" rx="18" fill="#28344f" stroke="#d6b3ee" stroke-width="3"/>${text(300,178,'?',36,'#d6b3ee')}${bubble(70,44,150,word('One person','一位成年人'))}${bubble(380,44,150,word('Their partner','另一位成年人'))}`;
  } else if (kind === 'communication') {
    art = `${person(145,195,'#ad98e8')}${person(455,195,'#74cbd3',true)}${bubble(62,42,188,labels[0]||word('A conversation','一次对话'))}${bubble(350,44,188,labels[1]||word('Another view','另一种想法'))}<path d="M228 205Q300 245 372 205" fill="none" stroke="#a7b5d8" stroke-width="3" stroke-dasharray="7 7"/>`;
  } else if (kind === 'barrier') {
    art = `<rect x="95" y="62" width="180" height="184" rx="14" fill="#37486c" stroke="#93a5d2" stroke-width="3"/><path d="M109 80H260M109 230H260" stroke="#93a5d2" stroke-width="3" stroke-dasharray="8 5"/><circle cx="185" cy="153" r="52" fill="#b8a2e9" fill-opacity=".16" stroke="#c4b1ef" stroke-width="5"/><circle cx="185" cy="153" r="35" fill="none" stroke="#c4b1ef" stroke-width="3"/><rect x="366" y="109" width="106" height="138" rx="25" fill="#255169" stroke="#6ed2d7" stroke-width="3"/><rect x="390" y="65" width="58" height="45" rx="7" fill="#7696b8"/><path d="M410 61V47H462V60" fill="none" stroke="#c7d7ed" stroke-width="9" stroke-linejoin="round"/><path d="M419 145Q390 182 419 192Q447 183 419 145Z" fill="#72d0dc"/>`;
  } else if (kind === 'test') {
    art = `<rect x="83" y="55" width="220" height="203" rx="18" fill="#243753" stroke="#8193b7" stroke-width="3"/><rect x="145" y="36" width="95" height="36" rx="10" fill="#7f72aa"/><path d="M112 106H266M112 149H230M112 192H252" stroke="#879bbf" stroke-width="8" stroke-linecap="round"/><g stroke="#a9d6df" stroke-width="3"><rect x="364" y="77" width="40" height="161" rx="19" fill="#205065"/><rect x="430" y="104" width="40" height="134" rx="19" fill="#3c426c"/><path d="M368 161H400M434 171H466" stroke="#a4dce1" stroke-width="5"/></g><rect x="358" y="65" width="52" height="23" rx="7" fill="#9b8ad0"/><rect x="424" y="94" width="52" height="23" rx="7" fill="#71b8c9"/><circle cx="487" cy="241" r="31" fill="#20324c" stroke="#b6c4e1" stroke-width="3"/>${text(487,249,'?',25)}`;
  } else if (kind === 'anatomy-female') {
    art = `<path d="M272 102Q300 80 328 102L322 164Q316 182 300 185Q284 182 278 164Z" fill="#d892b9" stroke="#f3bfd4" stroke-width="3"/><path d="M274 111Q235 55 171 94M326 111Q365 55 429 94" fill="none" stroke="#d892b9" stroke-width="12" stroke-linecap="round"/><path d="M171 94L159 89M171 94L162 104M429 94L441 89M429 94L438 104" stroke="#e5acc9" stroke-width="4" stroke-linecap="round"/><ellipse cx="150" cy="112" rx="30" ry="20" fill="#b9a4e8" stroke="#dcd0fa" stroke-width="3"/><ellipse cx="450" cy="112" rx="30" ry="20" fill="#b9a4e8" stroke="#dcd0fa" stroke-width="3"/><path d="M300 183V207" stroke="#edbbcc" stroke-width="18"/><path d="M300 208V260" stroke="#9e8cd1" stroke-width="32"/><path d="M300 112V174" stroke="#f8d3df" stroke-width="4" stroke-linecap="round"/>`;
  } else if (kind === 'anatomy-male') {
    art = `<ellipse cx="321" cy="94" rx="61" ry="40" fill="#537294" stroke="#9ebcda" stroke-width="3"/><ellipse cx="323" cy="155" rx="32" ry="20" fill="#b98db8" stroke="#e2b5d2" stroke-width="3"/><ellipse cx="208" cy="223" rx="32" ry="40" fill="#d99cbd" stroke="#f1bfd3" stroke-width="3"/><path d="M211 180Q179 176 172 210Q166 237 181 254" fill="none" stroke="#ad98da" stroke-width="8" stroke-linecap="round"/><path d="M180 192Q155 123 217 65Q260 29 313 54Q382 90 354 132L331 143" fill="none" stroke="#ad98da" stroke-width="8" stroke-linecap="round"/><path d="M321 132V164Q321 195 359 202L435 225" fill="none" stroke="#86c9dd" stroke-width="10" stroke-linecap="round"/><path d="M364 116Q391 96 396 118Q399 138 363 139" fill="#b49bcf" stroke="#d7c3e6" stroke-width="3"/>`;
  } else if (kind === 'calendar') {
    art = `<rect x="151" y="55" width="298" height="196" rx="20" fill="#233753" stroke="#8196bd" stroke-width="3"/><path d="M151 108H449" stroke="#8196bd" stroke-width="3"/><path d="M218 36V75M382 36V75" stroke="#b6a2e7" stroke-width="13" stroke-linecap="round"/>${Array.from({length:15},(_,i)=>`<rect x="${178+(i%5)*51}" y="${128+Math.floor(i/5)*37}" width="32" height="23" rx="6" fill="${[1,7,13].includes(i)?'#a692dc':'#4c6484'}"/>`).join('')}<circle cx="464" cy="218" r="39" fill="#283751" stroke="#7ececb" stroke-width="3"/><path d="M464 194V218L482 231" fill="none" stroke="#bdede3" stroke-width="5" stroke-linecap="round"/>`;
  } else if (kind === 'heart') {
    art = `<path d="M300 244C146 144 219 66 300 126C381 66 454 144 300 244Z" fill="#aa718e" stroke="#edb0c8" stroke-width="4"/><path d="M202 175H254L273 144L292 197L314 163L329 175H399" fill="none" stroke="#f4d4df" stroke-width="4" stroke-linejoin="round"/><circle cx="122" cy="82" r="36" fill="#243651" stroke="#7f9bb9" stroke-width="3"/><path d="M130 60A22 22 0 1 0 144 89A23 23 0 0 1 130 60Z" fill="#b2a7e1"/><circle cx="478" cy="82" r="36" fill="#243651" stroke="#7f9bb9" stroke-width="3"/><path d="M458 85Q478 54 498 85M460 99Q478 70 496 99" fill="none" stroke="#82c8d1" stroke-width="4"/>`;
  } else if (kind === 'privacy') {
    art = `<rect x="197" y="35" width="206" height="231" rx="28" fill="#293a58" stroke="#8fa6ce" stroke-width="4"/><path d="M265 52H335" stroke="#91a3c3" stroke-width="8" stroke-linecap="round"/><path d="M260 134V112A40 40 0 0 1 340 112V134" fill="none" stroke="#c4b3eb" stroke-width="12"/><rect x="245" y="128" width="110" height="91" rx="17" fill="#b6a0e2"/><circle cx="300" cy="166" r="10" fill="#27314b"/><path d="M300 173V190" stroke="#27314b" stroke-width="8" stroke-linecap="round"/><path d="M101 125H164M436 125H499" stroke="#6984a8" stroke-width="3" stroke-dasharray="8 8"/>`;
  } else {
    art = `${person(150,199,'#9e94d5')}${person(447,165,'#7abac7')}<rect x="278" y="162" width="243" height="17" rx="8" fill="#8091b4"/><path d="M305 179V253M491 179V253" stroke="#53698f" stroke-width="10"/><rect x="307" y="87" width="68" height="85" rx="8" fill="#d6e1ee"/><path d="M323 111H360M323 129H352M323 146H359" stroke="#768aaa" stroke-width="5"/><path d="M437 193H455M446 184V202" stroke="#d0f4ee" stroke-width="5"/>${bubble(68,39,156,labels[0]||word('A question','一个疑问'))}`;
  }
  const description = word('Static educational illustration: ','静态教育示意图：') + labels.join(word(', ','、'));
  return `<svg class="adult-illustration" viewBox="0 0 600 350" role="img" aria-label="${adultEscape(description)}"><rect x="1" y="1" width="598" height="348" rx="24" fill="#142039" stroke="#425576"/>${art}${notes}</svg>`;
}
