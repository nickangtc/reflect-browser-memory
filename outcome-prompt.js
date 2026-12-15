(function () {
  if (window.ReflectOutcomePrompt) return;

  var INTENT_STORAGE_KEY = 'xr_outcome_intents';
  var INTENT_MAX_ENTRIES = 50;
  var INTENT_ACTIVE_TTL_MS = 6 * 60 * 60 * 1000;
  var OUTCOME_LABELS = {
    yes: 'Yes',
    partly: 'Partly',
    no: 'No'
  };

  var stylesInjected = false;
  var activeModalController = null;

  function injectStyles() {
    if (stylesInjected) return;
    stylesInjected = true;

    var s = document.createElement('style');
    s.id = 'reflect-outcome-prompt-styles';
    s.textContent = [
      '.reflect-outcome-overlay, .reflect-outcome-overlay * { box-sizing: border-box; }',
      '.reflect-outcome-overlay {',
      '  position: fixed; inset: 0; z-index: 2147483647;',
      '  display: flex; align-items: center; justify-content: center; padding: 20px;',
      '  background: rgba(10, 12, 20, 0.72);',
      '  backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);',
      '  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;',
      '  animation: reflect-outcome-fade-in 0.18s ease-out;',
      '}',
      '@keyframes reflect-outcome-fade-in {',
      '  from { opacity: 0; }',
      '  to { opacity: 1; }',
      '}',
      '.reflect-outcome-dialog {',
      '  box-sizing: border-box; width: min(500px, 100%); max-height: calc(100vh - 40px);',
      '  overflow-y: auto; padding: 24px 26px 22px;',
      '  border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 16px;',
      '  background: #171926; color: #f8fafc;',
      '  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55); text-align: left;',
      '  animation: reflect-outcome-pop 0.2s ease-out;',
      '}',
      '@keyframes reflect-outcome-pop {',
      '  from { opacity: 0; transform: translateY(8px) scale(0.985); }',
      '  to { opacity: 1; transform: translateY(0) scale(1); }',
      '}',
      '.reflect-outcome-eyebrow {',
      '  display: inline-flex; align-items: center; gap: 6px;',
      '  font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;',
      '  color: #fbbf24; margin-bottom: 10px;',
      '}',
      '.reflect-outcome-context {',
      '  font-size: 13px; line-height: 1.4; color: #94a3b8; margin-bottom: 12px;',
      '  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;',
      '}',
      '.reflect-outcome-context:empty { display: none; }',
      '.reflect-outcome-title {',
      '  font-size: 20px; line-height: 1.3; font-weight: 700; color: #ffffff; margin: 0 0 6px 0;',
      '}',
      '.reflect-outcome-title.reflect-outcome-title-spaced {',
      '  margin-bottom: 14px;',
      '}',
      '.reflect-outcome-subtitle {',
      '  font-size: 13.5px; line-height: 1.5; color: #cbd5e1; margin: 0 0 16px 0;',
      '}',
      '.reflect-outcome-goal-card {',
      '  background: rgba(251, 191, 36, 0.1); border: 1px solid rgba(251, 191, 36, 0.28);',
      '  border-radius: 10px; padding: 11px 14px; margin-bottom: 16px;',
      '}',
      '.reflect-outcome-goal-label {',
      '  font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;',
      '  color: #fbbf24; margin-bottom: 4px;',
      '}',
      '.reflect-outcome-goal-text {',
      '  font-size: 14px; line-height: 1.45; color: #fef3c7; white-space: pre-wrap; overflow-wrap: anywhere;',
      '}',
      '.reflect-outcome-field-label {',
      '  display: block; font-size: 12.5px; font-weight: 600; color: #e2e8f0; margin-bottom: 8px;',
      '}',
      '.reflect-outcome-choices {',
      '  display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 16px;',
      '}',
      '.reflect-outcome-choice {',
      '  border: 1px solid rgba(255, 255, 255, 0.16); border-radius: 9px;',
      '  background: rgba(255, 255, 255, 0.05); color: #e2e8f0;',
      '  padding: 9px 10px; font: inherit; font-size: 13px; font-weight: 600;',
      '  line-height: 1.2; text-transform: none; letter-spacing: normal;',
      '  cursor: pointer; transition: background 0.15s, border-color 0.15s, color 0.15s;',
      '}',
      '.reflect-outcome-choice:hover {',
      '  background: rgba(255, 255, 255, 0.11); border-color: rgba(255, 255, 255, 0.3);',
      '}',
      '.reflect-outcome-choice[aria-pressed="true"] {',
      '  background: rgba(251, 191, 36, 0.18); border-color: #fbbf24; color: #fde68a;',
      '}',
      '.reflect-outcome-input {',
      '  width: 100%; box-sizing: border-box;',
      '  background: rgba(255, 255, 255, 0.07); border: 1px solid rgba(255, 255, 255, 0.2);',
      '  border-radius: 10px; padding: 11px 13px; color: #ffffff;',
      '  font-family: inherit; font-size: 14px; line-height: 1.45;',
      '  outline: none; resize: none; min-height: 68px; max-height: 180px; overflow-y: auto;',
      '  transition: border-color 0.15s, background 0.15s;',
      '}',
      '.reflect-outcome-input::placeholder { color: rgba(203, 213, 225, 0.5); }',
      '.reflect-outcome-input:focus {',
      '  border-color: #fbbf24; background: rgba(255, 255, 255, 0.1);',
      '}',
      '.reflect-outcome-hint {',
      '  min-height: 18px; margin-top: 7px; font-size: 12px; color: #94a3b8;',
      '}',
      '.reflect-outcome-hint.reflect-outcome-hint-warn { color: #fca5a5; }',
      '.reflect-outcome-actions {',
      '  display: flex; align-items: center; justify-content: space-between; gap: 10px;',
      '  margin-top: 16px; flex-wrap: wrap;',
      '}',
      '.reflect-outcome-actions-right { display: flex; align-items: center; gap: 8px; margin-left: auto; }',
      '.reflect-outcome-btn {',
      '  border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 9px;',
      '  padding: 9px 14px; font: inherit; font-size: 13px; font-weight: 600;',
      '  line-height: 1.2; text-transform: none; letter-spacing: normal;',
      '  cursor: pointer; transition: background 0.15s, border-color 0.15s, color 0.15s;',
      '  background: transparent; color: #cbd5e1;',
      '}',
      '.reflect-outcome-btn:hover:not(:disabled) {',
      '  background: rgba(255, 255, 255, 0.09); color: #ffffff;',
      '}',
      '.reflect-outcome-btn:focus-visible, .reflect-outcome-choice:focus-visible {',
      '  outline: 2px solid #fbbf24; outline-offset: 2px;',
      '}',
      '.reflect-outcome-btn-leave {',
      '  border-color: rgba(248, 113, 113, 0.35); color: #fca5a5;',
      '  background: rgba(239, 68, 68, 0.08);',
      '}',
      '.reflect-outcome-btn-leave:hover:not(:disabled) {',
      '  background: rgba(239, 68, 68, 0.2); border-color: rgba(248, 113, 113, 0.65); color: #fecaca;',
      '}',
      '.reflect-outcome-btn-primary {',
      '  border-color: #f59e0b; background: #fbbf24; color: #111827;',
      '}',
      '.reflect-outcome-btn-primary:hover:not(:disabled) {',
      '  background: #f59e0b; border-color: #d97706; color: #111827;',
      '}'
    ].join('\n');

    (document.head || document.documentElement).appendChild(s);
  }

  function autoSizeTextarea(textarea) {
    textarea.style.height = 'auto';
    var nextHeight = Math.min(Math.max(textarea.scrollHeight, 68), 180);
    textarea.style.height = nextHeight + 'px';
  }

  function formatContextLine(title, subtitle) {
    var parts = [];
    if (title && String(title).trim()) parts.push(String(title).trim());
    if (subtitle && String(subtitle).trim()) parts.push(String(subtitle).trim());
    return parts.join(' \u00B7 ');
  }

  function formatOutcomeReflection(data) {
    var goal = data && data.goal ? String(data.goal).trim() : '';
    var outcomeKey = data && data.outcome ? String(data.outcome).trim().toLowerCase() : '';
    var outcomeLabel = OUTCOME_LABELS[outcomeKey] || '';
    var note = data && data.note ? String(data.note).trim() : '';

    if (!goal && !outcomeLabel) {
      return note;
    }

    var lines = [];
    if (goal) lines.push('Goal: ' + goal);
    if (outcomeLabel) lines.push('Outcome: ' + outcomeLabel);
    if (note) lines.push('Takeaway / Next: ' + note);
    return lines.join('\n');
  }

  function readIntentMap(callback) {
    try {
      if (chrome && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get([INTENT_STORAGE_KEY], function (result) {
          if (chrome.runtime && chrome.runtime.lastError) {
            callback({});
            return;
          }
          var map = result && result[INTENT_STORAGE_KEY];
          callback(map && typeof map === 'object' ? Object.assign({}, map) : {});
        });
        return;
      }
    } catch (e) { /* fall through */ }
    callback({});
  }

  function writeIntentMap(map, callback) {
    var entries = Object.keys(map).map(function (key) {
      return { key: key, value: map[key] };
    });
    if (entries.length > INTENT_MAX_ENTRIES) {
      entries.sort(function (a, b) {
        var ta = Date.parse((a.value && a.value.createdAt) || '') || 0;
        var tb = Date.parse((b.value && b.value.createdAt) || '') || 0;
        return tb - ta;
      });
      var trimmed = {};
      entries.slice(0, INTENT_MAX_ENTRIES).forEach(function (item) {
        trimmed[item.key] = item.value;
      });
      map = trimmed;
    }

    try {
      if (chrome && chrome.storage && chrome.storage.local) {
        var payload = {};
        payload[INTENT_STORAGE_KEY] = map;
        chrome.storage.local.set(payload, function () {
          if (chrome.runtime) void chrome.runtime.lastError;
          if (callback) callback();
        });
        return;
      }
    } catch (e) { /* ignore */ }
    if (callback) callback();
  }

  function isIntentActive(entry, nowMs) {
    if (!entry || !entry.goal || entry.status === 'completed') return false;
    var createdMs = Date.parse(entry.createdAt || '');
    if (Number.isNaN(createdMs)) return true;
    var now = typeof nowMs === 'number' ? nowMs : Date.now();
    return (now - createdMs) <= INTENT_ACTIVE_TTL_MS;
  }

  function getActiveIntent(url, callback) {
    if (!url) {
      callback(null);
      return;
    }
    readIntentMap(function (map) {
      var entry = map[url] || null;
      callback(isIntentActive(entry) ? entry : null);
    });
  }

  function saveIntent(url, entry, callback) {
    if (!url || !entry || !entry.goal) {
      if (callback) callback(null);
      return;
    }
    readIntentMap(function (map) {
      var record = Object.assign({
        url: url,
        status: 'active',
        createdAt: new Date().toISOString()
      }, entry);
      map[url] = record;
      writeIntentMap(map, function () {
        if (callback) callback(record);
      });
    });
  }

  function markIntentCompleted(url, callback) {
    if (!url) {
      if (callback) callback();
      return;
    }
    readIntentMap(function (map) {
      if (!map[url]) {
        if (callback) callback();
        return;
      }
      map[url] = Object.assign({}, map[url], {
        status: 'completed',
        completedAt: new Date().toISOString()
      });
      writeIntentMap(map, callback);
    });
  }

  function closeActiveModal(reason) {
    if (activeModalController) {
      activeModalController.close(reason || 'replaced');
    }
  }

  function mountModal(dialog, handlers) {
    injectStyles();
    closeActiveModal('replaced');

    var overlay = document.createElement('div');
    overlay.className = 'reflect-outcome-overlay';
    overlay.appendChild(dialog);

    var closed = false;
    function stopBubbleKey(e) {
      e.stopPropagation();
    }
    overlay.addEventListener('keydown', stopBubbleKey);
    overlay.addEventListener('keyup', stopBubbleKey);
    overlay.addEventListener('keypress', stopBubbleKey);

    function onDocumentKeyDown(e) {
      if (closed) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        if (handlers && handlers.onEscape) handlers.onEscape();
        else close('escape');
      }
    }
    document.addEventListener('keydown', onDocumentKeyDown, true);

    function close(reason) {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onDocumentKeyDown, true);
      if (overlay.parentNode) overlay.remove();
      if (activeModalController === controller) activeModalController = null;
      if (handlers && handlers.onClose) handlers.onClose(reason);
    }

    var mountRoot = document.fullscreenElement || document.body || document.documentElement;
    mountRoot.appendChild(overlay);

    var controller = {
      overlay: overlay,
      dialog: dialog,
      isClosed: function () { return closed; },
      close: close
    };
    activeModalController = controller;
    return controller;
  }

  function openIntentModal(options) {
    var opts = options || {};
    var dialog = document.createElement('div');
    dialog.className = 'reflect-outcome-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'reflect-outcome-intent-title');

    var eyebrow = document.createElement('div');
    eyebrow.className = 'reflect-outcome-eyebrow';
    eyebrow.textContent = opts.eyebrow || 'Reflect \u00B7 Before You Watch';

    var contextEl = document.createElement('div');
    contextEl.className = 'reflect-outcome-context';
    contextEl.textContent = formatContextLine(opts.contextTitle, opts.contextSubtitle);

    var title = document.createElement('h2');
    title.id = 'reflect-outcome-intent-title';
    title.className = 'reflect-outcome-title';
    title.textContent = opts.question || 'What are you trying to get out of this video?';

    var subtitle = document.createElement('p');
    subtitle.className = 'reflect-outcome-subtitle';
    subtitle.textContent = opts.subtitle || 'Name a concrete outcome before you start — or leave now and save the time.';

    var input = document.createElement('textarea');
    input.className = 'reflect-outcome-input';
    input.rows = 2;
    input.placeholder = opts.placeholder || 'e.g. Learn how X works, decide whether to try Y, or grab one tactic to apply...';

    var hint = document.createElement('div');
    hint.className = 'reflect-outcome-hint';
    hint.textContent = 'Enter to start \u00B7 Shift+Enter for newline \u00B7 Esc to skip';

    var actions = document.createElement('div');
    actions.className = 'reflect-outcome-actions';

    var leaveBtn = document.createElement('button');
    leaveBtn.type = 'button';
    leaveBtn.className = 'reflect-outcome-btn reflect-outcome-btn-leave';
    leaveBtn.textContent = opts.leaveLabel || 'Leave & close tab';

    var rightActions = document.createElement('div');
    rightActions.className = 'reflect-outcome-actions-right';

    var skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'reflect-outcome-btn';
    skipBtn.textContent = opts.skipLabel || 'Skip';

    var startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'reflect-outcome-btn reflect-outcome-btn-primary';
    startBtn.textContent = opts.submitLabel || 'Start watching';

    rightActions.appendChild(skipBtn);
    rightActions.appendChild(startBtn);
    actions.appendChild(leaveBtn);
    actions.appendChild(rightActions);

    dialog.appendChild(eyebrow);
    dialog.appendChild(contextEl);
    dialog.appendChild(title);
    dialog.appendChild(subtitle);
    dialog.appendChild(input);
    dialog.appendChild(hint);
    dialog.appendChild(actions);

    var settled = false;
    var controller = mountModal(dialog, {
      onEscape: function () {
        if (settled) return;
        settled = true;
        controller.close('skip');
        if (opts.onSkip) opts.onSkip();
      },
      onClose: function (reason) {
        if (opts.onCleanup) opts.onCleanup(reason);
      }
    });

    function submitGoal() {
      var goal = input.value.trim();
      if (!goal) {
        hint.textContent = 'Type a quick goal first, or click Skip / Leave.';
        hint.classList.add('reflect-outcome-hint-warn');
        input.focus();
        return;
      }
      if (settled) return;
      settled = true;
      controller.close('submit');
      if (opts.onSubmit) opts.onSubmit(goal);
    }

    input.addEventListener('input', function () {
      autoSizeTextarea(input);
      if (hint.classList.contains('reflect-outcome-hint-warn')) {
        hint.classList.remove('reflect-outcome-hint-warn');
        hint.textContent = 'Enter to start \u00B7 Shift+Enter for newline \u00B7 Esc to skip';
      }
    });

    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitGoal();
      }
    });

    startBtn.addEventListener('click', submitGoal);
    skipBtn.addEventListener('click', function () {
      if (settled) return;
      settled = true;
      controller.close('skip');
      if (opts.onSkip) opts.onSkip();
    });
    leaveBtn.addEventListener('click', function () {
      if (settled) return;
      settled = true;
      controller.close('leave');
      if (opts.onLeave) opts.onLeave();
    });

    setTimeout(function () {
      if (!controller.isClosed()) input.focus();
    }, 30);

    controller.updateContext = function (next) {
      if (controller.isClosed() || !next) return;
      contextEl.textContent = formatContextLine(next.title, next.subtitle);
    };
    return controller;
  }

  function openCheckInModal(options) {
    var opts = options || {};
    var goal = opts.goal ? String(opts.goal).trim() : '';
    var selectedOutcome = null;

    var dialog = document.createElement('div');
    dialog.className = 'reflect-outcome-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'reflect-outcome-checkin-title');

    var eyebrow = document.createElement('div');
    eyebrow.className = 'reflect-outcome-eyebrow';
    eyebrow.textContent = opts.eyebrow || (goal ? 'Reflect \u00B7 Check-In' : 'Reflect \u00B7 Wrap Up');

    var contextEl = document.createElement('div');
    contextEl.className = 'reflect-outcome-context';
    contextEl.textContent = formatContextLine(opts.contextTitle, opts.contextSubtitle);

    var title = document.createElement('h2');
    title.id = 'reflect-outcome-checkin-title';
    title.className = 'reflect-outcome-title reflect-outcome-title-spaced';
    title.textContent = goal
      ? (opts.questionWithGoal || 'Did you get what you wanted?')
      : (opts.questionWithoutGoal || 'What did you get out of this?');

    dialog.appendChild(eyebrow);
    dialog.appendChild(contextEl);
    dialog.appendChild(title);

    if (goal) {
      var goalCard = document.createElement('div');
      goalCard.className = 'reflect-outcome-goal-card';

      var goalLabel = document.createElement('div');
      goalLabel.className = 'reflect-outcome-goal-label';
      goalLabel.textContent = 'Your goal';

      var goalText = document.createElement('div');
      goalText.className = 'reflect-outcome-goal-text';
      goalText.textContent = goal;

      goalCard.appendChild(goalLabel);
      goalCard.appendChild(goalText);
      dialog.appendChild(goalCard);
    }

    var outcomeLabel = document.createElement('span');
    outcomeLabel.className = 'reflect-outcome-field-label';
    outcomeLabel.textContent = goal ? 'Outcome' : 'Was it worth your time? (optional)';

    var choices = document.createElement('div');
    choices.className = 'reflect-outcome-choices';
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', outcomeLabel.textContent);

    var choiceButtons = [];
    [
      { value: 'yes', label: 'Yes' },
      { value: 'partly', label: 'Partly' },
      { value: 'no', label: 'No' }
    ].forEach(function (item) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'reflect-outcome-choice';
      btn.dataset.outcome = item.value;
      btn.setAttribute('aria-pressed', 'false');
      btn.textContent = item.label;
      btn.addEventListener('click', function () {
        selectedOutcome = selectedOutcome === item.value ? null : item.value;
        choiceButtons.forEach(function (other) {
          other.setAttribute('aria-pressed', other.dataset.outcome === selectedOutcome ? 'true' : 'false');
        });
        input.focus();
      });
      choiceButtons.push(btn);
      choices.appendChild(btn);
    });

    var noteLabel = document.createElement('label');
    noteLabel.className = 'reflect-outcome-field-label';
    noteLabel.textContent = 'Takeaway & immediate next action';

    var input = document.createElement('textarea');
    input.className = 'reflect-outcome-input';
    input.rows = 2;
    input.placeholder = opts.placeholder || 'What are you taking away, and what will you do right after this?';

    var hint = document.createElement('div');
    hint.className = 'reflect-outcome-hint';
    hint.textContent = 'Enter to save \u00B7 Shift+Enter for newline \u00B7 Esc to dismiss';

    var actions = document.createElement('div');
    actions.className = 'reflect-outcome-actions';

    var dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'reflect-outcome-btn';
    dismissBtn.textContent = opts.dismissLabel || 'Dismiss';

    var rightActions = document.createElement('div');
    rightActions.className = 'reflect-outcome-actions-right';

    var saveCloseBtn = document.createElement('button');
    saveCloseBtn.type = 'button';
    saveCloseBtn.className = 'reflect-outcome-btn';
    saveCloseBtn.textContent = opts.saveAndCloseLabel || 'Save & close tab';

    var saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'reflect-outcome-btn reflect-outcome-btn-primary';
    saveBtn.textContent = opts.saveLabel || 'Save';

    rightActions.appendChild(saveCloseBtn);
    rightActions.appendChild(saveBtn);
    actions.appendChild(dismissBtn);
    actions.appendChild(rightActions);

    dialog.appendChild(outcomeLabel);
    dialog.appendChild(choices);
    dialog.appendChild(noteLabel);
    dialog.appendChild(input);
    dialog.appendChild(hint);
    dialog.appendChild(actions);

    var settled = false;
    var controller = mountModal(dialog, {
      onEscape: function () {
        if (settled) return;
        settled = true;
        controller.close('dismiss');
        if (opts.onDismiss) opts.onDismiss();
      },
      onClose: function (reason) {
        if (opts.onCleanup) opts.onCleanup(reason);
      }
    });

    function submitCheckIn(closeTabAfter) {
      var note = input.value.trim();
      if (!selectedOutcome && !note) {
        if (closeTabAfter) {
          if (settled) return;
          settled = true;
          controller.close('leave');
          if (opts.onLeave) opts.onLeave();
          return;
        }
        hint.textContent = 'Pick an outcome or jot a quick takeaway/next action, or click Dismiss.';
        hint.classList.add('reflect-outcome-hint-warn');
        input.focus();
        return;
      }

      if (settled) return;
      settled = true;
      var payload = {
        goal: goal,
        outcome: selectedOutcome,
        note: note,
        formatted: formatOutcomeReflection({
          goal: goal,
          outcome: selectedOutcome,
          note: note
        }),
        closeTab: !!closeTabAfter
      };
      controller.close('save');
      if (opts.onSave) opts.onSave(payload);
    }

    input.addEventListener('input', function () {
      autoSizeTextarea(input);
      if (hint.classList.contains('reflect-outcome-hint-warn')) {
        hint.classList.remove('reflect-outcome-hint-warn');
        hint.textContent = 'Enter to save \u00B7 Shift+Enter for newline \u00B7 Esc to dismiss';
      }
    });

    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitCheckIn(false);
      }
    });

    saveBtn.addEventListener('click', function () { submitCheckIn(false); });
    saveCloseBtn.addEventListener('click', function () { submitCheckIn(true); });
    dismissBtn.addEventListener('click', function () {
      if (settled) return;
      settled = true;
      controller.close('dismiss');
      if (opts.onDismiss) opts.onDismiss();
    });

    setTimeout(function () {
      if (!controller.isClosed()) input.focus();
    }, 30);

    return controller;
  }

  window.ReflectOutcomePrompt = {
    INTENT_STORAGE_KEY: INTENT_STORAGE_KEY,
    INTENT_ACTIVE_TTL_MS: INTENT_ACTIVE_TTL_MS,
    formatOutcomeReflection: formatOutcomeReflection,
    isIntentActive: isIntentActive,
    getActiveIntent: getActiveIntent,
    saveIntent: saveIntent,
    markIntentCompleted: markIntentCompleted,
    openIntentModal: openIntentModal,
    openCheckInModal: openCheckInModal,
    closeActiveModal: closeActiveModal
  };
})();
