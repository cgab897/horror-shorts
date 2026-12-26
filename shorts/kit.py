"""Renders a story with kit/ (the roblox-story engine: three.js in headless Chromium, free Edge voice)."""
import json
import shutil
import subprocess
import time

from . import config


def make_kit(story, work):
    work.mkdir(parents=True, exist_ok=True)
    (work / "story.json").write_text(json.dumps(story, indent=1))
    started = time.time()
    print(f"[story] {story['id']}: {story['title']}", flush=True)
    subprocess.run(["node", "tools/make.mjs", str(work)], cwd=config.KIT_DIR, check=True)
    out = work / f"{story['id']}.mp4"
    shutil.copyfile(work / "out" / f"{work.name}.mp4", out)
    print(f"[render] {out} ({time.time() - started:.0f}s total)", flush=True)
    return out
