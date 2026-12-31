const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const calmImages = require('../../calm-images.js');
const calmImagesScript = fs.readFileSync(path.join(__dirname, '..', '..', 'calm-images.js'), 'utf8');
const newtabHtml = fs.readFileSync(path.join(__dirname, '..', '..', 'newtab.html'), 'utf8');
const newtabScript = fs.readFileSync(path.join(__dirname, '..', '..', 'newtab.js'), 'utf8');
const settingsHtml = fs.readFileSync(path.join(__dirname, '..', '..', 'settings.html'), 'utf8');
const settingsScript = fs.readFileSync(path.join(__dirname, '..', '..', 'settings.js'), 'utf8');

function createChromeMock(initialStorage = {}) {
  const storage = Object.assign({}, initialStorage);
  const storageListeners = [];
  const sentMessages = [];
  let openedOptions = 0;

  const chrome = {
    runtime: {
      id: 'test-extension-id',
      lastError: null,
      openOptionsPage() {
        openedOptions += 1;
      },
      sendMessage(msg, cb) {
        sentMessages.push(msg);
        if (cb) cb({ ok: true, captures: [] });
      }
    },
    storage: {
      local: {
        get(keys, cb) {
          const out = {};
          const list = Array.isArray(keys) ? keys : [keys];
          list.forEach((k) => {
            if (Object.prototype.hasOwnProperty.call(storage, k)) {
              out[k] = storage[k];
            }
          });
          cb(out);
        },
        set(items, cb) {
          const changes = {};
          Object.keys(items).forEach((key) => {
            changes[key] = { oldValue: storage[key], newValue: items[key] };
            storage[key] = items[key];
          });
          if (cb) cb();
          storageListeners.forEach((fn) => fn(changes, 'local'));
        }
      },
      onChanged: {
        addListener(fn) {
          storageListeners.push(fn);
        }
      }
    }
  };

  return {
    chrome,
    storage,
    storageListeners,
    sentMessages,
    getOpenedOptions: () => openedOptions
  };
}

function flushAsync() {
  return new Promise((resolve) => setTimeout(resolve, 25));
}

function bootNewtab(t, initialStorage = {}, fetchImpl = null) {
  const strippedHtml = newtabHtml
    .replace(/<script[^>]*><\/script>/g, '')
    .replace(/<link[^>]*>/g, '');
  const dom = new JSDOM(strippedHtml, {
    url: 'chrome-extension://test-extension-id/newtab.html',
    runScripts: 'outside-only'
  });
  if (t && t.after) t.after(() => dom.window.close());

  const mock = createChromeMock(initialStorage);
  dom.window.chrome = mock.chrome;
  dom.window.fetch = fetchImpl || (() => Promise.reject(new Error('Unexpected fetch')));
  dom.window.eval(calmImagesScript);
  dom.window.eval(newtabScript);
  return { dom, ...mock };
}

function bootSettings(t, initialStorage = {}) {
  const strippedHtml = settingsHtml.replace(/<script[^>]*><\/script>/g, '');
  const dom = new JSDOM(strippedHtml, {
    url: 'chrome-extension://test-extension-id/settings.html',
    runScripts: 'outside-only'
  });
  if (t && t.after) t.after(() => dom.window.close());

  const mock = createChromeMock(initialStorage);
  dom.window.chrome = mock.chrome;
  dom.window.eval(calmImagesScript);
  dom.window.eval(settingsScript);
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  return { dom, ...mock };
}

test('parseCalmKeywords trims, splits on commas/semicolons/newlines, and deduplicates case-insensitively', () => {
  assert.deepEqual(
    calmImages.parseCalmKeywords('  kyoto temple , ocean waves; Kyoto Temple\nminimalist   architecture , '),
    ['kyoto temple', 'ocean waves', 'minimalist architecture']
  );
  assert.deepEqual(calmImages.parseCalmKeywords('   , ; \n '), []);
  assert.equal(
    calmImages.formatCalmKeywords('forest,  Forest , mountain lake'),
    'forest, mountain lake'
  );
  assert.equal(
    calmImages.getCalmKeywordsSignature('Kyoto, Ocean'),
    'kyoto|ocean'
  );
});

test('buildQueryPlan returns default query when empty and avoids repeating lastKeyword first', () => {
  assert.deepEqual(calmImages.buildQueryPlan([], ''), [calmImages.DEFAULT_CALM_QUERY]);
  assert.deepEqual(calmImages.buildQueryPlan(['kyoto'], 'kyoto'), ['kyoto']);

  // Deterministic rng = 0.99 leaves order unchanged during Fisher-Yates, so 'kyoto' would be first
  const plan = calmImages.buildQueryPlan(['kyoto', 'ocean', 'alps'], 'Kyoto', () => 0.99);
  assert.notEqual(plan[0].toLowerCase(), 'kyoto');
  assert.equal(plan.length, 3);
  assert.ok(plan.includes('kyoto'));
});

test('pickFallbackPhoto filters built-in roster by matching keywords and flags unmatched custom topics', () => {
  const oceanResult = calmImages.pickFallbackPhoto([], ['ocean'], () => 0);
  assert.equal(oceanResult.fallbackUnmatched, false);
  assert.equal(oceanResult.matchedKeyword, 'ocean');
  assert.ok(['fallback-ocean-horizon', 'fallback-soft-coast'].includes(oceanResult.photo.id));

  // Avoids recently seen ocean photo when another matching photo exists
  const secondOcean = calmImages.pickFallbackPhoto([oceanResult.photo.id], ['ocean'], () => 0);
  assert.notEqual(secondOcean.photo.id, oceanResult.photo.id);
  assert.ok(['fallback-ocean-horizon', 'fallback-soft-coast'].includes(secondOcean.photo.id));

  // Unmatched custom topic falls back gracefully and sets fallbackUnmatched flag
  const unmatched = calmImages.pickFallbackPhoto([], ['brutalist concrete'], () => 0);
  assert.equal(unmatched.fallbackUnmatched, true);
  assert.equal(unmatched.matchedKeyword, '');
  assert.ok(unmatched.photo && unmatched.photo.id);
});

test('newtab fetches Unsplash using custom keyword roster and falls through on 404 keyword', async (t) => {
  const requestedQueries = [];
  const fetchMock = async (url) => {
    const parsed = new URL(url);
    if (parsed.pathname === '/photos/random') {
      const q = parsed.searchParams.get('query');
      requestedQueries.push(q);
      if (q === 'rare-empty-topic') {
        return { ok: false, status: 404, json: async () => ({ errors: ['No photos found'] }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'unsplash-kyoto-1',
          description: 'Quiet Kyoto temple street',
          color: '#223344',
          urls: { regular: 'https://images.unsplash.com/photo-kyoto-1' },
          user: { name: 'Hana Sato', links: { html: 'https://unsplash.com/@hana' } },
          links: { html: 'https://unsplash.com/photos/kyoto-1', download_location: '' }
        })
      };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };

  const { dom, storage } = bootNewtab(
    t,
    {
      unsplashAccessKey: 'test-key',
      calmImageKeywords: 'rare-empty-topic, kyoto temple'
    },
    fetchMock
  );

  await flushAsync();

  assert.ok(requestedQueries.includes('kyoto temple'));
  assert.equal(storage.reflect_newtab_calm_image.photo.id, 'unsplash-kyoto-1');
  assert.equal(storage.reflect_newtab_calm_image.matchedKeyword, 'kyoto temple');
  assert.equal(storage.reflect_newtab_calm_image.keywordsSignature, 'rare-empty-topic|kyoto temple');
  assert.equal(storage.reflect_newtab_calm_last_keyword, 'kyoto temple');
  assert.match(dom.window.document.getElementById('calm-image').src, /photo-kyoto-1/);
  assert.equal(dom.window.document.getElementById('calm-keywords-count').textContent, '2');
});

test('newtab invalidates same-day cached photo when calmImageKeywords changed', async (t) => {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const requestedQueries = [];

  const fetchMock = async (url) => {
    const parsed = new URL(url);
    requestedQueries.push(parsed.searchParams.get('query'));
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: 'unsplash-desert-1',
        description: 'Golden sand dunes',
        color: '#886644',
        urls: { regular: 'https://images.unsplash.com/photo-desert-1' },
        user: { name: 'Sam', links: { html: 'https://unsplash.com/@sam' } },
        links: { html: 'https://unsplash.com/photos/desert-1', download_location: '' }
      })
    };
  };

  const { storage } = bootNewtab(
    t,
    {
      unsplashAccessKey: 'test-key',
      calmImageKeywords: 'desert dunes',
      reflect_newtab_calm_image: {
        date: today,
        keywordsSignature: 'ocean',
        photo: {
          id: 'old-ocean-photo',
          description: 'Old ocean',
          urls: { regular: 'https://images.unsplash.com/photo-old-ocean' }
        }
      }
    },
    fetchMock
  );

  await flushAsync();

  assert.deepEqual(requestedQueries, ['desert dunes']);
  assert.equal(storage.reflect_newtab_calm_image.photo.id, 'unsplash-desert-1');
});

test('newtab popover saves keywords, removes chips without closing, and refresh button fetches next photo', async (t) => {
  let counter = 0;
  const requestedQueries = [];

  const fetchMock = async (url) => {
    const parsed = new URL(url);
    const q = parsed.searchParams.get('query');
    requestedQueries.push(q);
    counter += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: `photo-${counter}`,
        description: `Photo for ${q}`,
        color: '#112233',
        urls: { regular: `https://images.unsplash.com/photo-${counter}` },
        user: { name: 'Photographer', links: { html: 'https://unsplash.com/@p' } },
        links: { html: `https://unsplash.com/photos/${counter}`, download_location: '' }
      })
    };
  };

  const { dom, storage } = bootNewtab(
    t,
    { unsplashAccessKey: 'test-key' },
    fetchMock
  );
  await flushAsync();

  const doc = dom.window.document;
  const controls = doc.getElementById('calm-controls');
  const toggleBtn = doc.getElementById('calm-keywords-btn');
  const input = doc.getElementById('calm-keywords-input');
  const form = doc.getElementById('calm-keywords-form');
  const refreshBtn = doc.getElementById('calm-refresh-btn');

  toggleBtn.click();
  assert.equal(controls.classList.contains('open'), true);

  input.value = 'kyoto, snowy alps';
  form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  await flushAsync();

  assert.equal(storage.calmImageKeywords, 'kyoto, snowy alps');
  assert.equal(doc.querySelectorAll('.calm-keyword-chip').length, 2);
  assert.equal(doc.getElementById('calm-keywords-count').textContent, '2');

  // Remove the first chip and verify popover stays open and roster updates
  doc.querySelector('.calm-keyword-chip-remove').click();
  await flushAsync();

  assert.equal(controls.classList.contains('open'), true);
  assert.equal(storage.calmImageKeywords, 'snowy alps');
  assert.equal(doc.querySelectorAll('.calm-keyword-chip').length, 1);

  // Clicking refresh fetches another photo with the active keyword
  const prevPhotoId = storage.reflect_newtab_calm_image.photo.id;
  refreshBtn.click();
  await flushAsync();

  assert.notEqual(storage.reflect_newtab_calm_image.photo.id, prevPhotoId);
  assert.equal(requestedQueries[requestedQueries.length - 1], 'snowy alps');
});

test('settings page loads and saves calmImageKeywords and clears cached home image on change', (t) => {
  const { dom, storage } = bootSettings(t, {
    calmImageKeywords: 'forest, lake',
    unsplashAccessKey: 'abc',
    reflect_newtab_calm_image: { date: '2026-12-31', photo: { id: 'cached-1' } }
  });

  const doc = dom.window.document;
  const input = doc.getElementById('calmImageKeywords');
  assert.equal(input.value, 'forest, lake');

  input.value = 'tokyo rain, minimalist architecture, Tokyo Rain';
  doc.getElementById('saveBtn').click();

  assert.equal(storage.calmImageKeywords, 'tokyo rain, minimalist architecture');
  assert.equal(storage.reflect_newtab_calm_image, null);
});
