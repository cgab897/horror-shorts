"""Music and sound effects, synthesized in code so nothing can be copyright-claimed.

Music moods: "quirky" (bouncy, for funny stories), "tense" (creepy), "wholesome" (warm), "mystery".
Sound effects are placed automatically from the story's actions (footsteps on walks, boing on
jumps, pop on appear, boom on shocked faces, whoosh on cuts) plus any listed in a shot's "sfx".
"""
import math

import numpy as np

SR = 24000


def _t(seconds):
    return np.arange(int(seconds * SR)) / SR


def _env(n, attack=0.005, decay=0.2):
    t = np.arange(n) / SR
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    return a * np.exp(-t / max(decay, 1e-4))


def _lowpass(x, cutoff):
    """One-pole low-pass. cutoff may be a number or an array (sweeps)."""
    cutoff = np.broadcast_to(np.asarray(cutoff, dtype=np.float64), x.shape)
    a = 1 - np.exp(-2 * np.pi * cutoff / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc += a[i] * (x[i] - acc)
        y[i] = acc
    return y


def _note(freq, dur, timbre="pluck", vol=1.0):
    t = _t(dur)
    n = len(t)
    if timbre == "pluck":  # bass pluck
        w = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(4 * np.pi * freq * t) + 0.15 * np.sign(np.sin(2 * np.pi * freq * t))
        e = _env(n, 0.003, 0.11)
    elif timbre == "marimba":
        w = np.sin(2 * np.pi * freq * t) + 0.25 * np.sin(2 * np.pi * freq * 4 * t) * np.exp(-t * 30)
        e = _env(n, 0.002, 0.16)
    elif timbre == "bell":  # music box
        w = np.sin(2 * np.pi * freq * t) + 0.4 * np.sin(2 * np.pi * freq * 2.76 * t) * np.exp(-t * 8)
        e = _env(n, 0.002, 0.5)
    elif timbre == "pad":
        w = sum(np.sin(2 * np.pi * freq * d * t + p) for d, p in ((1, 0), (1.004, 1.1), (0.996, 2.3), (2.0, 0.4)))
        w /= 3
        e = np.clip(t / 0.4, 0, 1) * np.clip((dur - t) / 0.4, 0, 1)
    elif timbre == "lowpulse":
        w = np.sin(2 * np.pi * freq * t) + 0.5 * np.sin(2 * np.pi * freq * 2 * t)
        e = _env(n, 0.01, 0.25)
    else:
        w = np.sin(2 * np.pi * freq * t)
        e = _env(n, 0.005, 0.2)
    return (w * e * vol).astype(np.float32)


def _add(buf, sig, at):
    i = int(at * SR)
    if i >= len(buf) or i + len(sig) <= 0:
        return
    if i < 0:
        sig, i = sig[-i:], 0
    j = min(len(buf), i + len(sig))
    buf[i:j] += sig[: j - i]


def _midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)


MOODS = {
    #            bpm, chord roots (midi), minor?, melody scale (semitones from root), lead timbre
    "quirky": (126, [48, 45, 41, 43], False, [0, 2, 4, 7, 9, 12], "marimba"),
    "wholesome": (92, [48, 43, 45, 41], False, [0, 4, 7, 12, 14, 16], "bell"),
    "tense": (100, [45, 41, 38, 40], True, [0, 3, 7, 8, 12], "bell"),
    "mystery": (96, [45, 43, 41, 40], True, [0, 3, 5, 7, 10, 12], "marimba"),
}


def music(mood, duration, seed=0):
    bpm, roots, minor, scale, lead = MOODS.get(mood, MOODS["quirky"])
    rng = np.random.default_rng(seed)
    beat = 60 / bpm
    bar = beat * 4
    buf = np.zeros(int((duration + 2) * SR), dtype=np.float32)
    noise = rng.normal(0, 1, int(0.05 * SR)).astype(np.float32)
    hat = (noise * _env(len(noise), 0.001, 0.012)).astype(np.float32)
    hat = hat - _lowpass(hat.astype(np.float64), 3000).astype(np.float32)
    kick_t = _t(0.18)
    kick = (np.sin(2 * np.pi * (55 + 90 * np.exp(-kick_t * 40)) * kick_t) * _env(len(kick_t), 0.001, 0.07)).astype(np.float32)
    # One two-bar melody motif, repeated with small changes, so it sounds like a tune.
    motif = [(rng.choice([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]), rng.integers(len(scale))) for _ in range(6)]
    motif.sort()
    n_bars = int(duration / bar) + 2
    for b in range(n_bars):
        t0 = b * bar
        root = roots[b % len(roots)]
        third = 3 if minor else 4
        if mood in ("quirky", "mystery"):
            for k in range(8):  # staccato bass, root and octave
                m = root - 12 + (12 if k % 4 == 2 else 0) + (7 if k == 6 else 0)
                _add(buf, _note(_midi(m), beat * 0.45, "pluck", 0.5), t0 + k * beat / 2)
            for k in range(4):
                _add(buf, hat * 0.25, t0 + k * beat + beat / 2)
            if mood == "quirky":
                _add(buf, kick * 0.5, t0)
                _add(buf, kick * 0.5, t0 + 2 * beat)
        elif mood == "tense":
            for k in range(8):
                _add(buf, _note(_midi(root - 12), beat * 0.5, "lowpulse", 0.45), t0 + k * beat / 2)
            _add(buf, _note(_midi(root), bar, "pad", 0.18), t0)
            _add(buf, _note(_midi(root + third), bar, "pad", 0.14), t0)
            for k in range(4):
                _add(buf, hat * 0.18, t0 + k * beat)
        else:  # wholesome: arpeggio
            chord = [root, root + third, root + 7, root + 12]
            for k in range(8):
                _add(buf, _note(_midi(chord[k % 4] + 12), beat, "bell", 0.28), t0 + k * beat / 2)
            _add(buf, _note(_midi(root), bar, "pad", 0.16), t0)
        if b % 2 == 0 or mood == "quirky":
            vary = 2 if b % 4 == 3 else 0
            for pos, deg in motif:
                if pos >= 4 and b % 2 == 1:
                    continue
                m = root + 12 + scale[min(len(scale) - 1, deg + (vary if pos > 2 else 0))]
                _add(buf, _note(_midi(m), beat * 0.9, lead, 0.32), t0 + pos * beat)
    buf = buf[: int(duration * SR)]
    return buf / (np.max(np.abs(buf)) or 1.0)


# ---------------------------------------------------------------- sound effects

def sfx(name, dur=None, rng=None):
    rng = rng or np.random.default_rng()
    if name == "whoosh":
        d = dur or 0.35
        n = int(d * SR)
        x = rng.normal(0, 1, n)
        sweep = np.linspace(300, 3500, n) * np.sin(np.linspace(0, np.pi, n)) + 200
        y = _lowpass(x, sweep) * np.sin(np.linspace(0, np.pi, n)) ** 1.5
        return (y / (np.max(np.abs(y)) or 1) * 0.5).astype(np.float32)
    if name == "pop":
        t = _t(0.09)
        f = 500 + 900 * (t / t[-1])
        y = np.sin(2 * np.pi * np.cumsum(f) / SR) * _env(len(t), 0.001, 0.03)
        return (y * 0.6).astype(np.float32)
    if name == "boing":
        t = _t(0.55)
        f = 160 + 140 * np.exp(-t * 6) + 25 * np.sin(2 * np.pi * 14 * t)
        y = np.sin(2 * np.pi * np.cumsum(f) / SR) * _env(len(t), 0.002, 0.22)
        return (y * 0.6).astype(np.float32)
    if name == "boom":  # the deep dramatic hit
        t = _t(1.1)
        f = 38 + 70 * np.exp(-t * 7)
        y = np.tanh(2.5 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * _env(len(t), 0.002, 0.45)
        click = rng.normal(0, 1, len(t)) * _env(len(t), 0.0005, 0.008)
        return ((y + 0.4 * click) * 0.75).astype(np.float32)
    if name == "sting":  # creepy reveal: boom plus a dissonant high cluster
        t = _t(1.6)
        hi = sum(np.sin(2 * np.pi * f * t) for f in (880, 932, 1245)) / 3 * np.clip(t / 0.05, 0, 1) * np.exp(-t * 1.6)
        b = sfx("boom", rng=rng)
        y = np.zeros(len(t), dtype=np.float32)
        y[: len(b)] += b
        return (y + 0.25 * hi).astype(np.float32)
    if name == "step":
        n = int(0.06 * SR)
        x = rng.normal(0, 1, n)
        y = _lowpass(x, 900 + rng.random() * 300) * _env(n, 0.001, 0.015)
        return (y / (np.max(np.abs(y)) or 1) * 0.22).astype(np.float32)
    if name == "thud":
        t = _t(0.25)
        y = np.sin(2 * np.pi * (70 + 40 * np.exp(-t * 30)) * t) * _env(len(t), 0.001, 0.07)
        y += _lowpass(rng.normal(0, 1, len(t)), 600) * _env(len(t), 0.001, 0.02) * 2
        return (y / (np.max(np.abs(y)) or 1) * 0.6).astype(np.float32)
    if name == "fall":  # cartoon whistle down
        d = dur or 0.7
        t = _t(d)
        f = 1900 * (1 - 0.65 * t / d)
        y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.clip(t / 0.03, 0, 1) * 0.25
        return y.astype(np.float32)
    if name == "ding":
        t = _t(1.0)
        y = (np.sin(2 * np.pi * 1320 * t) + 0.5 * np.sin(2 * np.pi * 2640 * t)) * _env(len(t), 0.001, 0.35)
        return (y * 0.35).astype(np.float32)
    if name == "rise":  # magic upward sweep
        d = dur or 0.8
        t = _t(d)
        f = 300 + 1500 * (t / d) ** 2
        y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / d) * 0.25
        return y.astype(np.float32)
    if name == "rumble":
        d = dur or 0.8
        n = int(d * SR)
        y = _lowpass(rng.normal(0, 1, n), 120) * np.sin(np.linspace(0, np.pi, n))
        return (y / (np.max(np.abs(y)) or 1) * 0.5).astype(np.float32)
    if name == "knock":
        out = np.zeros(int(0.7 * SR), dtype=np.float32)
        for k in range(3):
            n = int(0.08 * SR)
            hit = _lowpass(rng.normal(0, 1, n), 500) * _env(n, 0.0005, 0.02)
            hit = hit / (np.max(np.abs(hit)) or 1) * 0.7
            _add(out, hit.astype(np.float32), k * 0.2)
        return out
    if name == "laugh":  # cartoon "wah wah" trombone for a funny fail
        out = np.zeros(int(1.6 * SR), dtype=np.float32)
        for k, m in enumerate([62, 61, 60, 59]):
            d = 0.6 if k == 3 else 0.32
            t = _t(d)
            f = _midi(m) * (1 + (0.02 * np.sin(2 * np.pi * 6 * t) if k == 3 else 0))
            w = (np.sin(2 * np.pi * np.cumsum(np.broadcast_to(f, t.shape)) / SR)
                 + 0.5 * np.sin(4 * np.pi * np.cumsum(np.broadcast_to(f, t.shape)) / SR))
            e = np.clip(t / 0.03, 0, 1) * np.clip((d - t) / 0.06, 0, 1)
            _add(out, (w * e * 0.22).astype(np.float32), k * 0.34)
        return out
    raise ValueError(f"unknown sound {name}")


ACTION_SOUNDS = {"jump": "boing", "appear": "pop", "disappear": "pop", "fall": "thud", "rise": "rise",
                 "shake": "rumble"}
FACE_SOUNDS = {"shocked": "boom", "scared": "boom", "creepy": "sting"}


def events_for(plan, shot_starts, fps=30):
    """List of (time_seconds, sound_name, duration_or_None, volume)."""
    ev = []
    for i, (shot, start) in enumerate(zip(plan["shots"], shot_starts)):
        dur = shot["duration"]
        if i > 0:
            ev.append((start - 0.12, "whoosh", 0.3, 0.45))
        for a in shot.get("actions", []):
            t0 = start + a.get("at", a.get("from", 0)) * dur
            t1 = start + a.get("until", min(1.0, a.get("at", a.get("from", 0)) + 0.25)) * dur
            do = a["do"]
            if do in ("walk", "run", "back_away", "approach") and a.get("who") != "crowd":
                step = (6 if do == "run" else 8) / fps
                t = t0
                while t < t1 - 0.05:
                    ev.append((t, "step", None, 1.0))
                    t += step
            elif do in ("walk", "run", "back_away", "approach"):
                t = t0
                while t < t1 - 0.05:  # a crowd shuffling: denser, quieter steps
                    ev.append((t, "step", None, 0.6))
                    t += 0.12
            elif do in ACTION_SOUNDS:
                ev.append((t0, ACTION_SOUNDS[do], t1 - t0, 0.9))
            elif do == "face" and a.get("expr") in FACE_SOUNDS and not a.get("quiet"):
                ev.append((t0, FACE_SOUNDS[a["expr"]], None, 0.9))
            elif do == "move_prop" and not a.get("quiet"):
                ev.append((t0, "fall", max(0.2, t1 - t0), 0.8))
                ev.append((t1, "thud", None, 0.8))
        for s in shot.get("sfx", []):
            ev.append((start + s.get("at", 0) * dur, s["sound"], s.get("dur"), s.get("vol", 1.0)))
    return ev


def mix(voice, total, mood, plan, shot_starts, seed, music_track=None):
    """voice: float32 mono at SR. Returns the final mix."""
    n = int(total * SR)
    v = np.pad(voice, (0, max(0, n - len(voice))))[:n]
    m = music_track if music_track is not None else music(mood, total, seed)
    m = np.pad(m, (0, max(0, n - len(m))))[:n]
    # Duck the music under the voice.
    k = SR // 8
    env = np.convolve(np.abs(v), np.ones(k) / k, mode="same")
    duck = 1.0 - 0.55 * np.clip(env / (np.max(env) or 1) * 5, 0, 1)
    fade = int(0.8 * SR)
    m[-fade:] *= np.linspace(1, 0, fade)
    out = v + 0.2 * m * duck
    fx = np.zeros(n, dtype=np.float32)
    rng = np.random.default_rng(seed)
    for t, name, d, vol in events_for(plan, shot_starts):
        _add(fx, sfx(name, d, rng) * vol, t)
    out = out + fx
    return (out / max(1.0, float(np.max(np.abs(out))) / 0.95)).astype(np.float32)
