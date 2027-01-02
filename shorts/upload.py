"""Upload to YouTube with the Data API. Free: an upload costs 1,600 of the 10,000 daily quota units."""
import os

SCOPES = ["https://www.googleapis.com/auth/youtube.upload"]
TOKEN_URI = "https://oauth2.googleapis.com/token"


def _credentials():
    from google.oauth2.credentials import Credentials
    missing = [k for k in ("YT_CLIENT_ID", "YT_CLIENT_SECRET", "YT_REFRESH_TOKEN") if not os.environ.get(k)]
    if missing:
        raise SystemExit(f"Missing environment variables for upload: {', '.join(missing)}. See README.")
    return Credentials(
        token=None,
        refresh_token=os.environ["YT_REFRESH_TOKEN"],
        client_id=os.environ["YT_CLIENT_ID"],
        client_secret=os.environ["YT_CLIENT_SECRET"],
        token_uri=TOKEN_URI,
        scopes=SCOPES,
    )


def upload(video_path, title, description, tags, privacy="private", category="24", publish_at=None):
    from googleapiclient.discovery import build
    from googleapiclient.http import MediaFileUpload

    youtube = build("youtube", "v3", credentials=_credentials(), cache_discovery=False)
    # containsSyntheticMedia: YouTube's "altered or synthetic content" box. Ticking it is the safe side of the AI rules.
    status = {"privacyStatus": privacy, "selfDeclaredMadeForKids": False, "containsSyntheticMedia": True}
    if publish_at:
        status.update(privacyStatus="private", publishAt=publish_at)
    body = {
        "snippet": {
            "title": title[:100],
            "description": description[:5000],
            "tags": tags[:30],
            "categoryId": category,
        },
        "status": status,
    }
    media = MediaFileUpload(str(video_path), mimetype="video/mp4", chunksize=8 * 1024 * 1024, resumable=True)
    request = youtube.videos().insert(part="snippet,status", body=body, media_body=media)
    response = None
    while response is None:
        progress, response = request.next_chunk()
        if progress:
            print(f"[upload] {int(progress.progress() * 100)}%", flush=True)
    video_id = response["id"]
    print(f"[upload] done: https://youtube.com/watch?v={video_id}", flush=True)
    return video_id


def authorize(client_secret_file):
    """Run once on your own computer: opens a browser, then prints the three values to store as secrets."""
    from google_auth_oauthlib.flow import InstalledAppFlow
    flow = InstalledAppFlow.from_client_secrets_file(client_secret_file, SCOPES)
    creds = flow.run_local_server(port=0, access_type="offline", prompt="consent")
    print("\nAdd these as GitHub repository secrets (Settings > Secrets and variables > Actions):\n")
    print(f"YT_CLIENT_ID={creds.client_id}")
    print(f"YT_CLIENT_SECRET={creds.client_secret}")
    print(f"YT_REFRESH_TOKEN={creds.refresh_token}")


def set_thumbnail(video_id, path):
    """Custom thumbnails need a phone-verified channel; if YouTube refuses, the upload still stands."""
    from googleapiclient.discovery import build
    from googleapiclient.errors import HttpError
    from googleapiclient.http import MediaFileUpload

    youtube = build("youtube", "v3", credentials=_credentials(), cache_discovery=False)
    try:
        youtube.thumbnails().set(videoId=video_id, media_body=MediaFileUpload(str(path), mimetype="image/jpeg")).execute()
        print(f"[upload] thumbnail set from {path}", flush=True)
    except HttpError as e:
        print(f"::warning::Thumbnail not set ({e.status_code}). Custom thumbnails need a verified channel: youtube.com/verify", flush=True)
