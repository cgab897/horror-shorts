# horror-shorts

Makes and uploads one horror YouTube Short a day. Everything runs on free tools: no API keys and no paid services.

Each video:
- an original horror story from `stories/bank.json`, read by a local text-to-speech narrator ([Kokoro](https://huggingface.co/hexgrad/Kokoro-82M))
- one generated image per scene (local [SDXL-Turbo or SD-Turbo](https://huggingface.co/stabilityai/sdxl-turbo)), with a slow zoom or pan timed to that part of the story
- big captions with each word highlighted as it's spoken
- a low ambient drone under the voice, or your own music from `assets/music/`
- 1080x1920, about 45 to 55 seconds

## How it runs

`.github/workflows/daily-short.yml` runs every day at 17:48 UTC. It renders the next unposted story, uploads it to YouTube, and commits `state/posted.json` so the same story never posts twice. Every run also attaches the MP4, so you can download and watch it from the Actions tab.

A run takes about 15 to 25 minutes. GitHub gives private repos 2,000 free minutes a month, so one video a day fits. Public repos get unlimited minutes and a bigger machine (16 GB of RAM instead of 7 GB). On a public repo the pipeline uses the better image model, SDXL-Turbo, automatically. Your YouTube login stays in encrypted secrets either way.

To run it by hand: Actions tab → Daily short → Run workflow. You can pick a story id and untick upload to only render.

## YouTube setup (one time, about 15 minutes, free)

1. Go to [console.cloud.google.com](https://console.cloud.google.com), create a project, and enable **YouTube Data API v3**.
2. Under **Google Auth Platform → Audience**, choose **External**, then click **Publish app** to move it to **In production**. Leave it in Testing and your login expires every 7 days. You don't need Google's verification for your own channel; you'll click past an "unverified app" warning once.
3. Under **Clients**, create an OAuth client of type **Desktop app**. Download the JSON file.
4. On your own computer:
   ```
   pip install google-auth-oauthlib
   python -m shorts auth path/to/client_secret.json
   ```
   A browser opens. Sign in and pick the YouTube channel to post to. The command prints three values.
5. In this repo: Settings → Secrets and variables → Actions → New repository secret. Add `YT_CLIENT_ID`, `YT_CLIENT_SECRET` and `YT_REFRESH_TOKEN`.

### Videos start out private

YouTube locks every API upload from an unaudited Google Cloud project to **private**. Until the audit passes you have two options:
- Flip each video to public in YouTube Studio. That doubles as a review step.
- Apply for the free [YouTube API Services audit](https://support.google.com/youtube/contact/yt_api_form). Once approved, set a repository variable `YT_PRIVACY` to `public` (Settings → Secrets and variables → Actions → Variables).

An upload costs 1,600 of the free 10,000 daily quota units, so up to 6 a day fit.

## Run locally

```
python3.12 -m venv .venv && . .venv/bin/activate
pip install --index-url https://download.pytorch.org/whl/cpu torch==2.7.1
pip install -r requirements.txt
python -m shorts list                     # story bank and what's been posted
python -m shorts make --story trail-cam   # renders to output/trail-cam/trail-cam.mp4
```

Needs ffmpeg. The first run downloads the models (about 7 GB for SDXL-Turbo, 2.5 GB for SD-Turbo, 330 MB for Kokoro).

## Adding stories

Each entry in `stories/bank.json` has a `title` (used as the YouTube title), a `description`, `tags`, and 5 to 7 `scenes`. Each scene has the narration `text` and an `image` prompt. Optional per scene: `motion` (`push_in`, `pull_out`, `pan_up`, `pan_down`, `drift_left`, `drift_right`). Optional per story: `style`, to override the default art style.

About 130 to 160 words of narration gives a 45 to 55 second video. Image prompts work best with silhouettes, shadows and distant figures. Close-up faces come out warped with these fast models.

The workflow prints a warning when 5 or fewer stories are left.

## Settings

Every value in `shorts/config.py` can be overridden with an environment variable, for example `VOICE=bm_george` (a British narrator), `HIGHLIGHT_COLOR=FFD400` (yellow highlight), `IMAGE_MODEL=stabilityai/sdxl-turbo`.

## Licenses

- Kokoro-82M: Apache 2.0
- SD-Turbo / SDXL-Turbo: Stability AI Community License, which allows commercial use for organizations or individuals under $1M in annual revenue
- Anton font: SIL Open Font License (`assets/fonts/OFL.txt`)
