"""Word-by-word captions as an ASS subtitle file, burned in by ffmpeg/libass."""
from . import config

BREAK_AFTER = (".", ",", "!", "?", ";", ":", "\u2014", "\u2026")


def _ass_color(hex_rgb):
    r, g, b = hex_rgb[0:2], hex_rgb[2:4], hex_rgb[4:6]
    return f"&H00{b}{g}{r}&".upper()


def _ts(seconds):
    seconds = max(0.0, seconds)
    h = int(seconds // 3600)
    m = int(seconds % 3600 // 60)
    s = seconds % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def _clean(word):
    text = word.upper().replace("{", "(").replace("}", ")")
    return text.rstrip(".,;:\u2026").replace("\u2014", "") or text


def group_words(words):
    groups, current = [], []
    for w in words:
        current.append(w)
        if len(current) >= config.WORDS_PER_LINE or w["text"].endswith(BREAK_AFTER):
            groups.append(current)
            current = []
    if current:
        groups.append(current)
    return groups


def build(words, path, video_end):
    white = _ass_color(config.TEXT_COLOR)
    hot = _ass_color(config.HIGHLIGHT_COLOR)
    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {config.WIDTH}
PlayResY: {config.HEIGHT}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Word,{config.FONT_NAME},{config.FONT_SIZE},{white},{white},&H00000000,&H96000000,0,0,0,0,100,100,2,0,1,7,4,5,60,60,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = []
    groups = group_words(words)
    for gi, group in enumerate(groups):
        next_start = groups[gi + 1][0]["start"] if gi + 1 < len(groups) else video_end
        group_end = min(group[-1]["end"] + 0.35, next_start)
        for wi, word in enumerate(group):
            start = word["start"]
            end = group[wi + 1]["start"] if wi + 1 < len(group) else group_end
            if end <= start:
                continue
            parts = []
            for j, other in enumerate(group):
                text = _clean(other["text"])
                if j == wi:
                    parts.append(f"{{\\c{hot}\\fscx112\\fscy112}}{text}{{\\c{white}\\fscx100\\fscy100}}")
                else:
                    parts.append(text)
            pos = f"{{\\pos({config.WIDTH // 2},{config.CAPTION_Y})}}"
            lines.append(f"Dialogue: 0,{_ts(start)},{_ts(end)},Word,,0,0,0,,{pos}{' '.join(parts)}")
    path.write_text(header + "\n".join(lines) + "\n", encoding="utf-8")
    return path
