"""Story bank: pick the next story that hasn't been posted, and record posts."""
import json
from datetime import datetime, timezone

from . import config


def load_bank():
    return json.loads(config.STORY_BANK.read_text())


def load_posted():
    if config.POSTED_LOG.exists():
        return json.loads(config.POSTED_LOG.read_text())
    return []


def get_story(story_id):
    for story in load_bank():
        if story["id"] == story_id:
            return story
    raise SystemExit(f"No story with id {story_id!r} in {config.STORY_BANK}")


def next_story():
    posted = {entry["id"] for entry in load_posted()}
    for story in load_bank():
        if story["id"] not in posted:
            return story
    return None


def remaining():
    posted = {entry["id"] for entry in load_posted()}
    return sum(1 for s in load_bank() if s["id"] not in posted)


def mark_posted(story, video_id=None):
    log = load_posted()
    log.append({
        "id": story["id"],
        "title": story["title"],
        "video_id": video_id,
        "posted_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    })
    config.POSTED_LOG.parent.mkdir(parents=True, exist_ok=True)
    config.POSTED_LOG.write_text(json.dumps(log, indent=2) + "\n")


def narration(story):
    if "lines" in story:
        return " ".join(line["say"] for line in story["lines"])
    return " ".join(scene["text"] for scene in story["scenes"])
