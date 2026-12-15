# Reflect Browser E2E Tests

Real Chromium (Chrome for Testing) end-to-end tests that load the unpacked Reflect Chrome extension from the repository root and exercise MV3 content scripts, background service worker messaging, `chrome.storage.local`, tab closing, and extension pages.

Kept separate from `backend/` so Railway deploys do not install Playwright or Chromium.

## Requirements

- Node.js 20+

## First-time setup (per machine)

```bash
cd e2e
npm ci
npm run setup
```

On Linux / CI without Chromium system libraries installed:

```bash
cd e2e
npm ci
npm run setup:linux
```

## Run tests

```bash
cd e2e
npm test
```

Watch the browser run visibly (cross-platform, no shell env syntax needed):

```bash
cd e2e
npm run test:headed
```

Optionally save screenshots of modals and extension pages by setting `SCREENSHOT_DIR`:

```bash
SCREENSHOT_DIR=/tmp/reflect-shots npm test
```
