"""Narration with Kokoro TTS, which runs locally and returns timing for every word."""
import numpy as np
import soundfile as sf

from . import config

SAMPLE_RATE = 24000
_pipeline = None


def _get_pipeline(voice):
    global _pipeline
    if _pipeline is None:
        from kokoro import KPipeline
        lang = "b" if voice.startswith("b") else "a"
        _pipeline = KPipeline(lang_code=lang, repo_id="hexgrad/Kokoro-82M")
    return _pipeline


def _speak(text, voice, speed):
    """Return (audio, words) for one block of text. Word times start at 0."""
    pipeline = _get_pipeline(voice)
    chunks, words, offset = [], [], 0.0
    for result in pipeline(text, voice=voice, speed=speed):
        audio = result.audio.numpy() if hasattr(result.audio, "numpy") else np.asarray(result.audio)
        for tok in result.tokens or []:
            word = tok.text
            if not word.strip():
                continue
            is_punct = not any(ch.isalnum() for ch in word)
            if is_punct or tok.start_ts is None:
                # Punctuation and untimed tokens stick to the word before them.
                if words:
                    words[-1]["text"] += word if is_punct else " " + word
                continue
            words.append({
                "text": word,
                "start": offset + float(tok.start_ts),
                "end": offset + float(tok.end_ts if tok.end_ts is not None else tok.start_ts + 0.25),
            })
        chunks.append(audio)
        offset += len(audio) / SAMPLE_RATE
    return np.concatenate(chunks), words


def narrate(scenes, wav_path, voice=None, speed=None, gap=None):
    """Speak each scene in turn. Returns words with absolute times and each scene's time span."""
    voice = voice or config.VOICE
    speed = speed or config.VOICE_SPEED
    gap_s = config.SCENE_GAP if gap is None else gap
    gap = np.zeros(int(gap_s * SAMPLE_RATE), dtype=np.float32)
    lead = np.zeros(int(0.15 * SAMPLE_RATE), dtype=np.float32)
    pieces, all_words, spans = [lead], [], []
    t = len(lead) / SAMPLE_RATE
    for i, scene in enumerate(scenes):
        audio, words = _speak(scene["text"], voice, speed)
        start = t
        for w in words:
            all_words.append({**w, "start": w["start"] + t, "end": w["end"] + t})
        pieces.append(audio.astype(np.float32))
        t += len(audio) / SAMPLE_RATE
        if i < len(scenes) - 1:
            pieces.append(gap)
            t += gap_s
        spans.append((start, t))
    audio = np.concatenate(pieces)
    peak = float(np.max(np.abs(audio))) or 1.0
    audio = audio / peak * 0.89  # normalize to about -1 dBFS
    sf.write(wav_path, audio, SAMPLE_RATE)
    return all_words, spans, len(audio) / SAMPLE_RATE
