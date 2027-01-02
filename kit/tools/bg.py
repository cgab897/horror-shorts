"""Painted backgrounds for "stick" long-form episodes: one empty cartoon scene per place, no people.

    python tools/bg.py <story-dir>     -> <story-dir>/out/bg/<place>.jpg  (skips ones already there)

Uses SDXL-Turbo on the CPU (free, no key). A place can give its own prompt in story.json: "bg": "...".
"""
import hashlib
import json
import sys
import time
from pathlib import Path

STYLE = (", empty scene with no people, no characters, no text, 2D cartoon background art, thick clean black outlines, "
         "flat cel shading, soft lighting, detailed, animated youtube video background")
KIND = {
    "kitchen": "a cozy family kitchen interior, cabinets, fridge, counter, window",
    "living": "a cozy living room interior, couch, tv, lamp, rug, window",
    "office": "a modern office interior, desks with computers, potted plants, big windows",
    "hall": "a big wooden hall interior with rows of seats",
    "street": "a city street at night with shops, street lights and parked cars",
    "bedroom": "a bedroom at night, bed, desk, posters, moonlight through the window",
    "hospital": "a clean hospital room, hospital bed, monitors, white walls",
    "dark": "a dark empty room lit by a single lamp, moody shadows",
    "shop": "a cozy coffee shop interior, counter, tables, warm lights",
    "suburb": "a sunny suburban street with houses, lawns and trees",
    "park": "a sunny park with trees, grass, benches and a path",
    "school": "a school classroom with desks, a chalkboard and windows",
    "space": "outer space with stars and a planet",
}


def main(d):
    d = Path(d)
    story = json.loads((d / "story.json").read_text())
    out = d / "out" / "bg"
    out.mkdir(parents=True, exist_ok=True)
    todo = [(k, v) for k, v in (story.get("places") or {}).items() if not (out / f"{k}.jpg").exists()]
    if not todo:
        print("[bg] all backgrounds already made")
        return
    import torch
    from diffusers import AutoPipelineForText2Image
    torch.set_num_threads(max(1, torch.get_num_threads()))
    pipe = AutoPipelineForText2Image.from_pretrained("stabilityai/sdxl-turbo", variant="fp16", torch_dtype=torch.float32)
    for name, spec in todo:
        prompt = (spec.get("bg") or KIND.get(spec.get("kind"), spec.get("kind", "a room"))) + STYLE
        seed = int(hashlib.sha1((story["id"] + name).encode()).hexdigest()[:8], 16)
        t = time.time()
        img = pipe(prompt=prompt, num_inference_steps=4, guidance_scale=0.0, width=1024, height=576,
                   generator=torch.Generator().manual_seed(seed)).images[0]
        img.save(out / f"{name}.jpg", quality=92)
        print(f"[bg] {name} ({time.time() - t:.0f} s)", flush=True)


if __name__ == "__main__":
    main(sys.argv[1])
