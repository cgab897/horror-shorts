"""Make one "In this town" video: narration -> shot timing -> Blender render -> captions and audio."""
import json
import random
import shutil
import subprocess
import time
import zlib
from pathlib import Path

import numpy as np
import soundfile as sf

from .. import captions, config, voice
from . import sound

SCENE_SCRIPT = Path(__file__).with_name("blender_scene.py")


def _blender_bin():
    found = shutil.which(config.BLENDER)
    if found:
        return found
    if Path(config.BLENDER).exists():
        return config.BLENDER
    raise SystemExit(f"Blender not found ({config.BLENDER}). Set the BLENDER environment variable to its path.")


def shot_durations(spans, tail):
    """Each shot runs from its narration start to the next shot's start, so cuts land on new lines."""
    starts = [0.0] + [s for s, _ in spans[1:]]
    ends = starts[1:] + [spans[-1][1] + tail]
    return [e - s for s, e in zip(starts, ends)]


def _mix(narration_wav, out_wav, duration, seed, mood, plan, starts):
    v, sr = sf.read(narration_wav, dtype="float32")
    assert sr == sound.SR
    # Your own tracks in assets/music_town/ replace the generated music.
    tracks = sorted(p for p in config.TOWN_MUSIC_DIR.glob("*") if p.suffix.lower() in {".mp3", ".wav", ".ogg", ".m4a", ".flac"}) \
        if config.TOWN_MUSIC_DIR.exists() else []
    track = None
    if tracks:
        pick = random.Random(seed).choice(tracks)
        raw = subprocess.run(["ffmpeg", "-v", "error", "-stream_loop", "-1", "-i", str(pick), "-t", f"{duration:.3f}",
                              "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"], check=True, capture_output=True).stdout
        track = np.frombuffer(raw, dtype=np.float32).copy()
        track /= np.max(np.abs(track)) or 1.0
    sf.write(out_wav, sound.mix(v, duration, mood, plan, starts, seed, track), sr)


def _filter_path(p):
    return str(p).replace("\\", "/").replace(":", "\\:").replace("'", "\\'")


def make_town(story, work):
    seed = story.get("seed", zlib.crc32(story["id"].encode()) % 10000)
    work.mkdir(parents=True, exist_ok=True)
    started = time.time()
    print(f"[story] {story['id']}: {story['title']}", flush=True)

    wav = work / "narration.wav"
    words, spans, _ = voice.narrate(story["shots"], wav, voice=config.TOWN_VOICE,
                                    speed=config.TOWN_VOICE_SPEED, gap=config.TOWN_GAP)
    durs = shot_durations(spans, config.TOWN_TAIL)
    total = sum(durs)
    print(f"[voice] {total:.1f}s, {len(words)} words, {len(durs)} shots", flush=True)

    plan = {"seed": seed, "cast": story.get("cast", {}),
            "shots": [{**shot, "duration": d} for shot, d in zip(story["shots"], durs)]}
    plan_path = work / "plan.json"
    plan_path.write_text(json.dumps(plan, indent=1))

    shots_dir = work / "shots"
    shots_dir.mkdir(exist_ok=True)
    t = time.time()
    subprocess.run([_blender_bin(), "-b", "--factory-startup", "-noaudio", "-P", str(SCENE_SCRIPT), "--",
                    str(plan_path), str(shots_dir)], check=True)
    print(f"[blender] rendered {len(durs)} shots in {time.time() - t:.0f}s", flush=True)

    listing = work / "shots.txt"
    listing.write_text("".join(f"file '{shots_dir / f'shot_{i:02d}.mp4'}'\n" for i in range(len(durs))))
    ass = captions.build(words, work / "captions.ass", total, style=config.TOWN_CAPTIONS)
    mixed = work / "mix.wav"
    starts = [sum(durs[:i]) for i in range(len(durs))]
    _mix(wav, mixed, total, seed, story.get("mood", "quirky"), plan, starts)

    out = work / f"{story['id']}.mp4"
    fonts = config.FONT_FILE.parent
    vf = (f"eq=saturation=1.35:contrast=1.06:brightness=0.01,"
          f"subtitles='{_filter_path(ass)}':fontsdir='{_filter_path(fonts)}'")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(listing), "-i", str(mixed),
                    "-vf", vf, "-map", "0:v", "-map", "1:a", "-r", "30",
                    "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-maxrate", "10M", "-bufsize", "20M",
                    "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-t", f"{total:.3f}",
                    "-movflags", "+faststart", str(out)], check=True)
    (work / "words.json").write_text(json.dumps(words, indent=1))
    print(f"[render] {out} ({time.time() - started:.0f}s total)", flush=True)
    return out
