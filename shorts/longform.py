"""Long-form (16:9) episodes. "stick" episodes are drawn stills made on one machine; older 3D ones render in chunks.

    python -m shorts long prep   [--story id]   # voice the next episode, print the chunk list
    python -m shorts long chunk  --story id --index i --from s --to s
    python -m shorts long finish --story id [--upload]

stories/long.json holds the episodes, state/posted_long.json records uploads.
"""
import json
import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path

from . import config

BANK = config.ROOT / "stories" / "long.json"
POSTED = config.ROOT / "state" / "posted_long.json"
CHUNK_SECONDS = 80


def _bank():
    return json.loads(BANK.read_text())


def _posted():
    return json.loads(POSTED.read_text()) if POSTED.exists() else []


def _get(story_id):
    if story_id:
        return next(s for s in _bank() if s["id"] == story_id)
    done = {p["id"] for p in _posted()}
    return next((s for s in _bank() if s["id"] not in done), None)


def _work(story):
    return config.OUTPUT_DIR / story["id"]


def _node(*args):
    subprocess.run(["node", *args], cwd=config.KIT_DIR, check=True)


def _gh_output(key, value):
    path = os.environ.get("GITHUB_OUTPUT")
    if path:
        with open(path, "a") as f:
            f.write(f"{key}={value}\n")


def prep(story_id=None):
    # Scheduled runs fire on odd days of the month, so the 31st and the 1st come back to back,
    # and a manual upload can land the day before one. Keep episodes at least 36 hours apart.
    if not story_id and os.environ.get("GITHUB_EVENT_NAME") == "schedule" and _posted():
        last = datetime.fromisoformat(_posted()[-1]["posted_at"])
        if (datetime.now(timezone.utc) - last).total_seconds() < 36 * 3600:
            print("[long] an episode went up less than 36 hours ago; skipping this run", flush=True)
            _gh_output("story", "")
            _gh_output("chunks", "[]")
            return
    story = _get(story_id)
    if story is None:
        raise SystemExit("No unposted long-form episodes left in stories/long.json.")
    work = _work(story)
    work.mkdir(parents=True, exist_ok=True)
    (work / "story.json").write_text(json.dumps(story, indent=1))
    print(f"[long] {story['id']}: {story['title']}", flush=True)
    _node("tools/check.mjs", str(work))
    _node("tools/voice.mjs", str(work))
    _node("tools/render.mjs", str(work), "plan")
    dur = json.loads((work / "out" / "plan.json").read_text())["duration"]
    if story.get("style") == "stick":
        # stills, not animation: one machine paints the backgrounds and makes the whole picture
        chunks = [{"index": 0, "from": 0, "to": round(dur + 1, 3), "stick": True}]
        print(f"[long] {dur:.0f}s, stick style -> 1 render job", flush=True)
        _gh_output("story", story["id"])
        _gh_output("chunks", json.dumps(chunks))
        return
    n = max(1, round(dur / CHUNK_SECONDS))
    step = dur / n
    chunks = [{"index": i, "from": round(i * step, 3), "to": round(dur + 1 if i == n - 1 else (i + 1) * step, 3)} for i in range(n)]
    print(f"[long] {dur:.0f}s -> {n} chunks", flush=True)
    _gh_output("story", story["id"])
    _gh_output("chunks", json.dumps(chunks))
    left = sum(1 for s in _bank() if s["id"] not in {p["id"] for p in _posted()}) - 1
    if left <= 2:
        print(f"::warning::Only {left} long-form episodes left after this one in stories/long.json")


def chunk(story_id, index, t0, t1):
    story = _get(story_id)
    work = _work(story)
    if story.get("style") == "stick":
        subprocess.run(["python", "tools/bg.py", str(work)], cwd=config.KIT_DIR, check=True)
        _node("tools/stick.mjs", str(work), f"--name={int(index):03d}")
        return
    _node("tools/render.mjs", str(work), "video", "--res=1080", f"--from={t0}", f"--to={t1}", f"--name={int(index):03d}", "--workers=4")


def _chapters(story, work):
    plan = json.loads((work / "out" / "plan.json").read_text())
    start = {}
    for shot in plan["shots"]:
        start.setdefault(shot["line"], shot["start"])
    rows = []
    for i, line in enumerate(story["lines"]):
        if line.get("chapter"):
            t = 0 if not rows else int(start.get(i, start.get(i + 1, 0)))
            rows.append(f"{t // 60}:{t % 60:02d} {line['chapter']}")
    return rows


def _description(story, work):
    parts = [story["description"]]
    chapters = _chapters(story, work)
    if len(chapters) >= 3:
        parts.append("Chapters\n" + "\n".join(chapters))
    if story.get("sources"):
        parts.append("Sources\n" + "\n".join(f"- {s}" for s in story["sources"]))
    if story.get("disclaimer"):
        parts.append(story["disclaimer"])
    parts.append("Animated with an AI narrator voice. Script and animation are original.")
    parts.append(" ".join(f"#{t}" for t in story.get("hashtags", ["whatif", "animation"])))
    return "\n\n".join(parts)


def finish(story_id, upload=False):
    story = _get(story_id)
    work = _work(story)
    out = work / "out"
    pics = sorted(out.glob("picture_*.mp4"))
    (out / "concat.txt").write_text("".join(f"file '{p.name}'\n" for p in pics))
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(out / "concat.txt"),
                    "-c", "copy", str(out / "picture.mp4")], check=True)
    subprocess.run(["uv", "run", "-q", "--with", "numpy", "--with", "scipy", "python", "tools/mix.py", str(work)],
                   cwd=config.KIT_DIR, check=True)
    final = work / f"{story['id']}.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(out / "picture.mp4"), "-i", str(out / "mix.wav"),
                    "-c:v", "copy", "-af", "apad", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart",
                    str(final)], check=True)
    if not (out / "plan.json").exists():
        _node("tools/render.mjs", str(work), "plan")
    desc = _description(story, work)
    (work / "description.txt").write_text(desc)
    print(f"[long] {final}\n---\n{desc}\n---", flush=True)
    if upload:
        from .upload import set_thumbnail, upload as yt_upload
        vid = yt_upload(final, story["title"], desc, story.get("tags", []), privacy=config.YT_PRIVACY,
                        category=story.get("category", "27"))
        thumb = config.ROOT / "stories" / "thumbs" / f"{story['id']}.jpg"
        if thumb.exists():
            set_thumbnail(vid, thumb)
        log = _posted()
        log.append({"id": story["id"], "title": story["title"], "video_id": vid,
                    "posted_at": datetime.now(timezone.utc).isoformat(timespec="seconds")})
        POSTED.parent.mkdir(parents=True, exist_ok=True)
        POSTED.write_text(json.dumps(log, indent=2) + "\n")
    return final


def main(args):
    if args.step == "prep":
        prep(args.story)
    elif args.step == "chunk":
        chunk(args.story, args.index, args.start, args.end)
    elif args.step == "finish":
        finish(args.story, args.upload)
