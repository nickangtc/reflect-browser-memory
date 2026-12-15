const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const outcomeScript = fs.readFileSync(path.join(__dirname, '..', '..', 'outcome-prompt.js'), 'utf8');
const contentScript = fs.readFileSync(path.join(__dirname, '..', '..', 'content.js'), 'utf8');

function createChromeMock(initialStorage = {}) {
  const storage = Object.assign({}, initialStorage);
  const sentMessages = [];
  const runtimeListeners = [];
  const storageListeners = [];

  const chrome = {
    runtime: {
      id: 'test-extension-id',
      lastError: null,
      sendMessage(msg, cb) {
        sentMessages.push(msg);
        if (cb) {
          if (msg.action === 'check-video-watched') {
            cb({ watched: false, locally_watched: false, annotation_count: 0 });
          } else {
            cb({ ok: true });
          }
        }
      },
      onMessage: {
        addListener(fn) {
          runtimeListeners.push(fn);
        }
      }
    },
    storage: {
      local: {
        get(keys, cb) {
          const out = {};
          const list = Array.isArray(keys) ? keys : [keys];
          list.forEach((k) => {
            if (Object.prototype.hasOwnProperty.call(storage, k)) out[k] = storage[k];
          });
          cb(out);
        },
        set(items, cb) {
          Object.assign(storage, items);
          if (cb) cb();
        }
      },
      onChanged: {
        addListener(fn) {
          storageListeners.push(fn);
        }
      }
    }
  };

  return { chrome, storage, sentMessages, runtimeListeners, storageListeners };
}

function createOutcomeDom(t, initialStorage = {}, url = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ') {
  const dom = new JSDOM(
    '<!doctype html><html><head></head><body><div id="movie_player"><video></video></div><ytd-watch-metadata><h1><yt-formatted-string>Systems Design Deep Dive</yt-formatted-string></h1><ytd-channel-name><a>Eng Channel</a></ytd-channel-name></ytd-watch-metadata></body></html>',
    { url, runScripts: 'outside-only' }
  );
  if (t && t.after) t.after(() => dom.window.close());
  const mock = createChromeMock(initialStorage);
  dom.window.chrome = mock.chrome;
  dom.window.eval(outcomeScript);
  return { dom, api: dom.window.ReflectOutcomePrompt, ...mock };
}

test('formatOutcomeReflection formats structured and plain reflections cleanly', (t) => {
  const { api } = createOutcomeDom(t);

  assert.equal(
    api.formatOutcomeReflection({
      goal: 'Learn how retry jitter works',
      outcome: 'yes',
      note: 'Add decorrelated jitter to worker.js'
    }),
    'Goal: Learn how retry jitter works\nOutcome: Yes\nTakeaway / Next: Add decorrelated jitter to worker.js'
  );

  assert.equal(
    api.formatOutcomeReflection({
      goal: 'Check if library X fits our stack',
      outcome: 'no',
      note: ''
    }),
    'Goal: Check if library X fits our stack\nOutcome: No'
  );

  assert.equal(
    api.formatOutcomeReflection({
      goal: '',
      outcome: '',
      note: 'Good mental model for backpressure'
    }),
    'Good mental model for backpressure'
  );
});

test('local intent storage saves, retrieves, completes, and respects active TTL', (t) => {
  const { api, storage } = createOutcomeDom(t);
  const videoUrl = 'https://www.youtube.com/watch?v=abc12345678';

  api.saveIntent(videoUrl, { surface: 'youtube', goal: 'Understand event loops' });

  let active = null;
  api.getActiveIntent(videoUrl, (entry) => { active = entry; });
  assert.ok(active);
  assert.equal(active.goal, 'Understand event loops');
  assert.equal(active.status, 'active');

  assert.equal(
    api.isIntentActive(active, Date.parse(active.createdAt) + api.INTENT_ACTIVE_TTL_MS + 1000),
    false
  );

  api.markIntentCompleted(videoUrl);
  let afterComplete = 'unset';
  api.getActiveIntent(videoUrl, (entry) => { afterComplete = entry; });
  assert.equal(afterComplete, null);
  assert.equal(storage[api.INTENT_STORAGE_KEY][videoUrl].status, 'completed');
});

test('openIntentModal validates empty input, isolates keys, supports submit/skip/leave', (t) => {
  const { dom, api } = createOutcomeDom(t);
  let submittedGoal = null;
  let skipped = false;
  let left = false;
  let windowKeydownCount = 0;

  dom.window.addEventListener('keydown', () => { windowKeydownCount += 1; });

  const ctrl = api.openIntentModal({
    contextTitle: 'Initial Title',
    onSubmit(goal) { submittedGoal = goal; },
    onSkip() { skipped = true; },
    onLeave() { left = true; }
  });

  const dialog = dom.window.document.querySelector('.reflect-outcome-dialog');
  assert.ok(dialog);
  assert.match(dialog.querySelector('.reflect-outcome-context').textContent, /Initial Title/);

  ctrl.updateContext({ title: 'Updated Video Title', subtitle: 'Author Name' });
  assert.equal(dialog.querySelector('.reflect-outcome-context').textContent, 'Updated Video Title · Author Name');

  // Empty submit keeps modal open and shows warning hint
  dialog.querySelector('.reflect-outcome-btn-primary').click();
  assert.equal(submittedGoal, null);
  assert.equal(ctrl.isClosed(), false);
  assert.ok(dialog.querySelector('.reflect-outcome-hint').classList.contains('reflect-outcome-hint-warn'));

  // Typing a key inside textarea must not bubble to window YouTube hotkeys
  const textarea = dialog.querySelector('.reflect-outcome-input');
  textarea.value = 'Grab one concrete tactic';
  textarea.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'k', bubbles: true }));
  assert.equal(windowKeydownCount, 0);

  // Shift+Enter does not submit
  textarea.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true }));
  assert.equal(submittedGoal, null);

  // Enter submits goal and closes modal
  textarea.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  assert.equal(submittedGoal, 'Grab one concrete tactic');
  assert.equal(ctrl.isClosed(), true);
  assert.equal(skipped, false);
  assert.equal(left, false);

  // Escape triggers onSkip
  api.openIntentModal({
    onSkip() { skipped = true; }
  });
  dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(skipped, true);

  // Leave button triggers onLeave
  api.openIntentModal({
    onLeave() { left = true; }
  });
  dom.window.document.querySelector('.reflect-outcome-btn-leave').click();
  assert.equal(left, true);
});

test('openCheckInModal shows stated goal, captures Yes/Partly/No and next action, supports Save & close tab', (t) => {
  const { dom, api } = createOutcomeDom(t);
  let saved = null;

  api.openCheckInModal({
    goal: 'Decide whether to adopt Postgres partitioning',
    onSave(payload) { saved = payload; }
  });

  const dialog = dom.window.document.querySelector('.reflect-outcome-dialog');
  assert.equal(
    dialog.querySelector('.reflect-outcome-goal-text').textContent,
    'Decide whether to adopt Postgres partitioning'
  );

  const partlyBtn = dialog.querySelector('[data-outcome="partly"]');
  partlyBtn.click();
  assert.equal(partlyBtn.getAttribute('aria-pressed'), 'true');

  const input = dialog.querySelector('.reflect-outcome-input');
  input.value = 'Keep single table until 50M rows; add index today';

  // Click Save & close tab
  const buttons = Array.from(dialog.querySelectorAll('.reflect-outcome-actions-right button'));
  const saveAndCloseBtn = buttons.find((b) => /Save & close tab/i.test(b.textContent));
  assert.ok(saveAndCloseBtn);
  saveAndCloseBtn.click();

  assert.ok(saved);
  assert.equal(saved.outcome, 'partly');
  assert.equal(saved.closeTab, true);
  assert.equal(
    saved.formatted,
    'Goal: Decide whether to adopt Postgres partitioning\nOutcome: Partly\nTakeaway / Next: Keep single table until 50M rows; add index today'
  );
});

test('YouTube integration pauses video, saves upfront goal, and runs early check-in with Save & close tab', (t) => {
  const { dom, storage, sentMessages, runtimeListeners } = createOutcomeDom(t, {});
  const video = dom.window.document.querySelector('video');
  let paused = false;
  let pauseCalls = 0;
  let playCalls = 0;
  Object.defineProperty(video, 'paused', {
    get() { return paused; }
  });
  video.pause = () => { paused = true; pauseCalls += 1; };
  video.play = () => { paused = false; playCalls += 1; return Promise.resolve(); };
  dom.window.ResizeObserver = class { observe() {} disconnect() {} };

  dom.window.eval(contentScript);

  // Upfront modal appears and pauses the video
  const dialog = dom.window.document.querySelector('.reflect-outcome-dialog');
  assert.ok(dialog, 'Upfront intent modal should render on unwatched YouTube watch page');
  assert.ok(pauseCalls >= 1, 'Video should be paused while intent modal is open');

  // Submit a goal
  const textarea = dialog.querySelector('.reflect-outcome-input');
  textarea.value = 'Find the 3 key caching tradeoffs';
  dialog.querySelector('.reflect-outcome-btn-primary').click();

  assert.equal(dom.window.document.querySelector('.reflect-outcome-dialog'), null);
  assert.ok(playCalls >= 1, 'Video should resume after submitting goal');
  assert.ok(dom.window.document.querySelector('.reflect-goal-badge'), 'Goal badge should appear briefly');

  const savedIntents = storage[dom.window.ReflectOutcomePrompt.INTENT_STORAGE_KEY];
  assert.equal(savedIntents['https://www.youtube.com/watch?v=dQw4w9WgXcQ'].goal, 'Find the 3 key caching tradeoffs');

  // Trigger early check-in via popup message
  let checkInReply = null;
  runtimeListeners.forEach((listener) => {
    listener({ action: 'open-youtube-checkin' }, {}, (resp) => { checkInReply = resp; });
  });
  assert.equal(checkInReply && checkInReply.ok, true);

  const checkInDialog = dom.window.document.querySelector('.reflect-outcome-dialog');
  assert.ok(checkInDialog, 'Check-in modal should open');
  assert.equal(
    checkInDialog.querySelector('.reflect-outcome-goal-text').textContent,
    'Find the 3 key caching tradeoffs'
  );

  checkInDialog.querySelector('[data-outcome="yes"]').click();
  checkInDialog.querySelector('.reflect-outcome-input').value = 'Add TTL cache to API layer next';
  const saveCloseBtn = Array.from(checkInDialog.querySelectorAll('button'))
    .find((b) => /Save & close tab/i.test(b.textContent));
  saveCloseBtn.click();

  const savedMsg = sentMessages.find((m) => m.action === 'youtube-annotation');
  assert.ok(savedMsg, 'Should send youtube-annotation message');
  assert.equal(
    savedMsg.annotation,
    'Goal: Find the 3 key caching tradeoffs\nOutcome: Yes\nTakeaway / Next: Add TTL cache to API layer next'
  );
  assert.ok(
    sentMessages.some((m) => m.action === 'close-current-tab'),
    'Should request closing the current tab after saving'
  );
});

test('YouTube integration suppresses upfront modal for watched videos or when disabled in settings', (t) => {
  const watchedSetup = createOutcomeDom(t, {
    'xr_youtube_watched:dQw4w9WgXcQ': { videoId: 'dQw4w9WgXcQ', watchedAt: new Date().toISOString() }
  });
  watchedSetup.dom.window.ResizeObserver = class { observe() {} disconnect() {} };
  watchedSetup.dom.window.eval(contentScript);
  assert.equal(watchedSetup.dom.window.document.querySelector('.reflect-outcome-dialog'), null);

  const disabledSetup = createOutcomeDom(t, {
    youtubeOutcomePromptEnabled: false
  });
  disabledSetup.dom.window.ResizeObserver = class { observe() {} disconnect() {} };
  disabledSetup.dom.window.eval(contentScript);
  assert.equal(disabledSetup.dom.window.document.querySelector('.reflect-outcome-dialog'), null);
});

test('YouTube integration restores active session goal on reload without re-gating and closes tab on Leave', (t) => {
  const videoUrl = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

  // Reload with an active intent already saved -> no upfront modal, goal badge shown instead
  const reloadSetup = createOutcomeDom(t, {
    xr_outcome_intents: {
      [videoUrl]: {
        surface: 'youtube',
        url: videoUrl,
        goal: 'Review section on backpressure',
        status: 'active',
        createdAt: new Date().toISOString()
      }
    }
  });
  reloadSetup.dom.window.ResizeObserver = class { observe() {} disconnect() {} };
  reloadSetup.dom.window.eval(contentScript);
  assert.equal(reloadSetup.dom.window.document.querySelector('.reflect-outcome-dialog'), null);

  // Clicking Leave & close tab on a fresh video requests tab closure
  const leaveSetup = createOutcomeDom(t, {});
  leaveSetup.dom.window.ResizeObserver = class { observe() {} disconnect() {} };
  leaveSetup.dom.window.eval(contentScript);
  const leaveBtn = leaveSetup.dom.window.document.querySelector('.reflect-outcome-btn-leave');
  assert.ok(leaveBtn);
  leaveBtn.click();
  assert.ok(leaveSetup.sentMessages.some((m) => m.action === 'close-current-tab'));
});
