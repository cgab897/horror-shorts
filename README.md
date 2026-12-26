# horror-shorts

Makes and uploads one YouTube Short a day. Everything runs on free tools: no API keys and no paid services.

There are two formats. `FORMAT=kit` is the default and the one the daily workflow runs; `FORMAT=horror` is the older horror format (run it locally; see below).

## "In this town" (default)

Animated "In this town…" stories, about 25 to 35 seconds each, rendered by `kit/`: a copy of the free [roblox-story-lite](https://github.com/cgab897/roblox-story-lite) kit (MIT licence, by erikkos.com).
- Stories live in `stories/kit.json`, one object per video, in the kit's format (`kit/references/FORMAT.md`; how to write them: `kit/references/STORY.md`). Each also has an `id`, a `description` and `tags` for the upload.
- Blocky characters and places built in three.js, rendered frame by frame in headless Chromium.
- Narration: Microsoft Edge's free neural voice (`en-US-AndrewMultilingualNeural`), sped up 12% and pitched up with `"shift": 1.3`. No key needed.
- Music: "In this town (Sped up)" by Xoetsy, downloaded at run time (not stored here). Expect YouTube copyright claims on it: the song's owner gets any ad revenue. If the download fails, the kit's generated music plays instead. Sound effects come from the kit.
- Uploads are marked not made for kids (the stories swear).

To check a story locally: `cd kit && npm ci && node tools/check.mjs <folder with story.json>` and `node tools/render.mjs <folder> sheet` for one frame per shot. `python -m shorts make --story <id>` renders the full video into `output/<id>/`.

## Horror (`FORMAT=horror`)

- an original horror story from `stories/bank.json`, read by Kokoro
- one generated image per scene (local [SDXL-Turbo or SD-Turbo](https://huggingface.co/stabilityai/sdxl-turbo)), with a slow zoom or pan timed to that part of the story
- big captions with each word highlighted as it's spoken
- a low ambient drone under the voice, or your own music from `assets/music/`
- 1080x1920, about 45 to 55 seconds

## How it runs

`.github/workflows/daily-short.yml` runs every day at 17:48 UTC. It renders the next unposted story, uploads it to YouTube, and records it in `state/` so the same story never posts twice. Every run also attaches the MP4, so you can download and watch it from the Actions tab.

A run takes about 10 minutes. Public repos get unlimited GitHub Actions minutes. Your YouTube login stays in encrypted secrets.

To run it by hand: Actions tab → Daily short → Run workflow. You can pick a story id and untick upload to only render.

## YouTube setup (one time, about 15 minutes, free)

You can do all of this from a phone (option B below) or a computer (option A). Google renames these menus now and then; if a label doesn't match, look for the closest one. In a phone browser, the Google Cloud console is easier with **Desktop site** turned on.

### Google Cloud project (both options)

1. Go to [console.cloud.google.com](https://console.cloud.google.com), signed in with the Google account that owns the channel. Create a project and enable **YouTube Data API v3**.
2. Open **Google Auth Platform** and click **Get started**. App name `horror-shorts`, your email as support email, audience **External**, your email as contact.
3. Open **Branding** and make sure the app name, user support email and developer contact email are filled in. **Don't upload a logo**: a logo forces a full Google verification review that takes weeks. If it asks for a home page or privacy policy link, use this repo's URL.
4. Open **Audience** and click **Publish app** so the status reads **In production**. Left in Testing, your login stops working every 7 days. You don't need Google's verification for your own channel.

### Option A: computer

5. Under **Clients**, create a client of type **Desktop app** and download the JSON file.
6. On your computer:
   ```
   git clone https://github.com/cgab897/horror-shorts && cd horror-shorts
   pip install google-auth-oauthlib
   python -m shorts auth path/to/client_secret.json
   ```
   A browser opens. Sign in, pick the channel, and allow access (see "Unverified app screen" below). The command prints the three secret values.

### Option B: phone

5. Under **Clients**, create a client of type **Web application**. Under **Authorized redirect URIs**, add `https://developers.google.com/oauthplayground`. Create it and copy the **Client ID** and **Client secret**.
6. Open the [OAuth Playground](https://developers.google.com/oauthplayground). Tap the gear icon, tick **Use your own OAuth credentials**, and paste the Client ID and secret.
7. In **Input your own scopes**, paste `https://www.googleapis.com/auth/youtube.upload` and tap **Authorize APIs**. Sign in, pick the channel, and allow access (see "Unverified app screen" below).
8. Tap **Exchange authorization code for tokens** and copy the **Refresh token** (it starts with `1//`).

### Add the secrets (both options)

In a browser (the GitHub app can't edit secrets), go to this repo's Settings → Secrets and variables → Actions → **New repository secret**, and add `YT_CLIENT_ID`, `YT_CLIENT_SECRET` and `YT_REFRESH_TOKEN`. Then test it: Actions → Daily short → Run workflow, with Upload ticked.

### Unverified app screen

- **"Google hasn't verified this app"** with a **Back to safety** button is expected. Tap the small **Advanced** link (bottom left; scroll down on a phone), then **Go to horror-shorts (unsafe)**, then **Continue**.
- **"Access blocked: horror-shorts has not completed the Google verification process"** (Error 403: access_denied) means the app is still in Testing. Do step 4 above, then try again.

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
