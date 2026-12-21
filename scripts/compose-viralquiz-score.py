"""Original procedural score for ViralQuiz. No samples or third-party music.
Run from project root: python scripts/compose-viralquiz-score.py
Uses NumPy and ffmpeg to render four gapless, low-volume stereo loop masters.
Every melody, harmony, rhythm and instrument is authored here.
"""
import math
from pathlib import Path
import subprocess
import tempfile
import wave
import numpy as np

SR = 32000
ROOT = Path(__file__).resolve().parents[1]
RNG = np.random.default_rng(212026)

def hz(note): return 440 * 2 ** ((note - 69)/12)

def voice(note, length, kind):
    t=np.arange(max(1,round(length*SR)))/SR; f=hz(note)
    phi=2*np.pi*f*t
    if kind=="glass":
        y=(np.sin(phi)+.24*np.sin(2.003*phi)+.11*np.sin(3.98*phi))*np.exp(-t*5)
        attack=.012; release=.09
    elif kind=="pluck":
        y=(np.sin(phi)+.36*np.sin(2*phi)+.14*np.sin(3*phi+.5))*np.exp(-t*3.8)
        attack=.007; release=.07
    elif kind=="bass":
        y=(np.sin(phi)+.19*np.sin(2*phi))*np.exp(-t*.95)
        attack=.035; release=.12
    elif kind=="pad":
        y=(np.sin(phi)+.38*np.sin(phi*1.002)+.17*np.sin(2*phi))*(.78+.22*np.sin(2*np.pi*.18*t))
        attack=.25; release=.38
    elif kind=="strings":
        y=(np.sin(phi)+.29*np.sin(2*phi)+.13*np.sin(3*phi))*(.8+.2*np.sin(2*np.pi*.31*t))
        attack=.14; release=.25
    else:
        y=np.sin(phi)*np.exp(-t*11)
        attack=.004; release=.06
    env=np.minimum(1,t/attack)*np.minimum(1,np.maximum(0,(length-t)/release))
    return y*env

def place(track,note,beat,duration,bpm,kind,amp,pan):
    n=len(track);sec=60/bpm
    sig=voice(note,duration*sec,kind)*amp
    at=round(beat*sec*SR);idx=(at+np.arange(len(sig)))%n
    # Constant-power stereo position. Wrap releases at the loop boundary.
    angle=(pan+1)*math.pi/4
    track[idx,0]+=sig*math.cos(angle);track[idx,1]+=sig*math.sin(angle)

# Four original scores, related by a small four-note identity motif, voiced distinctly.
# Entries: chord roots with voicings, alternate eight-bar melody, tempo, instrumentation.
SCORES={
 "theme":dict(bpm=96,chords=[[48,55,60,64],[45,52,57,60],[41,48,53,57],[43,50,55,59],
                           [48,55,60,64],[45,52,57,60],[50,57,62,65],[43,50,55,59]],
               melody=[[72,76,79,74],[76,72,69,71],[69,72,77,76],[74,71,67,69],
                       [72,76,79,81],[76,72,69,72],[74,77,81,76],[74,71,67,72]],kind="glass",style="warm"),
 "twist":dict(bpm=112,chords=[[45,52,57,60],[48,55,60,64],[43,50,55,59],[41,48,53,57],
                           [45,52,57,60],[48,55,60,64],[50,57,62,65],[43,50,55,59]],
              melody=[[69,72,76,71],[72,76,79,74],[71,74,67,69],[69,72,65,67],
                      [69,72,76,79],[76,74,72,69],[74,77,81,76],[71,74,67,69]],kind="pluck",style="play"),
 "midnight":dict(bpm=76,chords=[[45,52,57,60],[41,48,53,56],[50,57,62,65],[40,47,52,55],
                              [45,52,57,60],[43,50,55,58],[41,48,53,57],[40,47,52,56]],
                 melody=[[69,72,76,71],[68,65,60,64],[69,74,77,72],[71,67,64,68],
                         [69,72,76,79],[74,70,67,69],[69,65,72,68],[71,68,64,69]],kind="glass",style="noir"),
 "focus":dict(bpm=84,chords=[[50,57,62,65],[46,53,58,62],[53,60,65,69],[48,55,60,64],
                           [50,57,62,65],[45,52,57,60],[46,53,58,62],[48,55,60,64]],
              melody=[[74,77,81,76],[70,74,77,72],[72,77,81,79],[76,72,67,69],
                      [74,77,81,84],[76,72,69,71],[74,70,65,69],[76,72,67,74]],kind="glass",style="calm"),
}
def render(name,score):
    bpm=score['bpm'];n=round(64*60/bpm*SR);track=np.zeros((n,2),np.float64)
    for bar in range(16):
        chord=score['chords'][bar%8];mel=score['melody'][bar%8];b=4*bar
        sty=score['style']
        for j,p in enumerate(chord):
            place(track,p,b,3.85,bpm,"strings" if sty=="noir" else "pad",.034,(-.62+.41*j))
        # Soft repeating pulse; the focus score has longer bass notes.
        for at in ([0,2.5] if sty in ("play","warm") else [0]):
            place(track,chord[0]-12,b+at,1.35 if sty=="play" else 2.5,bpm,"bass",.072,-.08)
        slots=[.0,1.25,2.0,3.25] if sty=="play" else [.25,1.5,2.5,3.25]
        for j,(at,p) in enumerate(zip(slots,mel)):
            if sty=="calm" and (j==1 or bar%2 and j==3):continue
            if sty=="noir" and (j==1 and bar%2==0):continue
            note=p+(12 if bar>=8 and j==2 and sty=="play" else 0)
            place(track,note,b+at,1.0 if sty=="play" else 1.5,bpm,score["kind"],.052 if sty=="play" else .042,(-.32+.22*j))
            # Tiny in-tempo echo, baked into score, no external samples.
            place(track,note,b+at+.375,.85,bpm,score["kind"],.013,.45)
        if sty=="play":
            for j in [0,1.5,2,3.5]:
                place(track,chord[0],b+j,.13,bpm,"tap",.044,-.20)
            for j in [1,3]:
                place(track,chord[2]+12,b+j,.17,bpm,"tap",.021,.3)
        elif sty=="noir":
            place(track,chord[1]+12,b+3.1,.8,bpm,"pluck",.023,.42)
    # Soft saturation, loop-safe DC removal; generous headroom for FX.
    track-=track.mean(axis=0);track=np.tanh(track*1.7)
    track*=.56/max(np.max(np.abs(track)),.56)
    out=ROOT/f"vq-music-{name}.mp3"
    with tempfile.TemporaryDirectory() as tmp:
        src=Path(tmp)/"score.wav"
        with wave.open(str(src),"wb") as f:
            f.setnchannels(2);f.setsampwidth(2);f.setframerate(SR);f.writeframes((track*32767).astype("<i2").tobytes())
        subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y","-i",str(src),"-codec:a","libmp3lame","-b:a","64k","-metadata","artist=ViralQuiz","-metadata",f"title=ViralQuiz Original Score - {name}",str(out)],check=True)
    print(name,round(n/SR,2),out.stat().st_size)
if __name__=="__main__":
    for k,v in SCORES.items():render(k,v)
