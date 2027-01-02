"""Command line.

    python -m shorts make                 # render the next unposted story to output/
    python -m shorts make --story mirrors # render a specific story
    python -m shorts make --upload        # render, upload, and mark the story as posted
    python -m shorts list                 # show the story bank and what's been posted
    python -m shorts auth client_secret.json   # one-time YouTube login, on your own computer
"""
import argparse
import json
import time
import zlib

from . import config, stories


def _description(story):
    if config.FORMAT == "kit":
        tags = ["shorts", "inthistown", "funny", "animation", "storytime"]
        blurb = "An original animated story."
    else:
        tags = ["shorts", "horror", "scarystories", "horrorstory", "creepy"]
        blurb = "An original short horror story."
    hashtags = " ".join(f"#{t}" for t in tags)
    return f"{story.get('description', story['title'])}\n\n{blurb}\n\n{hashtags}"


def _upload(story, out):
    from .upload import upload as yt_upload
    extra = ["in this town", "animated story", "storytime"] if config.FORMAT == "kit" else ["horror", "scary stories", "horror shorts"]
    video_id = yt_upload(out, story["title"], _description(story), story.get("tags", []) + extra,
                         privacy=config.YT_PRIVACY, category=config.YT_CATEGORY)
    stories.mark_posted(story, video_id)


def make(story, upload=False):
    if config.FORMAT == "kit":
        from .kit import make_kit
        out = make_kit(story, config.OUTPUT_DIR / story["id"])
        if upload:
            _upload(story, out)
        return out

    from . import captions, images, render, voice

    seed = zlib.crc32(story["id"].encode())
    work = config.OUTPUT_DIR / story["id"]
    work.mkdir(parents=True, exist_ok=True)
    started = time.time()

    print(f"[story] {story['id']}: {story['title']}", flush=True)
    wav = work / "narration.wav"
    words, spans, duration = voice.narrate(story["scenes"], wav)
    print(f"[voice] {duration:.1f}s, {len(words)} words", flush=True)

    image_paths = []
    for i, scene in enumerate(story["scenes"]):
        path = work / f"scene_{i:02d}.png"
        if not path.exists():
            t = time.time()
            images.generate(scene["image"], story.get("style"), seed + i, path)
            print(f"[images] scene {i + 1}/{len(story['scenes'])} in {time.time() - t:.0f}s", flush=True)
        image_paths.append(path)

    ass = captions.build(words, work / "captions.ass", spans[-1][1] + config.TAIL)
    out = work / f"{story['id']}.mp4"
    motions = [s.get("motion") for s in story["scenes"]]
    render.render(image_paths, spans, wav, ass, out, seed=seed,
                  motions=motions if all(motions) else None)
    (work / "words.json").write_text(json.dumps(words, indent=1))
    print(f"[render] {out} ({time.time() - started:.0f}s total)", flush=True)

    if upload:
        _upload(story, out)
    return out


def main():
    parser = argparse.ArgumentParser(prog="shorts")
    sub = parser.add_subparsers(dest="cmd", required=True)
    mk = sub.add_parser("make")
    mk.add_argument("--story", help="story id from stories/bank.json")
    mk.add_argument("--upload", action="store_true")
    lg = sub.add_parser("long")
    lg.add_argument("step", choices=["prep", "chunk", "finish"])
    lg.add_argument("--story")
    lg.add_argument("--index", type=int, default=0)
    lg.add_argument("--from", dest="start", type=float, default=0)
    lg.add_argument("--to", dest="end", type=float, default=0)
    lg.add_argument("--upload", action="store_true")
    sub.add_parser("list")
    au = sub.add_parser("auth")
    au.add_argument("client_secret", help="OAuth client JSON downloaded from Google Cloud")
    args = parser.parse_args()

    if args.cmd == "long":
        from .longform import main as long_main
        long_main(args)
    elif args.cmd == "list":
        posted = {p["id"] for p in stories.load_posted()}
        for s in stories.load_bank():
            words = len(stories.narration(s).split())
            print(f"{'posted' if s['id'] in posted else '      '}  {s['id']:<22} {words:>3} words  {s['title']}")
        print(f"\n{stories.remaining()} stories left")
    elif args.cmd == "auth":
        from .upload import authorize
        authorize(args.client_secret)
    elif args.cmd == "make":
        story = stories.get_story(args.story) if args.story else stories.next_story()
        if story is None:
            raise SystemExit("Every story in the bank has been posted. Add more to stories/bank.json.")
        make(story, upload=args.upload)
        left = stories.remaining()
        if left <= 5:
            print(f"::warning::Only {left} unposted stories left in stories/bank.json")


if __name__ == "__main__":
    main()
