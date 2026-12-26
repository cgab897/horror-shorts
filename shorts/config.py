"""Settings. Every value can be overridden with an environment variable of the same name."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _env(name, default):
    value = os.environ.get(name)
    if value is None or value == "":
        return default
    return type(default)(value)


# Video
WIDTH = 1080
HEIGHT = 1920
FPS = _env("FPS", 30)
CROSSFADE = _env("CROSSFADE", 0.6)  # seconds of overlap between scene images
SCENE_GAP = _env("SCENE_GAP", 0.35)  # silence between scenes, in seconds
TAIL = _env("TAIL", 1.2)  # seconds of picture after the last word

# Narrator (Kokoro). Male voices: am_onyx, am_michael, am_fenrir, bm_george, bm_lewis.
VOICE = _env("VOICE", "am_onyx")
VOICE_SPEED = _env("VOICE_SPEED", 0.95)

# Images. sdxl-turbo looks better but needs about 12 GB of RAM.
# sd-turbo runs on smaller machines, such as GitHub's 7 GB private-repo runners.
IMAGE_MODEL = _env("IMAGE_MODEL", "auto")  # auto | stabilityai/sdxl-turbo | stabilityai/sd-turbo
IMAGE_STEPS = _env("IMAGE_STEPS", 2)

# Captions
FONT_FILE = ROOT / "assets" / "fonts" / "Anton-Regular.ttf"
FONT_NAME = "Anton"
FONT_SIZE = _env("FONT_SIZE", 140)
WORDS_PER_LINE = _env("WORDS_PER_LINE", 3)
CAPTION_Y = _env("CAPTION_Y", 1180)  # vertical center of the caption, in pixels from the top
TEXT_COLOR = _env("TEXT_COLOR", "FFFFFF")
HIGHLIGHT_COLOR = _env("HIGHLIGHT_COLOR", "FF2E2E")

# Background audio
MUSIC_DIR = ROOT / "assets" / "music"
MUSIC_VOLUME = _env("MUSIC_VOLUME", 0.18)
DRONE_VOLUME = _env("DRONE_VOLUME", 0.35)  # used when assets/music is empty

# Which kind of video to make: "town" (animated "In this town" stories) or "horror".
FORMAT = _env("FORMAT", "town")

# Paths
STORY_BANK = ROOT / "stories" / ("town.json" if FORMAT == "town" else "bank.json")
POSTED_LOG = ROOT / "state" / ("posted_town.json" if FORMAT == "town" else "posted.json")
OUTPUT_DIR = ROOT / "output"

# "In this town" settings
BLENDER = _env("BLENDER", "blender")
TOWN_VOICE = _env("TOWN_VOICE", "am_puck")
TOWN_VOICE_SPEED = _env("TOWN_VOICE_SPEED", 1.1)
TOWN_GAP = _env("TOWN_GAP", 0.12)  # pause between shots, seconds
TOWN_TAIL = _env("TOWN_TAIL", 0.8)
TOWN_MUSIC_DIR = ROOT / "assets" / "music_town"
TOWN_CAPTIONS = {
    "font_name": "Lilita One",
    "font_size": _env("TOWN_FONT_SIZE", 132),
    "y": _env("TOWN_CAPTION_Y", 1430),
    "text_color": "FFFFFF",
    "highlight": _env("TOWN_HIGHLIGHT", "FFE135"),
    "words_per_line": 2,
    "upper": True,
    "outline": 8,
    "pop": 118,
}

# YouTube
YT_PRIVACY = _env("YT_PRIVACY", "private")  # private | unlisted | public
YT_CATEGORY = _env("YT_CATEGORY", "24")  # 24 = Entertainment
