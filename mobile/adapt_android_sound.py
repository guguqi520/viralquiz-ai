"""Install the Android cue profile in the local Capacitor copy only.

Reuse the shared mixer, gesture and opt-in preferences. Check all integration
points before writing. No timer, score, hint or solution is changed here.
"""
from pathlib import Path


def apply(dest: Path) -> None:
    profile = (Path(__file__).parent / 'native/web/android-cues.js').read_text()
    files = {}

    def edit(filename, old, new, expected=1):
        path = dest / filename
        if path not in files:
            files[path] = path.read_text()
        if files[path].count(old) != expected:
            raise RuntimeError(f"Android sound integration changed in {filename} at {old[:48]}")
        files[path] = files[path].replace(old, new)

    audio = 'game-audio.js'
    edit(audio, 'function effect(kind){', profile + """
const androidCues=createAndroidCues(w,d,tone,effect,input=>{
 if ((input===ui?.fx || input===ui?.slider) && pref.fx && pref.volume>0)
   void gesture().then(()=>effect('preview'));
});
function effect(kind){""")
    edit(audio, 'if(kind==="correct"){', '''if(androidCues) {
   if(!pref.volume) return;
   try { if(androidCues.play(kind))return; } catch { return; }
 }
 if(kind==="correct"){''')
    edit(audio, 'Object.freeze({setScene,roundStart,',
         'Object.freeze({tick:androidCues?.tick,setScene,roundStart,')
    # Preserve visual feedback and the metadata used by the verified result.
    # Skip the older independent answer-sound switch only on mixed pages.
    guard = 'if (!Audio || !win.MutationObserver || !doc.body) return;'
    edit('game-feedback.js', guard, guard + """
    if (win.Capacitor?.getPlatform?.()==='android' && win.VQGameAudio?.tick) return;""")
    tick = 'window.VQGameAudio?.tick?.'
    anchor = "text.classList.toggle('is-urgent',left<=5);"
    edit('index.html', anchor, anchor + tick + '(left);')
    anchor = 'el.classList.toggle("urgent",!answered&&secs<=5);'
    edit('free-library-player.js', anchor, anchor + 'if(!answered)' + tick + '(secs);')
    anchor = 'seconds=Math.max(0,seconds-1);paintTimer();'
    edit('premium-library.js', anchor, anchor + tick + '(seconds);')
    anchor = 'if(timer)timer.textContent=Math.ceil(r.remaining/1000)+"s";'
    edit('midnight.js', anchor, anchor + 'if(timer)' + tick + '(Math.ceil(r.remaining/1000));', 2)
    # Only sub-rounds without a final grade need a separate audible response.
    anchor = 'if (!ok) clean = false;'
    edit('twist-spot.js', anchor, anchor +
         "if (i+1<count && window.VQGameAudio?.tick) window.VQGameAudio.effect(ok?'lock':'retry');")
    for path, source in files.items():
        path.write_text(source)
