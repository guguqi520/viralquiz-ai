/* Retired video links lead to a complete, translated puzzle round.
   No video, audio, previous/next clip controls or fixed-answer clip is loaded. */
function videoOpen(){
 if(typeof VQPlayer==='undefined')return;
 if(!VQPlayer.require(()=>videoOpen(),VQPlayer.route('puzzle-rules')))return;
 if(typeof VQPuzzleLab!=='undefined')VQPuzzleLab.start('rules');
}
