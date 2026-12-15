import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, '..');
const screenshotDir = process.env.SCREENSHOT_DIR || '';
const isHeaded = process.argv.includes('--headed') || process.env.HEADED === '1';

if (screenshotDir) {
  fs.mkdirSync(screenshotDir, { recursive: true });
}

function ensurePlaywrightChromiumInstalled() {
  let executablePath = '';
  try {
    executablePath = chromium.executablePath();
  } catch (err) {
    // Let launchPersistentContext surface the detailed Playwright error below.
    return;
  }
  if (executablePath && !fs.existsSync(executablePath)) {
    const setupCmd = process.platform === 'linux'
      ? 'cd e2e && npm run setup:linux'
      : 'cd e2e && npm run setup';
    throw new Error(
      `Playwright Chromium is not installed at ${executablePath}.\n` +
      `Run "${setupCmd}" (or "npx playwright install chromium") first.`
    );
  }
}

async function waitForVideoMetadata(page) {
  await page.waitForFunction(() => {
    const v = document.getElementById('test-video');
    return Boolean(v && v.readyState >= 1 && Number.isFinite(v.duration) && v.duration >= 30);
  }, null, { timeout: 15000 });
}

function buildSilentWavBuffer(durationSeconds = 60, sampleRate = 8000) {
  const numSamples = durationSeconds * sampleRate;
  const dataSize = numSamples; // 8-bit mono PCM
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20);  // PCM format
  buf.writeUInt16LE(1, 22);  // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate, 28); // byte rate
  buf.writeUInt16LE(1, 32);  // block align
  buf.writeUInt16LE(8, 34);  // bits per sample
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  buf.fill(128, 44); // 8-bit unsigned PCM silence
  return buf;
}

const SILENT_60S_WAV = buildSilentWavBuffer(60, 8000);

function buildYouTubeFixtureHtml(title, channel) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${title} - YouTube</title>
  <style>
    body {
      margin: 0;
      background: #0f0f0f;
      color: #f1f1f1;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .yt-shell { max-width: 1120px; margin: 24px auto; padding: 0 24px; }
    #movie_player {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 9;
      background: radial-gradient(circle at 30% 30%, #242b3d, #0d1017 70%);
      border-radius: 12px;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    video { width: 100%; height: 100%; opacity: 0.01; }
    .fake-frame {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      color: rgba(255,255,255,0.65);
    }
    .fake-frame strong { font-size: 26px; color: #fff; margin-bottom: 8px; }
    ytd-watch-metadata { display: block; margin-top: 16px; }
    ytd-watch-metadata h1 { font-size: 20px; margin: 0 0 8px 0; }
    ytd-channel-name a { color: #aaa; text-decoration: none; font-size: 14px; }
  </style>
</head>
<body>
  <div class="yt-shell">
    <div id="movie_player" class="html5-video-player">
      <div class="fake-frame">
        <strong>${title}</strong>
        <span>${channel} · Simulated YouTube Player</span>
      </div>
      <video id="test-video" src="https://www.youtube.com/reflect-test-media.wav" muted autoplay playsinline></video>
    </div>
    <ytd-watch-metadata>
      <h1><yt-formatted-string>${title}</yt-formatted-string></h1>
      <ytd-channel-name><a href="#">${channel}</a></ytd-channel-name>
    </ytd-watch-metadata>
  </div>
  <script>
    window.__ytWindowKeydowns = [];
    window.addEventListener('keydown', function (e) {
      window.__ytWindowKeydowns.push(e.key);
    });
  </script>
</body>
</html>`;
}

async function shot(page, filename) {
  if (!screenshotDir) return;
  await page.screenshot({ path: path.join(screenshotDir, filename) });
}

async function getStorage(serviceWorker, keys) {
  return await serviceWorker.evaluate(async (k) => {
    return await new Promise((resolve) => {
      chrome.storage.local.get(k, (res) => resolve(res));
    });
  }, keys);
}

async function run() {
  ensurePlaywrightChromiumInstalled();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reflect-e2e-'));
  let context;

  const launchArgs = [
    `--disable-extensions-except=${extensionPath}`,
    `--load-extension=${extensionPath}`
  ];
  const isRootLinux = process.platform === 'linux' && typeof process.getuid === 'function' && process.getuid() === 0;
  if (process.env.CI === 'true' || isRootLinux) {
    launchArgs.push('--no-sandbox');
  }

  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      headless: !isHeaded,
      viewport: { width: 1280, height: 800 },
      args: launchArgs
    });

    // Wait for the MV3 background service worker to start
    let [serviceWorker] = context.serviceWorkers();
    if (!serviceWorker) {
      serviceWorker = await context.waitForEvent('serviceworker', { timeout: 30000 });
    }
    const extensionId = serviceWorker.url().split('/')[2];
    assert.ok(extensionId, 'Extension service worker should load with an extension ID');
    console.log(`✓ Loaded Reflect extension (${extensionId}) in real Chromium`);

    // Serve a real 60s silent WAV for the HTML5 <video> element so duration, pause(), and play() are 100% native
    await context.route('https://www.youtube.com/reflect-test-media.wav', async (route) => {
      await route.fulfill({
        status: 200,
        headers: {
          'Content-Type': 'audio/wav',
          'Accept-Ranges': 'bytes',
          'Content-Length': String(SILENT_60S_WAV.length)
        },
        body: SILENT_60S_WAV
      });
    });

    // Intercept YouTube watch pages at real youtube.com URLs so Chrome injects real MV3 content scripts
    await context.route('https://www.youtube.com/watch*', async (route) => {
      const url = new URL(route.request().url());
      const v = url.searchParams.get('v') || 'unknown';
      const titles = {
        testVideo001: ['Designing Resilient Distributed Queues', 'Systems Engineering Weekly'],
        testVideo002: ['10 Clickbait Productivity Hacks You Do Not Need', 'Distraction Tube'],
        testVideo003: ['Deep Dive into PostgreSQL Indexing', 'Database Internals'],
        testVideo004: ['Building Local-First Chrome Extensions', 'Web Platform Lab']
      };
      const [title, channel] = titles[v] || ['Sample Video', 'Sample Channel'];
      await route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: buildYouTubeFixtureHtml(title, channel)
      });
    });

    // ---- Test 1: Upfront goal gate, video pause, hotkey isolation, goal save ----
    const page1 = await context.newPage();
    const pageErrors = [];
    page1.on('pageerror', (err) => pageErrors.push(err.message));

    await page1.goto('https://www.youtube.com/watch?v=testVideo001', { waitUntil: 'load' });
    await waitForVideoMetadata(page1);
    const intentDialog = page1.locator('.reflect-outcome-dialog');
    await intentDialog.waitFor({ state: 'visible', timeout: 15000 });

    // Even if the page tries to play while the modal is open, the pause guard must keep it paused
    await page1.evaluate(async () => {
      const v = document.getElementById('test-video');
      try { await v.play(); } catch (e) {}
    });
    await page1.waitForTimeout(350);

    const pausedBeforeSubmit = await page1.evaluate(() => document.getElementById('test-video').paused);
    assert.equal(pausedBeforeSubmit, true, 'Video must stay paused while upfront intent modal is open');

    const contextText = await intentDialog.locator('.reflect-outcome-context').textContent();
    assert.match(contextText, /Designing Resilient Distributed Queues/);

    await shot(page1, '01-upfront-modal.png');

    // Type a goal containing YouTube shortcut letters (k, f, space) and verify YouTube never receives them
    const textarea = intentDialog.locator('.reflect-outcome-input');
    await textarea.click();
    await page1.keyboard.type('Learn backpressure patterns and pick one retry policy for our worker');

    const leakedKeys = await page1.evaluate(() => window.__ytWindowKeydowns);
    assert.equal(leakedKeys.length, 0, `YouTube hotkeys should not leak while typing (got: ${leakedKeys.join(',')})`);

    await intentDialog.locator('.reflect-outcome-btn-primary').click();
    await intentDialog.waitFor({ state: 'detached', timeout: 10000 });
    await page1.waitForFunction(() => {
      const v = document.getElementById('test-video');
      return Boolean(v && v.paused === false);
    }, null, { timeout: 5000 });

    const goalBadge = page1.locator('.reflect-goal-badge');
    await goalBadge.waitFor({ state: 'visible', timeout: 10000 });
    await shot(page1, '02-goal-badge.png');

    const storedAfterGoal = await getStorage(serviceWorker, ['xr_outcome_intents']);
    assert.equal(
      storedAfterGoal.xr_outcome_intents['https://www.youtube.com/watch?v=testVideo001'].goal,
      'Learn backpressure patterns and pick one retry policy for our worker'
    );
    console.log('✓ Test 1 passed: upfront modal pauses video, isolates keys, saves goal, shows Goal pill');

    // ---- Test 2: Reloading same video restores goal without re-gating ----
    await page1.reload({ waitUntil: 'load' });
    await waitForVideoMetadata(page1);
    await page1.waitForTimeout(800);
    assert.equal(await page1.locator('.reflect-outcome-dialog').count(), 0, 'Reload should not re-gate while goal is active');
    console.log('✓ Test 2 passed: reload restores active goal without re-gating');

    // ---- Test 3: Reaching 95% opens check-in with stated goal, Save & close tab actually closes tab ----
    await page1.evaluate(() => {
      const v = document.getElementById('test-video');
      v.currentTime = v.duration * 0.96;
    });

    const checkInDialog = page1.locator('.reflect-outcome-dialog');
    await checkInDialog.waitFor({ state: 'visible', timeout: 15000 });

    const recalledGoal = await checkInDialog.locator('.reflect-outcome-goal-text').textContent();
    assert.equal(recalledGoal, 'Learn backpressure patterns and pick one retry policy for our worker');

    const yesChoice = checkInDialog.locator('[data-outcome="yes"]');
    await yesChoice.click();
    await checkInDialog.locator('.reflect-outcome-input').fill('Add bounded queue + exponential backoff with jitter to worker.js today');
    await page1.waitForTimeout(220);
    const yesBorderColor = await yesChoice.evaluate((el) => getComputedStyle(el).borderColor);
    assert.equal(yesBorderColor, 'rgb(251, 191, 36)', 'Selected outcome button should highlight in amber');
    await shot(page1, '03-checkin-modal.png');

    const tabClosedPromise = page1.waitForEvent('close', { timeout: 10000 });
    await checkInDialog.getByRole('button', { name: 'Save & close tab' }).click();
    await tabClosedPromise;
    assert.equal(page1.isClosed(), true, 'Save & close tab should close the real Chromium tab');

    const storedAfterCheckIn = await getStorage(serviceWorker, [
      'xr_youtube_reflections',
      'xr_youtube_watched:testVideo001',
      'xr_outcome_intents'
    ]);
    assert.ok(storedAfterCheckIn['xr_youtube_watched:testVideo001'], 'Video should be marked watched');
    assert.equal(
      storedAfterCheckIn.xr_outcome_intents['https://www.youtube.com/watch?v=testVideo001'].status,
      'completed'
    );
    assert.equal(
      storedAfterCheckIn.xr_youtube_reflections[0].annotation,
      'Goal: Learn backpressure patterns and pick one retry policy for our worker\nOutcome: Yes\nTakeaway / Next: Add bounded queue + exponential backoff with jitter to worker.js today'
    );
    console.log('✓ Test 3 passed: 95% check-in recalls goal, saves reflection, and closes tab');

    // ---- Test 4: Leave & close tab on upfront modal closes real tab ----
    const page2 = await context.newPage();
    await page2.goto('https://www.youtube.com/watch?v=testVideo002', { waitUntil: 'domcontentloaded' });
    const leaveDialog = page2.locator('.reflect-outcome-dialog');
    await leaveDialog.waitFor({ state: 'visible', timeout: 10000 });

    const leaveClosedPromise = page2.waitForEvent('close', { timeout: 10000 });
    await leaveDialog.locator('.reflect-outcome-btn-leave').click();
    await leaveClosedPromise;
    assert.equal(page2.isClosed(), true, 'Leave & close tab should close the real Chromium tab');
    console.log('✓ Test 4 passed: Leave & close tab closes the real tab immediately');

    // ---- Test 5: Early check-in message from extension triggers check-in before 95% ----
    const page4 = await context.newPage();
    await page4.goto('https://www.youtube.com/watch?v=testVideo004', { waitUntil: 'domcontentloaded' });
    await page4.locator('.reflect-outcome-dialog').waitFor({ state: 'visible', timeout: 10000 });
    await page4.locator('.reflect-outcome-input').fill('Check how MV3 handles storage');
    await page4.locator('.reflect-outcome-btn-primary').click();
    await page4.locator('.reflect-outcome-dialog').waitFor({ state: 'detached', timeout: 5000 });

    const earlyReply = await serviceWorker.evaluate(async () => {
      const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/watch?v=testVideo004*' });
      return await chrome.tabs.sendMessage(tabs[0].id, { action: 'open-youtube-checkin' });
    });
    assert.equal(earlyReply.ok, true);
    const earlyDialog = page4.locator('.reflect-outcome-dialog');
    await earlyDialog.waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await earlyDialog.locator('.reflect-outcome-goal-text').textContent(), 'Check how MV3 handles storage');
    await earlyDialog.getByRole('button', { name: 'Dismiss' }).click();
    await earlyDialog.waitFor({ state: 'detached', timeout: 5000 });
    await page4.close();
    console.log('✓ Test 5 passed: early check-in opens before 95% with recalled goal');

    // ---- Test 6: Real Settings page toggles upfront prompt off ----
    const settingsPage = await context.newPage();
    await settingsPage.goto(`chrome-extension://${extensionId}/settings.html`, { waitUntil: 'domcontentloaded' });
    const toggle = settingsPage.locator('#youtubeOutcomePromptEnabled');
    await toggle.waitFor({ state: 'attached', timeout: 5000 });
    assert.equal(await toggle.isChecked(), true, 'YouTube upfront prompt toggle should default to ON');
    await shot(settingsPage, '04-settings.png');

    await toggle.evaluate((el) => { el.checked = false; });
    await settingsPage.locator('#saveBtn').click();
    await settingsPage.locator('#status.success').waitFor({ state: 'visible', timeout: 5000 });

    const page3 = await context.newPage();
    await page3.goto('https://www.youtube.com/watch?v=testVideo003', { waitUntil: 'load' });
    await waitForVideoMetadata(page3);
    await page3.waitForTimeout(800);
    assert.equal(await page3.locator('.reflect-outcome-dialog').count(), 0, 'Upfront modal should not appear when disabled in settings');
    console.log('✓ Test 6 passed: Settings toggle persists and disables upfront modal');

    assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join('; ')}`);
    console.log('\nAll 6 real-Chromium extension E2E tests passed!');
  } finally {
    if (context) await context.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
