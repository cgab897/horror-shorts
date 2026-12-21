"""Turn scene images, narration and captions into a 1080x1920 MP4.

Frames are drawn in Python with sub-pixel crops, so the slow zoom and pan stay smooth
(ffmpeg's zoompan filter rounds to whole pixels and visibly jitters). The frames are
piped straight into ffmpeg, which burns in the captions and adds the audio.
"""
import math
import random
import shutil
import subprocess

import numpy as np
from PIL import Image

from . import config

W, H = config.WIDTH, config.HEIGHT
MOTIONS = ["push_in", "pan_up", "push_in", "pull_out", "push_in", "pan_down", "drift_left", "drift_right"]


def _ease(t):
    return 0.5 - 0.5 * math.cos(math.pi * min(max(t, 0.0), 1.0))


def _crop_box(motion, p, src_w, src_h):
    """Crop rectangle (x0, y0, x1, y1) in source pixels for progress p in [0, 1]."""
    aspect = W / H
    base_h = min(src_h, src_w / aspect)
    base_w = base_h * aspect
    if motion == "pull_out":
        zoom = 1.22 - 0.22 * p
    elif motion in ("pan_up", "pan_down", "drift_left", "drift_right"):
        zoom = 1.18 + 0.04 * p
    else:  # push_in
        zoom = 1.0 + 0.22 * p
    cw, ch = base_w / zoom, base_h / zoom
    free_x, free_y = src_w - cw, src_h - ch
    cx, cy = 0.5, 0.45 + 0.05 * p  # slight downward drift by default
    if motion == "pan_up":
        cy = 1.0 - p
    elif motion == "pan_down":
        cy = p
    elif motion == "drift_left":
        cx = 0.75 - 0.5 * p
    elif motion == "drift_right":
        cx = 0.25 + 0.5 * p
    x0 = free_x * cx
    y0 = free_y * cy
    return (x0, y0, x0 + cw, y0 + ch)


def _vignette():
    y, x = np.ogrid[0:H, 0:W]
    d = np.sqrt(((x - W / 2) / (W / 2)) ** 2 + ((y - H / 2) / (H / 2)) ** 2) / math.sqrt(2)
    mask = 1.0 - 0.65 * np.clip((d - 0.35) / 0.65, 0, 1) ** 1.6
    return mask[..., None].astype(np.float32)


def _grain_frames(n=8, strength=5.0, seed=0):
    rng = np.random.default_rng(seed)
    small = rng.normal(0, strength, size=(n, H // 2, W // 2, 1)).astype(np.float32)
    return [np.repeat(np.repeat(g, 2, axis=0), 2, axis=1) for g in small]


def _scene_windows(spans, total):
    """Visible window of each image. Neighbours overlap by CROSSFADE around the scene change."""
    half = config.CROSSFADE / 2
    cuts = [(spans[i][1] + spans[i + 1][0]) / 2 for i in range(len(spans) - 1)]
    windows = []
    for i in range(len(spans)):
        start = 0.0 if i == 0 else cuts[i - 1] - half
        end = total if i == len(spans) - 1 else cuts[i] + half
        windows.append((start, end))
    return windows


def _background_audio(duration, sample_rate, seed):
    tracks = sorted(p for p in config.MUSIC_DIR.glob("*") if p.suffix.lower() in {".mp3", ".wav", ".ogg", ".m4a", ".flac"})
    if tracks:
        track = random.Random(seed).choice(tracks)
        raw = subprocess.run(
            ["ffmpeg", "-v", "error", "-stream_loop", "-1", "-i", str(track), "-t", f"{duration:.3f}",
             "-ac", "1", "-ar", str(sample_rate), "-f", "f32le", "-"],
            check=True, capture_output=True).stdout
        audio = np.frombuffer(raw, dtype=np.float32).copy()
        audio *= config.MUSIC_VOLUME / (np.max(np.abs(audio)) or 1.0)
    else:
        audio = _drone(duration, sample_rate, seed) * config.DRONE_VOLUME
    n = int(duration * sample_rate)
    audio = np.pad(audio, (0, max(0, n - len(audio))))[:n]
    fade = int(1.5 * sample_rate)
    audio[:fade] *= np.linspace(0, 1, fade)
    audio[-fade:] *= np.linspace(1, 0, fade)
    return audio


def _drone(duration, sr, seed):
    """Low ambient drone: filtered brown noise plus two detuned low tones that slowly swell."""
    rng = np.random.default_rng(seed)
    n = int(duration * sr)
    t = np.arange(n) / sr
    brown = np.cumsum(rng.normal(0, 1, n))
    brown -= np.convolve(brown, np.ones(sr) / sr, mode="same")  # remove slow wander
    k = 400
    brown = np.convolve(brown, np.ones(k) / k, mode="same")  # crude low-pass
    brown /= np.max(np.abs(brown)) or 1.0
    root = rng.choice([49.0, 55.0, 58.27])
    tones = (np.sin(2 * np.pi * root * t) + 0.6 * np.sin(2 * np.pi * root * 1.498 * t + 1.3)
             + 0.35 * np.sin(2 * np.pi * root * 2.01 * t))
    swell = 0.55 + 0.45 * np.sin(2 * np.pi * t / 9.0 - math.pi / 2)
    mix = 0.55 * brown + 0.45 * tones / 1.95 * swell
    return (mix / (np.max(np.abs(mix)) or 1.0)).astype(np.float32)


def _mix_audio(narration_wav, out_wav, duration, seed):
    import soundfile as sf
    voice, sr = sf.read(narration_wav, dtype="float32")
    n = int(duration * sr)
    voice = np.pad(voice, (0, max(0, n - len(voice))))[:n]
    bg = _background_audio(duration, sr, seed)
    # Duck the background under the voice.
    env = np.convolve(np.abs(voice), np.ones(sr // 10) / (sr // 10), mode="same")
    duck = 1.0 - 0.45 * np.clip(env / (np.max(env) or 1.0) * 4, 0, 1)
    mix = voice + bg * duck
    mix /= max(1.0, float(np.max(np.abs(mix))) / 0.95)
    sf.write(out_wav, mix, sr)


def _ffmpeg_filter_path(path):
    return str(path).replace("\\", "/").replace(":", "\\:").replace("'", "\\'")


def render(image_paths, spans, narration_wav, ass_path, out_path, seed=0, motions=None):
    if not shutil.which("ffmpeg"):
        raise SystemExit("ffmpeg is not installed")
    total = spans[-1][1] + config.TAIL
    n_frames = int(round(total * config.FPS))
    windows = _scene_windows(spans, total)
    rng = random.Random(seed)
    if not motions:
        offset = rng.randrange(len(MOTIONS))
        motions = [MOTIONS[(offset + i) % len(MOTIONS)] for i in range(len(image_paths))]
        motions[0] = "push_in"  # open on a push-in

    sources = []
    for path in image_paths:
        img = Image.open(path).convert("RGB")
        scale = max(W * 1.3 / img.width, H * 1.3 / img.height)
        sources.append(img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS))

    vignette = _vignette()
    grain = _grain_frames(seed=seed)

    mixed_wav = out_path.with_suffix(".mix.wav")
    _mix_audio(narration_wav, mixed_wav, total, seed)

    fonts_dir = config.FONT_FILE.parent
    vf = f"subtitles='{_ffmpeg_filter_path(ass_path)}':fontsdir='{_ffmpeg_filter_path(fonts_dir)}'"
    cmd = [
        "ffmpeg", "-y", "-v", "error", "-stats",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(config.FPS), "-i", "-",
        "-i", str(mixed_wav),
        "-vf", vf,
        "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-maxrate", "10M", "-bufsize", "20M", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k",
        "-movflags", "+faststart", "-shortest",
        str(out_path),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    flicker = 1.0
    frng = np.random.default_rng(seed)
    try:
        for f in range(n_frames):
            t = f / config.FPS
            frame = None
            for i, (start, end) in enumerate(windows):
                if not (start <= t < end or (i == len(windows) - 1 and t >= start)):
                    continue
                p = _ease((t - start) / max(end - start, 1e-6))
                src = sources[i]
                box = _crop_box(motions[i], p, src.width, src.height)
                layer = np.asarray(src.transform((W, H), Image.EXTENT, box, Image.BICUBIC), dtype=np.float32)
                # Crossfade weight: fade in over the first CROSSFADE seconds (except the first scene).
                weight = 1.0
                if i > 0 and t < start + config.CROSSFADE:
                    weight = (t - start) / config.CROSSFADE
                frame = layer if frame is None else frame * (1 - weight) + layer * weight
            flicker += frng.normal(0, 0.006) - (flicker - 1.0) * 0.15
            frame = frame * vignette * flicker + grain[f % len(grain)]
            # Fade in from black at the start and out at the end.
            fade = min(1.0, t / 0.25, (total - t) / 0.6)
            frame *= max(fade, 0.0)
            proc.stdin.write(np.clip(frame, 0, 255).astype(np.uint8).tobytes())
    finally:
        proc.stdin.close()
        code = proc.wait()
        mixed_wav.unlink(missing_ok=True)
    if code != 0:
        raise SystemExit(f"ffmpeg failed with exit code {code}")
    return out_path
