# mix.py — the sound of a story, made in code (no samples, no licences to worry about).
#   uv run -q --with numpy --with scipy python tools/mix.py <story-dir>
# Reads story.json ("music": happy | mystery | sad | horror | none), voice/voice.wav and out/plan.json (cues),
# writes out/mix.wav: music bed (ducked under the voice) + sound effects on the picture's events + the voice, -14 LUFS.
import json, sys, subprocess, pathlib, wave
import numpy as np

SR = 44100
D = pathlib.Path(sys.argv[1]); OUT = D / 'out'
story = json.load(open(D / 'story.json')); plan = json.load(open(OUT / 'plan.json'))
DUR = plan['duration']; N = int(DUR * SR) + SR
R = np.random.default_rng(5)
t_ = lambda d: np.arange(int(d * SR)) / SR

def read_wav(p):
    tmp = OUT / '_v.raw'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(p), '-f', 's16le', '-ac', '1', '-ar', str(SR), str(tmp)], check=True)
    x = np.frombuffer(open(tmp, 'rb').read(), dtype=np.int16).astype(np.float32) / 32768; tmp.unlink(); return x
from scipy.signal import lfilter
def lp(x, a):  # one-pole low-pass, a in (0,1): higher = brighter
    return lfilter([a], [1, a - 1], x)
def env(n, a, r):
    e = np.ones(n); na = max(1, int(a * SR)); e[:na] = np.linspace(0, 1, na); nr = min(n - na, int(r * SR))
    if nr > 0: e[-nr:] *= np.linspace(1, 0, nr) ** 2
    return e
def note(f, d, kind='pluck', vel=1.0):
    tt = t_(d)
    if kind == 'pluck': x = (np.sin(2 * np.pi * f * tt) + 0.35 * np.sin(4 * np.pi * f * tt) + 0.12 * np.sin(6 * np.pi * f * tt)) * np.exp(-tt * 7)
    elif kind == 'bell': x = (np.sin(2 * np.pi * f * tt) + 0.5 * np.sin(2 * np.pi * f * 2.76 * tt) * np.exp(-tt * 4)) * np.exp(-tt * 3.2)
    elif kind == 'bass': x = np.sin(2 * np.pi * f * tt) * np.exp(-tt * 3) + 0.25 * np.sin(4 * np.pi * f * tt) * np.exp(-tt * 6)
    elif kind == 'pad': x = sum(np.sin(2 * np.pi * f * k * tt + k) / k for k in (1, 2, 3)) * env(len(tt), 0.6, 0.8)
    else: x = np.sin(2 * np.pi * f * tt)
    return x * vel
def declick(x):  # every sound starts and ends at zero: 4 ms fade in, 25 ms fade out (a cut-off note = a click)
    x = np.array(x, dtype=float); n = len(x); a = min(n // 4, int(0.004 * SR)); r = min(n // 3, int(0.025 * SR))
    if a > 0: x[:a] *= np.linspace(0, 1, a)
    if r > 0: x[-r:] *= np.linspace(1, 0, r) ** 2
    return x
def place(buf, x, at):
    s = int(at * SR)
    if x is None or s >= len(buf): return
    x = declick(x)
    e = min(len(buf), s + len(x)); buf[s:e] += x[:e - s]
hz = lambda m: 440 * 2 ** ((m - 69) / 12)

def music(kind):
    m = np.zeros(N)
    if kind == 'none': return m
    if kind in ('happy', 'comedy'):
        bpm = 112; beat = 60 / bpm; prog = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]]  # C G Am F
        mel = [72, 76, 79, 76, 74, 71, 74, 79, 72, 76, 74, 72, 69, 72, 77, 76]
        for bar in range(int(DUR / (4 * beat)) + 2):
            ch = prog[bar % 4]; t0 = bar * 4 * beat
            place(m, note(hz(ch[0] - 24), 4 * beat, 'bass', 0.55), t0); place(m, note(hz(ch[0] - 24), 2 * beat, 'bass', 0.4), t0 + 2 * beat)
            for k in range(8):
                place(m, note(hz(ch[k % 3] + 12), beat, 'pluck', 0.16), t0 + k * beat / 2)
            for k in range(4): place(m, note(hz(mel[(bar * 4 + k) % 16]), beat * 0.9, 'bell', 0.13), t0 + k * beat)
            # no shaker/hi-hat: noise bursts on the beat read as clicking (Erik, Dec 2 2026)
    elif kind in ('mystery', 'horror', 'sad'):
        base = {'mystery': [57, 53, 55, 52], 'horror': [45, 46, 45, 44], 'sad': [57, 53, 48, 55]}[kind]
        bar = 4.0
        for b in range(int(DUR / bar) + 2):
            r = base[b % 4]; t0 = b * bar
            for iv in ((0, 3, 7) if kind != 'horror' else (0, 1, 6)): place(m, note(hz(r + iv), bar + 1.0, 'pad', 0.09), t0)
            place(m, note(hz(r - 12), bar, 'bass', 0.35), t0)
            if kind != 'horror':
                for k, iv in enumerate((12, 15, 19, 15)): place(m, note(hz(r + iv + 12), 1.2, 'bell', 0.07), t0 + k * 1.0)
            else:
                place(m, note(hz(r + 24 + 1), 2.5, 'bell', 0.05), t0 + 1.7)
        m = lp(m, 0.25) if kind == 'horror' else m
    return m

def sfx(kind):
    if kind == 'cut': return None  # no sound on cuts (Erik: the tick on every transition is annoying)
    if kind == 'poof':
        d = 0.55; n = R.standard_normal(int(d * SR)); return lp(lp(n, 0.06), 0.2) * env(len(n), 0.06, 0.4) * 0.55  # soft puff, not a boom
    if kind in ('pop', 'confetti'):
        tt = t_(0.12); return np.sin(2 * np.pi * (900 - 3000 * tt) * tt) * np.exp(-tt * 40) * 0.6
    if kind in ('money', 'cash'):
        x = np.zeros(int(0.7 * SR)); place(x, note(hz(88), 0.5, 'bell', 0.45), 0); place(x, note(hz(93), 0.5, 'bell', 0.45), 0.09); return x
    if kind in ('shake', 'hit'):  # soft cartoon bonk, no noise crack (Erik: the old one sounded like a gunshot)
        tt = t_(0.25); return np.sin(2 * np.pi * (320 - 500 * tt) * tt) * np.exp(-tt * 14) * 0.35
    if kind == 'rise':  # soft rising "whee" for lift-off: a gliding sine with a little vibrato, no noise
        tt = t_(1.5); f = 260 + 520 * (tt / 1.5) ** 1.6 + 8 * np.sin(2 * np.pi * 6 * tt); ph = 2 * np.pi * np.cumsum(f) / SR
        return (np.sin(ph) + 0.3 * np.sin(2 * ph)) * env(len(tt), 0.25, 0.5) * 0.22
    if kind == 'chime':  # gentle two-note chime for a small win (+1 THANKS)
        x = np.zeros(int(0.9 * SR)); place(x, note(hz(88), 0.7, 'bell', 0.22), 0); place(x, note(hz(93), 0.7, 'bell', 0.22), 0.12); return x
    if kind == 'roar':  # cartoon lion roar: low growl swell, no sharp attack (never a bang)
        tt = t_(1.4); f = 95 - 25 * tt / 1.4; ph = 2 * np.pi * np.cumsum(f) / SR
        growl = sum(np.sin(k * ph) / k for k in range(1, 9)) * (1 + 0.55 * np.sin(2 * np.pi * 24 * tt))
        breath = lp(R.standard_normal(len(tt)), 0.06) * 3
        return lp(growl * 0.5 + breath * 0.5, 0.18) * env(len(tt), 0.15, 0.6) * 0.3
    if kind == 'flash': return None  # no sound on the flash transition (Erik: no swoosh on transitions; the old noise swell ended in a click)
    if kind == 'hearts': x = np.zeros(int(0.6 * SR)); [place(x, note(hz(m), 0.4, 'bell', 0.25), i * 0.08) for i, m in enumerate((79, 83, 86))]; return x
    if kind == 'whoosh': return None  # banned (Erik: no whoosh on cuts/transitions)
    if kind == 'ding': return note(hz(84), 0.8, 'bell', 0.4)
    if kind == 'boom': tt = t_(1.2); return np.sin(2 * np.pi * (45 + 40 * np.exp(-tt * 8)) * tt) * np.exp(-tt * 3) * 1.0
    return np.zeros(10)

voice = read_wav(D / 'voice' / 'voice.wav'); voice = np.pad(voice, (0, max(0, N - len(voice))))[:N]
mood = story.get('music') or 'happy'
SKILL = pathlib.Path(__file__).resolve().parent.parent
track = next((c for c in (D / mood, SKILL / 'assets' / 'music' / mood, SKILL / 'assets' / 'music' / (mood + '.mp3')) if c.is_file()), None)
if track:  # a real music file: loop it to the video's length, keep it well under the voice
    m = read_wav(track); m = np.tile(m, N // len(m) + 1)[:N]
    m = m * np.minimum(1, np.arange(N) / (0.3 * SR)) * np.minimum(1, (N - SR - np.arange(N)) / (0.8 * SR)).clip(0, 1)
    mus = m / (np.sqrt(np.mean(m[:int(DUR * SR)] ** 2)) + 1e-9) * 0.09
else:  # no such file (the song is downloaded at run time): fall back to the generated music
    mus = music(mood if mood in ('none', 'happy', 'comedy', 'mystery', 'sad', 'horror') else 'happy')[:N]
# duck: follow the voice envelope
envv = np.convolve(np.abs(voice), np.ones(int(0.12 * SR)) / int(0.12 * SR), mode='same'); duck = 1 - 0.55 * np.clip(envv / 0.04, 0, 1)
mus = (mus if track else mus / (np.max(np.abs(mus)) + 1e-9) * 0.22) * duck
fx = np.zeros(N)
for c in plan.get('cues', []): place(fx, sfx(c['kind']), c['t'])
mix = voice * 1.0 + mus + fx * 0.55
mix = np.tanh(mix * 1.1) / 1.1
pcm = (np.clip(mix[:int(DUR * SR)], -1, 1) * 32767).astype(np.int16)
raw = OUT / '_mix_raw.wav'
with wave.open(str(raw), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(raw), '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', str(SR), '-ac', '2', str(OUT / 'mix.wav')], check=True); raw.unlink()
print('mix ->', OUT / 'mix.wav', f'({mood} music, {len(plan.get("cues", []))} sound cues)')
