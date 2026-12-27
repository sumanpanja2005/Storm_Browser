const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const {
  isAllowedWebUrl,
  resolveNavigationInput,
  buildWebSearchUrl,
  isValidSearchEngine,
  normalizeSearchEngine,
} = require('../electron/urlResolver');
const { SearchService } = require('../electron/searchService');

// Load tabManager pure helpers without requiring the Electron runtime binary
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') {
    return {
      WebContentsView: class {},
      Menu: { buildFromTemplate: () => ({ popup: () => {} }) },
      clipboard: { writeText: () => {} },
      session: { fromPartition: () => ({}) },
    };
  }
  return originalLoad.apply(this, arguments);
};
const { classifyLoadError, getNextZoomFactor } = require('../electron/tabManager');
Module._load = originalLoad;

test('urlResolver allows only http/https URLs', () => {
  assert.equal(isAllowedWebUrl('https://example.com'), true);
  assert.equal(isAllowedWebUrl('http://localhost:5173/test'), true);
  assert.equal(isAllowedWebUrl('javascript:alert(1)'), false);
  assert.equal(isAllowedWebUrl('file:///C:/Windows/System32'), false);
  assert.equal(isAllowedWebUrl('data:text/html,hi'), false);
});

test('resolveNavigationInput distinguishes URLs, blocked schemes, and search queries', () => {
  const direct = resolveNavigationInput('github.com');
  assert.equal(direct.ok, true);
  assert.equal(direct.kind, 'url');
  assert.equal(direct.url, 'https://github.com/');

  const localhost = resolveNavigationInput('localhost:3000/app');
  assert.equal(localhost.ok, true);
  assert.equal(localhost.kind, 'url');
  assert.equal(localhost.url, 'http://localhost:3000/app');

  const blocked = resolveNavigationInput('javascript:void(0)');
  assert.equal(blocked.ok, false);

  const searchDdg = resolveNavigationInput('storm browser', 'duckduckgo');
  assert.equal(searchDdg.ok, true);
  assert.equal(searchDdg.kind, 'search');
  assert.equal(searchDdg.url, 'https://duckduckgo.com/?q=storm%20browser');

  const searchBrave = resolveNavigationInput('electron tabs', 'brave');
  assert.equal(searchBrave.url, 'https://search.brave.com/search?q=electron%20tabs');

  const searchHome = resolveNavigationInput('storm://home');
  assert.deepEqual(searchHome, { ok: true, kind: 'home' });
});

test('buildWebSearchUrl handles Google, DuckDuckGo, and Brave across categories', () => {
  assert.equal(
    buildWebSearchUrl('cats', 'all', 'google'),
    'https://www.google.com/search?q=cats'
  );
  assert.equal(
    buildWebSearchUrl('cats', 'images', 'duckduckgo'),
    'https://duckduckgo.com/?q=cats&iax=images&ia=images'
  );
  assert.equal(
    buildWebSearchUrl('cats', 'news', 'brave'),
    'https://search.brave.com/news?q=cats'
  );
  assert.equal(isValidSearchEngine('duckduckgo'), true);
  assert.equal(isValidSearchEngine('invalid-engine'), false);
  assert.equal(normalizeSearchEngine('invalid-engine'), 'google');
});

test('SearchService falls back cleanly to browser search in production without API keys', async () => {
  const prevSerper = process.env.STORM_SERPER_API_KEY;
  const prevBrave = process.env.STORM_BRAVE_API_KEY;
  const prevGoogleKey = process.env.STORM_GOOGLE_API_KEY;
  const prevGoogleCx = process.env.STORM_GOOGLE_CSE_ID;
  delete process.env.STORM_SERPER_API_KEY;
  delete process.env.STORM_BRAVE_API_KEY;
  delete process.env.STORM_GOOGLE_API_KEY;
  delete process.env.STORM_GOOGLE_CSE_ID;

  try {
    const prodService = new SearchService({ isDev: false, defaultSearchEngine: 'duckduckgo' });
    assert.equal(prodService.hasConfiguredProvider(), false);
    const prodResult = await prodService.search({ query: 'hello world', category: 'all' });
    assert.equal(prodResult.ok, false);
    assert.equal(prodResult.shouldFallbackToWeb, true);
    assert.equal(prodResult.error, null);
    assert.equal(prodResult.fallbackSearchUrl, 'https://duckduckgo.com/?q=hello%20world');

    const devService = new SearchService({ isDev: true, defaultSearchEngine: 'brave' });
    const devResult = await devService.search({ query: 'hello world', category: 'all' });
    assert.equal(devResult.ok, true);
    assert.equal(devResult.provider.isMock, true);
    assert.ok(devResult.results.length > 0);
  } finally {
    if (prevSerper !== undefined) process.env.STORM_SERPER_API_KEY = prevSerper;
    if (prevBrave !== undefined) process.env.STORM_BRAVE_API_KEY = prevBrave;
    if (prevGoogleKey !== undefined) process.env.STORM_GOOGLE_API_KEY = prevGoogleKey;
    if (prevGoogleCx !== undefined) process.env.STORM_GOOGLE_CSE_ID = prevGoogleCx;
  }
});

test('classifyLoadError produces friendly non-internal messages', () => {
  const offline = classifyLoadError(-106, 'https://example.com');
  assert.equal(offline.errorKind, 'offline');
  assert.match(offline.errorTitle, /No internet/i);

  const dns = classifyLoadError(-105, 'https://nonexistent.invalid');
  assert.equal(dns.errorKind, 'dns');

  const invalid = classifyLoadError(-300, 'bad://url');
  assert.equal(invalid.errorKind, 'invalid-url');

  const ssl = classifyLoadError(-202, 'https://expired.badssl.com');
  assert.equal(ssl.errorKind, 'ssl');

  const timeout = classifyLoadError(-118, 'https://slow.example');
  assert.equal(timeout.errorKind, 'timeout');

  const generic = classifyLoadError(-999, 'https://example.com');
  assert.equal(generic.errorKind, 'generic');
});

test('getNextZoomFactor steps in, out, resets, and clamps bounds', () => {
  assert.equal(getNextZoomFactor(1.0, 1), 1.1);
  assert.equal(getNextZoomFactor(1.0, -1), 0.9);
  assert.equal(getNextZoomFactor(1.5, 0), 1.0);
  assert.equal(getNextZoomFactor(3.0, 1), 3.0);
  assert.equal(getNextZoomFactor(0.5, -1), 0.5);
});

test('TabManager handles tab switching, closing, zoom, find, and production search fallback', async () => {
  const events = [];
  const loadCalls = [];
  const zoomCalls = [];
  const findCalls = [];

  class FakeWebContents {
    constructor() {
      this.listeners = new Map();
      this.destroyed = false;
      this.zoom = 1;
      this.navigationHistory = { getActiveIndex: () => 0, goToIndex: () => {} };
    }
    on(name, fn) {
      if (!this.listeners.has(name)) this.listeners.set(name, []);
      this.listeners.get(name).push(fn);
    }
    removeListener(name, fn) {
      const list = this.listeners.get(name) || [];
      this.listeners.set(name, list.filter((item) => item !== fn));
    }
    setWindowOpenHandler() {}
    isDestroyed() { return this.destroyed; }
    isLoading() { return false; }
    stop() {}
    getURL() { return loadCalls[loadCalls.length - 1] || ''; }
    getTitle() { return 'Example Page'; }
    setZoomFactor(factor) { this.zoom = factor; zoomCalls.push(factor); }
    loadURL(url) { loadCalls.push(url); return Promise.resolve(); }
    findInPage(query, opts) { findCalls.push({ query, opts }); }
    stopFindInPage() { findCalls.push({ stopped: true }); }
    close() { this.destroyed = true; }
  }

  const orig = Module._load;
  Module._load = function patched(request, parent, isMain) {
    if (request === 'electron') {
      return {
        WebContentsView: class {
          constructor() { this.webContents = new FakeWebContents(); }
          setBackgroundColor() {}
          setVisible() {}
          setBounds() {}
        },
        Menu: { buildFromTemplate: (t) => ({ template: t, popup: () => {} }) },
        clipboard: { writeText: () => {} },
        session: {
          fromPartition: () => ({
            setPermissionRequestHandler: () => {},
            setPermissionCheckHandler: () => {},
          }),
        },
      };
    }
    return orig.apply(this, arguments);
  };

  delete require.cache[require.resolve('../electron/tabManager')];
  const { TabManager } = require('../electron/tabManager');
  Module._load = orig;

  const fakeWindow = {
    isDestroyed: () => false,
    getContentSize: () => [1280, 800],
    contentView: { addChildView: () => {}, removeChildView: () => {} },
  };
  const prodSearch = new SearchService({ isDev: false, defaultSearchEngine: 'google' });
  const tm = new TabManager(fakeWindow, prodSearch, (state) => events.push(state), {
    isDev: false,
    defaultSearchEngine: 'brave',
  });

  // Tab creation & relative switching
  const t1 = tm.getActiveTab();
  const t2 = tm.createTab({ activate: true });
  assert.equal(tm.getAllTabs().length, 2);
  assert.equal(tm.getActiveTab().id, t2.id);

  tm.switchRelativeTab(1);
  assert.equal(tm.getActiveTab().id, t1.id);
  tm.switchRelativeTab(-1);
  assert.equal(tm.getActiveTab().id, t2.id);

  // Production search without API keys opens Brave directly in Chromium view
  const prevKeys = {
    serper: process.env.STORM_SERPER_API_KEY,
    brave: process.env.STORM_BRAVE_API_KEY,
    gkey: process.env.STORM_GOOGLE_API_KEY,
    gcx: process.env.STORM_GOOGLE_CSE_ID,
  };
  delete process.env.STORM_SERPER_API_KEY;
  delete process.env.STORM_BRAVE_API_KEY;
  delete process.env.STORM_GOOGLE_API_KEY;
  delete process.env.STORM_GOOGLE_CSE_ID;
  try {
    const res = await tm.navigateTab('electron browser');
    assert.equal(res.ok, true);
    assert.equal(res.mode, 'web');
    assert.equal(res.url, 'https://search.brave.com/search?q=electron%20browser');
    assert.equal(loadCalls[loadCalls.length - 1], 'https://search.brave.com/search?q=electron%20browser');
  } finally {
    if (prevKeys.serper !== undefined) process.env.STORM_SERPER_API_KEY = prevKeys.serper;
    if (prevKeys.brave !== undefined) process.env.STORM_BRAVE_API_KEY = prevKeys.brave;
    if (prevKeys.gkey !== undefined) process.env.STORM_GOOGLE_API_KEY = prevKeys.gkey;
    if (prevKeys.gcx !== undefined) process.env.STORM_GOOGLE_CSE_ID = prevKeys.gcx;
  }

  // Per-tab zoom & find-in-page
  assert.equal(tm.zoomIn().zoomFactor, 1.1);
  assert.equal(tm.zoomOut().zoomFactor, 1.0);
  assert.equal(tm.zoomIn().zoomFactor, 1.1);
  assert.equal(tm.resetZoom().zoomFactor, 1.0);
  assert.ok(zoomCalls.includes(1.1));

  const findRes = tm.findInPage('storm', { forward: true, findNext: false });
  assert.equal(findRes.ok, true);
  assert.equal(findCalls[0].query, 'storm');
  tm.stopFindInPage(false);
  assert.equal(findCalls[1].stopped, true);

  // Closing active tab selects remaining tab; closing last tab creates a fresh home tab
  tm.closeTab(t2.id);
  assert.equal(tm.getActiveTab().id, t1.id);
  tm.closeTab(t1.id);
  assert.equal(tm.getAllTabs().length, 1);
  assert.equal(tm.getActiveTab().isHome, true);
  assert.ok(events.length > 0);
  tm.destroyAll();
});
