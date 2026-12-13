/* Public, translated discovery cards. Gameplay stays behind the normal entry gate. */
(function(root){
 'use strict';
 const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
 const copy=key=>escape(root.VQLocale.message('puzzleLab.'+key));
 function markup(){
  return '<section id="puzzle-lab" class="puzzle-discovery" aria-labelledby="puzzle-lab-heading">'+
   '<div class="puzzle-discovery-heading"><h2 id="puzzle-lab-heading">'+copy('sectionTitle')+'</h2><p>'+copy('sectionNote')+'</p></div>'+
   '<div class="grid">'+['rules','balance','repair'].map(kind=>
    '<button type="button" class="tile puzzle-tile puzzle-tile-'+kind+'" data-game-key="'+kind+'" onclick="VQPuzzleLab.start(\''+kind+'\')">'+
    '<span aria-hidden="true">◇</span><b>'+copy(kind+'Title')+'</b><span class="tile-subtitle">'+copy(kind+'Note')+'</span>'+
    '<span class="tile-meta">'+copy('play')+' <span aria-hidden="true">→</span></span></button>').join('')+'</div></section>';
 }
 root.VQHomePuzzles=Object.freeze({markup});
})(typeof window!=='undefined'?window:globalThis);
