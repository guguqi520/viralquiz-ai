// Public all-ages entry points. Replace legacy one-shot "door" and
// "circle illusion" demos with replayable five-question game collections.
// No adult assets, content, tracking or premium access.
function visualTiles(){
 return `<button class="tile visualtile doors" onclick="VQFortune.start('doors')"><span>🚪 ✨ 🚪</span><b>${t('Behind the Mystery Doors','神秘门后惊喜')}</b><span class="tile-subtitle">${t('12 funny door situations, five choices per round.','12个脑洞开门情境，每局5次选择，门后有梗。')}</span><span class="tile-meta">${t('12 scenarios · Keep playing','12种情境 · 可以继续玩')} →</span></button>`;
}
// Compatibility for old game actions: never show a single-question dead end.
function visualPlay(type){
 if(type==='illusion'&&typeof VQVisualArcade!=='undefined')return VQVisualArcade.start();
 if(typeof VQFortune!=='undefined')return VQFortune.start('doors');
}
function visualRender(){
 if(typeof VQFortune!=='undefined')return VQFortune.relabel();
}
