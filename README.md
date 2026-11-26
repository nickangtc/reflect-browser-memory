# Reflect

Reflect is a local-first Chrome extension for saving what you want to remember: highlights, annotations, nearby images, notes, Read Later pages, YouTube timestamp notes, and explicit social-post reflections.

Sync is **off by default**. For cross-device sync, dashboard data, and sharing annotations through public URLs, deploy the Railway backend and configure it in the extension settings.

[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/deploy/Qbq1WJ?referralCode=HimNMF&utm_medium=integration&utm_source=template&utm_campaign=generic)

## Quickstart

### 1. Load the extension

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this repo root.
4. Highlight text with `Cmd+Shift+E` / `Ctrl+Shift+E`.

That is enough for local text highlights. Read Later, image uploads, cross-device sync, dashboard data, and public annotation sharing require the optional backend.

### 2. Optional Railway sync

Click **Deploy on Railway** above. The template creates the backend and PostgreSQL database. Set `API_KEY` to a long random secret during setup.

After deploy, generate/copy the backend service public URL. Then open the extension options page and set:

- **Backend URL**: your Railway service URL
- **API key**: the same value as `API_KEY`
- **Enable Backend Sync**: on

Cloudflare R2 variables are optional and only needed for image/note attachment uploads and highlighting images in articles. If configured, create an R2 bucket named `reflect-images`. If you don't want to use this, put "-" in the Railway template on first deployment, then delete those R2 variables in Railway.

### 3. Optional Unsplash daily image

The new tab opens to a quiet **Today** view with one calming landscape image. It rotates once per local day at midnight and remembers the last 10 image IDs to avoid repeats.

For OSS installs, no key is bundled and browser extensions cannot read shell environment variables such as `UNSPLASH_ACCESS_KEY`. To use your own Unsplash account, create an Unsplash app and paste its **Access Key** into the extension options page. This setting is independent from Railway sync. If the key is blank or Unsplash is unavailable, Reflect falls back to a small curated set of public Unsplash image URLs so the new tab still works.

The Today view loads images from Unsplash domains. With an access key configured, it also calls the Unsplash random photo API and records the download event required by Unsplash API usage guidelines.

## What Reflect captures

- Text highlights and highlight annotations
- Nearby images for highlights, when backend/R2 sync is configured
- Standalone notes and note images
- Read Later pages, when backend sync is configured
- YouTube timestamp annotations and progress-bar markers
- Optional YouTube watch reflections
- User-confirmed LinkedIn post reflections with repeatable metric snapshots
- Local watched-video memory that avoids repeat reflection prompts

Reflect does **not** capture general page history, browsing trails, referrers, automatic social interactions, or network requests. LinkedIn posts are captured only after explicit selection, review, and confirmation. See [`PRIVACY.md`](PRIVACY.md).

### LinkedIn post reflections

On LinkedIn, use the **Select a LinkedIn post to reflect on** extension command (suggested shortcut `Command+Shift+Y` on macOS or `Ctrl+Shift+Y` elsewhere), then select a post and review the extracted data before saving. Configure shortcuts at `chrome://extensions/shortcuts` and set your LinkedIn profile URL in Reflect settings so your own posts can be identified by exact profile URL. Reflect settings also shows pending or failed captures and provides Retry and Discard controls.

See [`docs/social-post-reflections/README.md`](docs/social-post-reflections/README.md) for the intent, safety boundaries, time model, and data design.

## Review surfaces

Reflect replaces the new tab page with:

- **Today** — a distraction-light calming image that rotates daily
- **Library** — captured highlights, articles, images, videos, notes, and sharing controls. Sharing creates public URLs and requires the backend.
- **Read** — Read Later inbox
- **Activity** — recent capture timeline
- **Analytics** — activity heatmap, streaks, hourly/weekday charts, monthly trends, and top domains

The popup saves/unsaves the current page for Read Later and links to shortcut/settings controls.

## Backend

The Railway backend lives in [`backend/`](backend/) and uses Express + PostgreSQL.

Main tables:

- `highlights`
- `images`
- `notes`
- `youtube_annotations`
- `read_later`
- `content_shares`
- `social_posts`, `social_post_snapshots`, and `social_post_reflections`

Protected endpoints require an `X-API-Key` header matching `API_KEY`. Public annotation share URLs are served by the backend, so sharing is unavailable in local-only mode.

## Development checks

```bash
node --check background-with-api.js
node --check content.js
node --check newtab.js
node --check settings.js
node --check backend/server.js
node --check linkedin-capture.js
npm --prefix backend test
node -e "JSON.parse(require('fs').readFileSync('manifest.json','utf8')); console.log('manifest ok')"
git diff --check
```

## License

MIT — see [`LICENSE`](LICENSE).
