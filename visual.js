// Public all-ages entry points. Replace legacy one-shot "door" and
// "circle illusion" demos with replayable five-question game collections.
// No adult assets, content, tracking or premium access.
function visualTiles(){
 if(typeof VQLocale!=="undefined"&&VQLocale.isExtended())return "";
 return `<button class="tile visualtile doors" data-game-key="doors" onclick="VQFortune.start('doors')"><span>🚪 ✨ 🚪</span><b>${t('Behind the Mystery Doors','神秘门后惊喜')}</b><span class="tile-subtitle">${t('Which door would you dare to open?','这三扇门，你敢选哪扇？')}</span><span class="tile-meta">${t('One more door?','不服？再开一扇')} →</span></button>`;
}
// Compatibility for old game actions: never show a single-question dead end.
function visualPlay(type){
 if(type==='illusion'&&typeof VQVisualArcade!=='undefined')return VQVisualArcade.start();
 if(typeof VQFortune!=='undefined')return VQFortune.start('doors');
}
function visualRender(){
 if(typeof VQFortune!=='undefined')return VQFortune.relabel();
}
