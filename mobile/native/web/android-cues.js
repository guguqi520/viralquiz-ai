/* Included inside the native game-audio closure by prepare_app. All audio passes
 * through its consent, visibility, video and volume gates. No separate player. */
function createAndroidCues(w,d,tone,effect,preview) {
  'use strict';
  if (w.Capacitor?.getPlatform?.() !== 'android') return null;
  const now = () => w.performance.now();
  let streak = 0, gradeAt = -Infinity, touchAt = -Infinity, previous = null;
  const pluck = (hz, at=0, gain=.21, length=.19) => {
    tone(hz,at,length,gain);
    tone(hz*2.01,at,.082,gain*.24,'triangle',hz*1.98);
  };
  // Use confirmed answer events only. A pick or an intermediate move never
  // inspects a solution, a score, option text or the player's account.
  function play(kind) {
    if (w.VQNativeAge?.enabled && !w.VQNativeAge.allowed()) return true;
    if (w.speechSynthesis?.speaking) return true;
    switch (kind) {
      case 'preview':
        pluck(587.33,.035); pluck(880,.122,.18,.31); break;
      case 'start':
        streak=0; previous=null; gradeAt=-Infinity;
        tone(174.61,0,.22,.21,'triangle',349.23);
        pluck(523.25,.055); pluck(698.46,.135,.14,.28); break;
      case 'correct': {
        gradeAt=now();
        const notes=[523.25,659.25,783.99,1046.50,1318.51];
        const step=Math.min(2,Math.floor(streak++/2));
        pluck(notes[step]); pluck(notes[step+1],.069,.17);
        pluck(notes[step+2],.137,.15,.32);
        if(streak%3===0) pluck(1567.98,.235,.095,.34);
        break;
      }
      case 'wrong':
        streak=0; gradeAt=now();
        tone(329.63,0,.20,.18,'triangle',246.94);
        tone(220,.105,.235,.13,'sine',196); break;
      case 'neutral': case 'timeout':
        streak=0; gradeAt=now(); return false;
      case 'finish': {
        // When the last answer also ends a round, leave the grade room to ring.
        const at=Math.max(0,.36-(now()-gradeAt)/1000);
        tone(196,at,.49,.17,'triangle',261.63);
        [392,523.25,659.25,783.99,1046.50].forEach((f,i)=>pluck(f,at+i*.076,.15,.40));
        break;
      }
      case 'card':
        tone(1150,0,.055,.105,'triangle',390);
        tone(435,.043,.085,.12,'triangle',210); break;
      case 'clue':
        tone(330,0,.235,.17,'sine',659);
        pluck(987.77,.101,.115,.36); break;
      case 'pour':
        [315,437,621].forEach((f,i)=>tone(f,i*.064,.108,.145,'sine',f*1.46)); break;
      case 'key':
        tone(820,0,.091,.14,'sine',690); tone(204,0,.062,.16,'triangle',122); break;
      case 'mark':
        pluck(587.33,0,.155,.115); break;
      case 'lock':
        pluck(784,0,.16,.14); pluck(1046.5,.066,.11,.22); break;
      case 'retry':
        tone(280,0,.127,.145,'triangle',218); break;
      case 'tick': case 'lastTick':
        tone(kind==='tick'?622:831,0,.091,.14,'triangle',kind==='tick'?494:698);
        tone(196,0,.09,.125,'sine',123); break;
      default: return false;
    }
    return true;
  }
  function tick(seconds) {
    if (seconds===previous) return;
    previous=seconds;
    if (seconds>0 && seconds<=3 && Number.isInteger(seconds))
      effect(seconds===1?'lastTick':'tick');
  }
  const actions=[
    ['.mn-key,.tm-key,.tm-dir,.tp-arrow,.tp-nudges button','key'],
    ['.mn-clue,.tc-envelope,#hints button','clue'],
    ['.tc-cell,.swx-card','card'],
    ['.tw-stage[data-game="coffee"] .swx-actions .tw-go','pour'],
    ['.tws-guide,.tp-range','mark']
  ];
  function action(event) {
    if(!event.isTrusted || event.defaultPrevented) return;
    const el=event.target?.closest?.('button,.tp-range');
    if(!el || el.disabled || el.closest('[inert],[aria-disabled=true]') || now()-touchAt<55) return;
    for(const [selector,kind] of actions) if(el.matches(selector)){
      touchAt=now(); effect(kind); return;
    }
  }
  d.addEventListener('click',action,true);
  d.addEventListener('change',e=>{
    if(e.target.matches?.('.vq-audio-check input,.vq-audio-volume input')) preview(e.target);
  });
  return {play,tick};
}
