"""Scene images with a local Stable Diffusion Turbo model. No API, no account."""
import os

from . import config

_pipe = None
_model_id = None

STYLE = ("dark atmospheric horror illustration, cinematic oil painting, muted desaturated colors, "
         "heavy shadows, volumetric fog, film grain, eerie, highly detailed")


def _total_ram_gb():
    try:
        return os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 1024**3
    except (ValueError, OSError):
        return 8


def pick_model():
    if config.IMAGE_MODEL != "auto":
        return config.IMAGE_MODEL
    return "stabilityai/sdxl-turbo" if _total_ram_gb() >= 12 else "stabilityai/sd-turbo"


def _load():
    global _pipe, _model_id
    if _pipe is None:
        import torch
        from diffusers import AutoPipelineForText2Image
        torch.set_num_threads(os.cpu_count() or 4)
        _model_id = pick_model()
        print(f"[images] loading {_model_id}", flush=True)
        _pipe = AutoPipelineForText2Image.from_pretrained(_model_id, torch_dtype=torch.float32)
        _pipe.set_progress_bar_config(disable=True)
    return _pipe


def size_for(model_id):
    # Native 9:16-ish sizes for each model. The renderer upscales to 1080x1920.
    return (576, 1024) if "sdxl" in model_id else (512, 896)


def generate(prompt, style, seed, path):
    import torch
    pipe = _load()
    w, h = size_for(_model_id)
    full = f"{prompt}, {style or STYLE}, vertical composition, no text"
    image = pipe(
        full,
        num_inference_steps=config.IMAGE_STEPS,
        guidance_scale=0.0,
        width=w,
        height=h,
        generator=torch.Generator().manual_seed(seed),
    ).images[0]
    image.save(path)
    return path
