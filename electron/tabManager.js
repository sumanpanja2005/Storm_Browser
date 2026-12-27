const { WebContentsView, Menu, clipboard, session } = require('electron');
const {
  isAllowedWebUrl,
  resolveNavigationInput,
  buildWebSearchUrl,
  DEFAULT_SEARCH_ENGINE,
  normalizeSearchEngine,
} = require('./urlResolver');

const BROWSER_PARTITION = 'persist:storm-browser';
const MIN_CHROME_TOP_OFFSET = 132; // TitleBar (44) + TabBar (40) + NavigationToolbar (48)
const VIEW_BACKGROUND_COLOR = '#060b18';
const ZOOM_STEPS = Object.freeze([0.5, 0.67, 0.75, 0.8, 0.9, 1.0, 1.1, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0]);

const OFFLINE_ERROR_CODES = new Set([-106, -109, -21]); // INTERNET_DISCONNECTED, ADDRESS_UNREACHABLE, NETWORK_CHANGED
const DNS_ERROR_CODES = new Set([-105, -137]); // NAME_NOT_RESOLVED, NAME_RESOLUTION_FAILED
const TIMEOUT_ERROR_CODES = new Set([-7, -118, -324]); // TIMED_OUT, CONNECTION_TIMED_OUT, EMPTY_RESPONSE
const CONNECTION_ERROR_CODES = new Set([-100, -101, -102, -104, -108]); // CLOSED, RESET, REFUSED, FAILED, INVALID_ADDRESS
const INVALID_URL_ERROR_CODES = new Set([-300, -301, -302]); // INVALID_URL, DISALLOWED_URL_SCHEME, UNKNOWN_URL_SCHEME

/**
 * Translate raw Chromium load error codes into safe, user-friendly metadata without exposing internals.
 */
function classifyLoadError(errorCode, url) {
  const code = Number.isFinite(errorCode) ? errorCode : -1;

  if (OFFLINE_ERROR_CODES.has(code)) {
    return {
      errorCode: code,
      errorKind: 'offline',
      errorTitle: 'No internet connection',
      errorDescription: 'Your device appears to be offline. Check your connection and try again.',
      url: url || '',
    };
  }

  if (DNS_ERROR_CODES.has(code)) {
    return {
      errorCode: code,
      errorKind: 'dns',
      errorTitle: 'Website address could not be found',
      errorDescription: 'Check for typos in the address, or verify your internet connection.',
      url: url || '',
    };
  }

  if (INVALID_URL_ERROR_CODES.has(code)) {
    return {
      errorCode: code,
      errorKind: 'invalid-url',
      errorTitle: 'Invalid website address',
      errorDescription: 'STORM could not open that address. Enter a valid HTTP or HTTPS URL.',
      url: url || '',
    };
  }

  if (TIMEOUT_ERROR_CODES.has(code)) {
    return {
      errorCode: code,
      errorKind: 'timeout',
      errorTitle: 'Connection timed out',
      errorDescription: 'The website took too long to respond. Please try again in a moment.',
      url: url || '',
    };
  }

  if (code <= -200 && code >= -299) {
    return {
      errorCode: code,
      errorKind: 'ssl',
      errorTitle: 'Connection is not secure',
      errorDescription: 'STORM could not establish a verified encrypted connection to this site.',
      url: url || '',
    };
  }

  if (CONNECTION_ERROR_CODES.has(code)) {
    return {
      errorCode: code,
      errorKind: 'connection',
      errorTitle: 'Unable to connect to this site',
      errorDescription: 'The server refused or closed the connection unexpectedly.',
      url: url || '',
    };
  }

  return {
    errorCode: code,
    errorKind: 'generic',
    errorTitle: "This site can't be reached",
    errorDescription: 'STORM could not load this page. Check the address or try again.',
    url: url || '',
  };
}

function getNextZoomFactor(currentFactor, direction) {
  const safeCurrent = Number.isFinite(currentFactor) ? currentFactor : 1.0;
  if (direction === 0) return 1.0;

  if (direction > 0) {
    const next = ZOOM_STEPS.find((step) => step > safeCurrent + 0.001);
    return next ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
  }

  for (let i = ZOOM_STEPS.length - 1; i >= 0; i -= 1) {
    if (ZOOM_STEPS[i] < safeCurrent - 0.001) {
      return ZOOM_STEPS[i];
    }
  }
  return ZOOM_STEPS[0];
}

function isSafeFaviconUrl(faviconUrl) {
  if (typeof faviconUrl !== 'string' || !faviconUrl) {
    return false;
  }
  if (faviconUrl.startsWith('data:image/')) {
    return true;
  }
  return isAllowedWebUrl(faviconUrl);
}

class TabManager {
  /**
   * @param {import('electron').BrowserWindow} mainWindow
   * @param {import('./searchService').SearchService} searchService
   * @param {(state: { tabs: Array<object>, activeTabId: string | null }) => void} onStateChanged
   * @param {{
   *   isDev?: boolean,
   *   defaultSearchEngine?: string,
   *   onShortcutInput?: (input: import('electron').Input, event: import('electron').Event) => boolean,
   * }} [options]
   */
  constructor(mainWindow, searchService, onStateChanged, options = {}) {
    this.mainWindow = mainWindow;
    this.searchService = searchService;
    this.onStateChanged = onStateChanged;
    this.isDev = Boolean(options.isDev);
    this.defaultSearchEngine = normalizeSearchEngine(options.defaultSearchEngine || DEFAULT_SEARCH_ENGINE);
    this.onShortcutInput = typeof options.onShortcutInput === 'function' ? options.onShortcutInput : null;
    /** @type {Array<object>} */
    this.tabs = [];
    /** @type {string | null} */
    this.activeTabId = null;
    this.nextTabNumber = 1;
    this.viewsSuppressed = false;
    this.viewBounds = { x: 0, y: MIN_CHROME_TOP_OFFSET, width: 0, height: 0 };

    this.browserSession = this.#configureBrowserSession();
    this.createTab({ activate: true });
  }

  setDefaultSearchEngine(engineId) {
    this.defaultSearchEngine = normalizeSearchEngine(engineId);
    if (this.searchService && typeof this.searchService.setDefaultSearchEngine === 'function') {
      this.searchService.setDefaultSearchEngine(this.defaultSearchEngine);
    }
    return this.defaultSearchEngine;
  }

  getDefaultSearchEngine() {
    return this.defaultSearchEngine;
  }

  #configureBrowserSession() {
    const browserSession = session.fromPartition(BROWSER_PARTITION);

    // Restrictive permission policy for remote websites
    browserSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
      callback(false);
    });
    browserSession.setPermissionCheckHandler(() => false);

    return browserSession;
  }

  #createViewForTab(tabId) {
    const view = new WebContentsView({
      webPreferences: {
        session: this.browserSession,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false,
        webviewTag: false,
        // Never attach the privileged application preload script to remote web pages
      },
    });

    view.setBackgroundColor(VIEW_BACKGROUND_COLOR);
    view.setVisible(false);
    this.mainWindow.contentView.addChildView(view);

    const wc = view.webContents;

    // Handle external/new-window requests deliberately in a new STORM tab if safe
    wc.setWindowOpenHandler(({ url }) => {
      if (isAllowedWebUrl(url)) {
        this.createTab({ url, activate: true });
      }
      return { action: 'deny' };
    });

    const onWillNavigate = (event, navigationUrl) => {
      if (!isAllowedWebUrl(navigationUrl)) {
        event.preventDefault();
      }
    };

    const onWillRedirect = (event, redirectUrl) => {
      if (!isAllowedWebUrl(redirectUrl)) {
        event.preventDefault();
      }
    };

    const onWillAttachWebview = (event) => {
      event.preventDefault();
    };

    wc.on('will-navigate', onWillNavigate);
    wc.on('will-redirect', onWillRedirect);
    wc.on('will-attach-webview', onWillAttachWebview);

    const syncTimelineFromWebCommit = (navUrl) => {
      const tab = this.#findTab(tabId);
      if (!tab || wc.isDestroyed()) return;
      if (!navUrl || !isAllowedWebUrl(navUrl)) return;

      const activeWebIndex = wc.navigationHistory.getActiveIndex();
      const currentEntry = tab.timeline[tab.timelineIndex];

      if (tab.isRestoringTimeline) {
        tab.isRestoringTimeline = false;
        if (currentEntry && currentEntry.kind === 'web') {
          currentEntry.url = navUrl;
          currentEntry.webIndex = activeWebIndex;
        }
      } else if (tab.pageMode !== 'web') {
        return;
      } else if (tab.awaitingInitialWebCommit) {
        tab.awaitingInitialWebCommit = false;
        if (currentEntry && currentEntry.kind === 'web') {
          currentEntry.url = navUrl;
          currentEntry.webIndex = activeWebIndex;
        }
      } else if (
        currentEntry &&
        currentEntry.kind === 'web' &&
        currentEntry.webIndex !== activeWebIndex
      ) {
        // User navigated via a link or redirect inside the webpage
        tab.timeline = tab.timeline.slice(0, tab.timelineIndex + 1);
        tab.timeline.push({ kind: 'web', url: navUrl, webIndex: activeWebIndex });
        tab.timelineIndex = tab.timeline.length - 1;
      } else if (currentEntry && currentEntry.kind === 'web') {
        currentEntry.url = navUrl;
      }

      tab.url = navUrl;
      tab.isHome = false;
      tab.canGoBack = tab.timelineIndex > 0;
      tab.canGoForward = tab.timelineIndex < tab.timeline.length - 1;

      this.#syncVisibilityAndBounds();
      this.#emitState();
    };

    const onStartLoading = () => {
      const tab = this.#findTab(tabId);
      if (!tab || tab.pageMode !== 'web') return;
      tab.isLoading = true;
      tab.loadError = null;
      this.#emitState();
    };

    const onStopLoading = () => {
      const tab = this.#findTab(tabId);
      if (!tab || tab.pageMode !== 'web' || wc.isDestroyed()) return;
      tab.isLoading = false;
      tab.isRestoringTimeline = false;
      const currentUrl = wc.getURL();
      if (currentUrl && isAllowedWebUrl(currentUrl)) {
        tab.url = currentUrl;
      }
      if (!tab.loadError && (!tab.title || tab.title === 'New Tab' || tab.title === 'STORM Home')) {
        const pageTitle = wc.getTitle();
        if (pageTitle) {
          tab.title = pageTitle;
        }
      }
      tab.canGoBack = tab.timelineIndex > 0;
      tab.canGoForward = tab.timelineIndex < tab.timeline.length - 1;
      this.#emitState();
    };

    const onDidNavigate = (_event, url) => {
      syncTimelineFromWebCommit(url);
    };

    const onDidNavigateInPage = (_event, url, isMainFrame) => {
      if (isMainFrame) {
        syncTimelineFromWebCommit(url);
      }
    };

    const onTitleUpdated = (_event, title) => {
      const tab = this.#findTab(tabId);
      if (!tab || tab.pageMode !== 'web' || tab.loadError) return;
      if (typeof title === 'string' && title.trim()) {
        tab.title = title.trim();
        const currentEntry = tab.timeline[tab.timelineIndex];
        if (currentEntry && currentEntry.kind === 'web') {
          currentEntry.title = tab.title;
        }
        this.#emitState();
      }
    };

    const onFaviconUpdated = (_event, favicons) => {
      const tab = this.#findTab(tabId);
      if (!tab || tab.pageMode !== 'web' || !Array.isArray(favicons)) return;
      const validFavicon = favicons.find(isSafeFaviconUrl) || '';
      if (tab.favicon !== validFavicon) {
        tab.favicon = validFavicon;
        const currentEntry = tab.timeline[tab.timelineIndex];
        if (currentEntry && currentEntry.kind === 'web') {
          currentEntry.favicon = validFavicon;
        }
        this.#emitState();
      }
    };

    const onBeforeInputEvent = (event, input) => {
      if (this.onShortcutInput) {
        this.onShortcutInput(input, event);
      }
    };

    const onFoundInPage = (_event, result) => {
      const tab = this.#findTab(tabId);
      if (!tab || tab.pageMode !== 'web') return;
      const matches = Number.isFinite(result?.matches) ? result.matches : 0;
      const activeMatchOrdinal = Number.isFinite(result?.activeMatchOrdinal)
        ? result.activeMatchOrdinal
        : 0;
      tab.findState = {
        ...tab.findState,
        activeMatchOrdinal,
        matches,
      };
      this.#emitState();
    };

    const onContextMenu = (_event, params) => {
      const tab = this.#findTab(tabId);
      if (!tab || !this.mainWindow || this.mainWindow.isDestroyed()) return;

      const template = [
        {
          label: 'Back',
          enabled: Boolean(tab.canGoBack),
          click: () => this.goBack(tab.id),
        },
        {
          label: 'Forward',
          enabled: Boolean(tab.canGoForward),
          click: () => this.goForward(tab.id),
        },
        {
          label: 'Reload',
          enabled: tab.pageMode === 'web',
          click: () => this.reloadTab(tab.id),
        },
      ];

      const linkUrl = typeof params?.linkURL === 'string' ? params.linkURL.trim() : '';
      if (linkUrl && isAllowedWebUrl(linkUrl)) {
        template.push(
          { type: 'separator' },
          {
            label: 'Open Link in New Tab',
            click: () => {
              this.createTab({ url: linkUrl, activate: true });
            },
          },
          {
            label: 'Copy Link',
            click: () => {
              clipboard.writeText(linkUrl);
            },
          }
        );
      }

      const menu = Menu.buildFromTemplate(template);
      menu.popup({ window: this.mainWindow });
    };

    const onDidFailLoad = (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) {
        return;
      }
      const tab = this.#findTab(tabId);
      if (!tab || tab.pageMode !== 'web') return;
      tab.isLoading = false;
      tab.isRestoringTimeline = false;
      tab.awaitingInitialWebCommit = false;
      tab.canGoBack = tab.timelineIndex > 0;
      tab.canGoForward = tab.timelineIndex < tab.timeline.length - 1;
      tab.loadError = classifyLoadError(errorCode, validatedURL || tab.url);
      this.#syncVisibilityAndBounds();
      this.#emitState();
    };

    const onRenderProcessGone = (_event, details) => {
      const tab = this.#findTab(tabId);
      if (!tab || tab.pageMode !== 'web') return;
      tab.isLoading = false;
      const reason = details?.reason === 'oom' ? 'out of memory' : 'unexpected interruption';
      tab.loadError = {
        errorCode: -1,
        errorKind: 'crashed',
        errorTitle: 'Page stopped responding',
        errorDescription: `This webpage closed due to ${reason}. Select Retry to reload it.`,
        url: tab.url,
      };
      this.#syncVisibilityAndBounds();
      this.#emitState();
    };

    const onDestroyed = () => {
      const tab = this.#findTab(tabId);
      if (tab) {
        tab.webContentsView = null;
        tab.cleanupListeners = null;
      }
    };

    wc.on('before-input-event', onBeforeInputEvent);
    wc.on('found-in-page', onFoundInPage);
    wc.on('context-menu', onContextMenu);
    wc.on('did-start-loading', onStartLoading);
    wc.on('did-stop-loading', onStopLoading);
    wc.on('did-navigate', onDidNavigate);
    wc.on('did-navigate-in-page', onDidNavigateInPage);
    wc.on('page-title-updated', onTitleUpdated);
    wc.on('page-favicon-updated', onFaviconUpdated);
    wc.on('did-fail-load', onDidFailLoad);
    wc.on('render-process-gone', onRenderProcessGone);
    wc.on('destroyed', onDestroyed);

    const cleanupListeners = () => {
      if (wc.isDestroyed()) return;
      wc.removeListener('will-navigate', onWillNavigate);
      wc.removeListener('will-redirect', onWillRedirect);
      wc.removeListener('will-attach-webview', onWillAttachWebview);
      wc.removeListener('before-input-event', onBeforeInputEvent);
      wc.removeListener('found-in-page', onFoundInPage);
      wc.removeListener('context-menu', onContextMenu);
      wc.removeListener('did-start-loading', onStartLoading);
      wc.removeListener('did-stop-loading', onStopLoading);
      wc.removeListener('did-navigate', onDidNavigate);
      wc.removeListener('did-navigate-in-page', onDidNavigateInPage);
      wc.removeListener('page-title-updated', onTitleUpdated);
      wc.removeListener('page-favicon-updated', onFaviconUpdated);
      wc.removeListener('did-fail-load', onDidFailLoad);
      wc.removeListener('render-process-gone', onRenderProcessGone);
      wc.removeListener('destroyed', onDestroyed);
    };

    return { view, cleanupListeners };
  }

  #findTab(tabId) {
    if (typeof tabId !== 'string' || !tabId) return null;
    return this.tabs.find((t) => t.id === tabId) || null;
  }

  #clampBounds(rawBounds) {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) {
      return { x: 0, y: MIN_CHROME_TOP_OFFSET, width: 0, height: 0 };
    }

    const [winWidth, winHeight] = this.mainWindow.getContentSize();
    const x = Number.isFinite(rawBounds?.x) ? Math.round(rawBounds.x) : 0;
    const y = Number.isFinite(rawBounds?.y) ? Math.round(rawBounds.y) : MIN_CHROME_TOP_OFFSET;
    const width = Number.isFinite(rawBounds?.width) ? Math.round(rawBounds.width) : winWidth;
    const height = Number.isFinite(rawBounds?.height) ? Math.round(rawBounds.height) : winHeight - MIN_CHROME_TOP_OFFSET;

    const safeX = Math.max(0, Math.min(x, winWidth));
    const safeY = Math.max(Math.min(MIN_CHROME_TOP_OFFSET, winHeight), Math.min(y, winHeight));
    const safeWidth = Math.max(0, Math.min(width, winWidth - safeX));
    const safeHeight = Math.max(0, Math.min(height, winHeight - safeY));

    return { x: safeX, y: safeY, width: safeWidth, height: safeHeight };
  }

  #syncVisibilityAndBounds() {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return;

    const clamped = this.#clampBounds(this.viewBounds);
    this.viewBounds = clamped;

    for (const tab of this.tabs) {
      const view = tab.webContentsView;
      if (!view || !view.webContents || view.webContents.isDestroyed()) continue;

      const shouldShow =
        tab.id === this.activeTabId &&
        tab.pageMode === 'web' &&
        !tab.loadError &&
        !this.viewsSuppressed &&
        clamped.width > 0 &&
        clamped.height > 0;

      view.setBounds(clamped);
      view.setVisible(shouldShow);
    }
  }

  #serializeTab(tab) {
    return {
      id: tab.id,
      pageMode: tab.pageMode,
      url: tab.url,
      title: tab.title,
      favicon: tab.favicon,
      isHome: tab.isHome,
      isLoading: tab.isLoading,
      canGoBack: tab.canGoBack,
      canGoForward: tab.canGoForward,
      loadError: tab.loadError,
      searchState: tab.searchState,
      zoomFactor: tab.zoomFactor,
      findState: tab.findState,
      isActive: tab.id === this.activeTabId,
    };
  }

  #emitState() {
    if (typeof this.onStateChanged === 'function') {
      this.onStateChanged(this.getState());
    }
  }

  getState() {
    return {
      tabs: this.tabs.map((tab) => this.#serializeTab(tab)),
      activeTabId: this.activeTabId,
    };
  }

  getActiveTab() {
    const tab = this.#findTab(this.activeTabId);
    return tab ? this.#serializeTab(tab) : null;
  }

  getAllTabs() {
    return this.tabs.map((tab) => this.#serializeTab(tab));
  }

  createTab(options = {}) {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) {
      return null;
    }

    const activate = options.activate !== false;
    const id = `tab-${this.nextTabNumber}`;
    this.nextTabNumber += 1;

    const { view, cleanupListeners } = this.#createViewForTab(id);
    const hasInitialUrl = typeof options.url === 'string' && options.url.trim().length > 0;

    const tab = {
      id,
      pageMode: 'home',
      url: '',
      title: this.tabs.length === 0 ? 'STORM Home' : 'New Tab',
      favicon: '',
      isHome: true,
      isLoading: false,
      canGoBack: false,
      canGoForward: false,
      loadError: null,
      searchState: null,
      zoomFactor: 1.0,
      findState: { isOpen: false, query: '', activeMatchOrdinal: 0, matches: 0 },
      timeline: [{ kind: 'home' }],
      timelineIndex: 0,
      awaitingInitialWebCommit: false,
      isRestoringTimeline: false,
      searchRequestSeq: 0,
      webContentsView: view,
      cleanupListeners,
    };

    this.tabs.push(tab);
    if (activate || !this.activeTabId) {
      this.activeTabId = id;
    }

    if (hasInitialUrl) {
      this.navigateTab(id, options.url);
    } else {
      this.#syncVisibilityAndBounds();
      this.#emitState();
    }

    return this.#serializeTab(tab);
  }

  switchTab(tabId) {
    const tab = this.#findTab(tabId);
    if (!tab) {
      return { ok: false, error: 'Tab not found.' };
    }
    this.activeTabId = tab.id;
    this.#syncVisibilityAndBounds();
    this.#emitState();
    return { ok: true, state: this.getState() };
  }

  switchRelativeTab(offset) {
    if (this.tabs.length <= 1) return { ok: false };
    const step = Number.isFinite(offset) && offset < 0 ? -1 : 1;
    const currentIndex = this.tabs.findIndex((t) => t.id === this.activeTabId);
    const baseIndex = currentIndex === -1 ? 0 : currentIndex;
    const nextIndex = (baseIndex + step + this.tabs.length) % this.tabs.length;
    return this.switchTab(this.tabs[nextIndex].id);
  }

  closeTab(tabId) {
    const index = this.tabs.findIndex((t) => t.id === tabId);
    if (index === -1) {
      return { ok: false, error: 'Tab not found.' };
    }

    const [closingTab] = this.tabs.splice(index, 1);
    this.#disposeTabView(closingTab);

    if (this.tabs.length === 0) {
      this.activeTabId = null;
      this.createTab({ activate: true });
      return { ok: true, state: this.getState() };
    }

    if (closingTab.id === this.activeTabId) {
      const nextIndex = Math.min(index, this.tabs.length - 1);
      this.activeTabId = this.tabs[nextIndex].id;
    }

    this.#syncVisibilityAndBounds();
    this.#emitState();
    return { ok: true, state: this.getState() };
  }

  navigateTab(tabIdOrInput, maybeInput) {
    let targetTab = this.#findTab(this.activeTabId);
    let rawInput = tabIdOrInput;

    if (typeof maybeInput === 'string') {
      targetTab = this.#findTab(tabIdOrInput);
      rawInput = maybeInput;
    }

    if (!targetTab) {
      return { ok: false, error: 'No active tab available.' };
    }

    const resolved = resolveNavigationInput(rawInput, this.defaultSearchEngine);
    if (!resolved.ok) {
      return resolved;
    }

    if (resolved.kind === 'home') {
      return this.goHome(targetTab.id);
    }

    if (resolved.kind === 'search') {
      return this.searchTab(targetTab.id, resolved.query, 'all', { append: false, pushHistory: true });
    }

    return this.#navigateWebUrl(targetTab, resolved.url);
  }

  async searchTab(
    tabId = this.activeTabId,
    rawQuery = '',
    category = 'all',
    options = { append: false, pushHistory: true, page: 1 }
  ) {
    const tab = this.#findTab(tabId);
    if (!tab) {
      return { ok: false, error: 'Tab not found.' };
    }

    const query = typeof rawQuery === 'string' ? rawQuery.trim() : '';
    if (!query) {
      return { ok: false, error: 'Search query cannot be empty.' };
    }

    // In packaged builds without configured API keys, perform a direct web search in Chromium.
    if (!this.isDev && !this.searchService.hasConfiguredProvider()) {
      const directSearchUrl = buildWebSearchUrl(query, category, this.defaultSearchEngine);
      return this.#navigateWebUrl(tab, directSearchUrl);
    }

    const append = Boolean(options?.append);
    const page = append ? Number(options?.page || (tab.searchState?.page || 1) + 1) : 1;
    const pushHistory = options?.pushHistory !== false && !append;

    const wc = tab.webContentsView?.webContents;
    if (wc && !wc.isDestroyed() && wc.isLoading()) {
      wc.stop();
    }

    const fallbackSearchUrl = buildWebSearchUrl(query, category, this.defaultSearchEngine);

    if (pushHistory) {
      const currentEntry = tab.timeline[tab.timelineIndex];
      const isSameQueryUpdate =
        currentEntry &&
        currentEntry.kind === 'search' &&
        currentEntry.query === query &&
        currentEntry.category !== category;

      if (isSameQueryUpdate) {
        currentEntry.category = category;
      } else {
        tab.timeline = tab.timeline.slice(0, tab.timelineIndex + 1);
        tab.timeline.push({ kind: 'search', query, category, cachedSearchState: null });
        tab.timelineIndex = tab.timeline.length - 1;
      }
    }

    const requestSeq = ++tab.searchRequestSeq;
    const previousResults = append && Array.isArray(tab.searchState?.results) ? tab.searchState.results : [];

    tab.pageMode = 'search';
    tab.isHome = false;
    tab.loadError = null;
    tab.url = `storm://search?q=${encodeURIComponent(query)}`;
    tab.title = `${query} — STORM Search`;
    tab.favicon = '';
    tab.isLoading = true;
    tab.canGoBack = tab.timelineIndex > 0;
    tab.canGoForward = tab.timelineIndex < tab.timeline.length - 1;
    tab.searchState = {
      query,
      category,
      page,
      results: previousResults,
      hasMore: false,
      error: null,
      provider: this.searchService.getConfiguredProviderInfo(this.defaultSearchEngine),
      fallbackSearchUrl,
    };

    this.#syncVisibilityAndBounds();
    this.#emitState();

    const response = await this.searchService.search({
      query,
      category,
      page,
      engine: this.defaultSearchEngine,
    });

    // Ignore stale responses if the tab moved on or closed
    const latestTab = this.#findTab(tab.id);
    if (!latestTab || latestTab.searchRequestSeq !== requestSeq || latestTab.pageMode !== 'search') {
      return { ok: false, cancelled: true };
    }

    // Automatically fall back to direct Chromium web search when provider is unconfigured or fails on initial query
    if (!append && !response.ok && response.shouldFallbackToWeb) {
      const targetSearchUrl = response.fallbackSearchUrl || fallbackSearchUrl;
      // Replace the temporary search timeline entry so Back returns cleanly to the previous page
      const currentEntry = latestTab.timeline[latestTab.timelineIndex];
      if (currentEntry && currentEntry.kind === 'search') {
        latestTab.timeline.splice(latestTab.timelineIndex, 1);
        latestTab.timelineIndex = Math.max(0, latestTab.timelineIndex - 1);
      }
      return this.#navigateWebUrl(latestTab, targetSearchUrl);
    }

    latestTab.isLoading = false;
    const mergedResults = append
      ? [...previousResults, ...(response.results || [])]
      : response.results || [];

    latestTab.searchState = {
      query: response.query || query,
      category: response.category || category,
      page: response.page || page,
      results: mergedResults,
      hasMore: Boolean(response.hasMore),
      error: response.ok ? null : response.error || 'Search failed.',
      provider: response.provider || null,
      fallbackSearchUrl: response.fallbackSearchUrl || fallbackSearchUrl,
    };

    const currentEntry = latestTab.timeline[latestTab.timelineIndex];
    if (currentEntry && currentEntry.kind === 'search') {
      currentEntry.cachedSearchState = latestTab.searchState;
    }

    this.#emitState();
    return { ok: response.ok, mode: 'search', state: latestTab.searchState };
  }

  openExternalSearch(query, category = 'all', tabId = this.activeTabId) {
    const tab = this.#findTab(tabId);
    if (!tab) return { ok: false, error: 'Tab not found.' };
    const cleanQuery = typeof query === 'string' ? query.trim() : '';
    if (!cleanQuery) return { ok: false, error: 'Search query cannot be empty.' };
    const fallbackUrl = buildWebSearchUrl(cleanQuery, category, this.defaultSearchEngine);
    return this.#navigateWebUrl(tab, fallbackUrl);
  }

  #navigateWebUrl(targetTab, url) {
    if (!targetTab.webContentsView || targetTab.webContentsView.webContents.isDestroyed()) {
      const { view, cleanupListeners } = this.#createViewForTab(targetTab.id);
      targetTab.webContentsView = view;
      targetTab.cleanupListeners = cleanupListeners;
    }

    targetTab.searchRequestSeq += 1;
    targetTab.timeline = targetTab.timeline.slice(0, targetTab.timelineIndex + 1);
    targetTab.timeline.push({ kind: 'web', url, webIndex: null });
    targetTab.timelineIndex = targetTab.timeline.length - 1;
    targetTab.awaitingInitialWebCommit = true;
    targetTab.isRestoringTimeline = false;

    targetTab.pageMode = 'web';
    targetTab.isHome = false;
    targetTab.loadError = null;
    targetTab.url = url;
    targetTab.favicon = '';
    targetTab.isLoading = true;
    targetTab.canGoBack = targetTab.timelineIndex > 0;
    targetTab.canGoForward = false;

    this.#syncVisibilityAndBounds();
    this.#emitState();

    targetTab.webContentsView.webContents.setZoomFactor(targetTab.zoomFactor || 1.0);
    targetTab.webContentsView.webContents.loadURL(url).catch((error) => {
      if (error && error.errno === -3) return;
      targetTab.isLoading = false;
      targetTab.awaitingInitialWebCommit = false;
      targetTab.loadError = classifyLoadError(error?.errno ?? -1, url);
      this.#syncVisibilityAndBounds();
      this.#emitState();
    });

    return { ok: true, mode: 'web', url };
  }

  #restoreTimelineEntry(tab) {
    const target = tab.timeline[tab.timelineIndex];
    if (!target) return { ok: false };

    tab.searchRequestSeq += 1;
    tab.awaitingInitialWebCommit = false;
    tab.loadError = null;
    tab.canGoBack = tab.timelineIndex > 0;
    tab.canGoForward = tab.timelineIndex < tab.timeline.length - 1;

    const wc = tab.webContentsView?.webContents;

    if (target.kind === 'home') {
      if (wc && !wc.isDestroyed() && wc.isLoading()) {
        wc.stop();
      }
      tab.pageMode = 'home';
      tab.isHome = true;
      tab.isLoading = false;
      tab.url = '';
      tab.favicon = '';
      tab.title = 'STORM Home';
      this.#syncVisibilityAndBounds();
      this.#emitState();
      return { ok: true };
    }

    if (target.kind === 'search') {
      if (wc && !wc.isDestroyed() && wc.isLoading()) {
        wc.stop();
      }
      tab.pageMode = 'search';
      tab.isHome = false;
      tab.url = `storm://search?q=${encodeURIComponent(target.query)}`;
      tab.title = `${target.query} — STORM Search`;
      tab.favicon = '';

      if (target.cachedSearchState) {
        tab.isLoading = false;
        tab.searchState = target.cachedSearchState;
        this.#syncVisibilityAndBounds();
        this.#emitState();
        return { ok: true };
      }

      return this.searchTab(tab.id, target.query, target.category || 'all', {
        append: false,
        pushHistory: false,
      });
    }

    // target.kind === 'web'
    tab.pageMode = 'web';
    tab.isHome = false;
    tab.url = target.url;
    tab.favicon = target.favicon || '';

    if (!wc || wc.isDestroyed()) {
      return this.#navigateWebUrl(tab, target.url);
    }

    if (target.webIndex !== null && wc.navigationHistory.getActiveIndex() !== target.webIndex) {
      tab.isRestoringTimeline = true;
      tab.isLoading = true;
      this.#syncVisibilityAndBounds();
      this.#emitState();
      wc.navigationHistory.goToIndex(target.webIndex);
      return { ok: true };
    }

    tab.isLoading = wc.isLoading();
    tab.title = target.title || wc.getTitle() || target.url;
    this.#syncVisibilityAndBounds();
    this.#emitState();
    return { ok: true };
  }

  goBack(tabId = this.activeTabId) {
    const tab = this.#findTab(tabId);
    if (!tab || tab.timelineIndex <= 0) return { ok: false };
    tab.timelineIndex -= 1;
    return this.#restoreTimelineEntry(tab);
  }

  goForward(tabId = this.activeTabId) {
    const tab = this.#findTab(tabId);
    if (!tab || tab.timelineIndex >= tab.timeline.length - 1) return { ok: false };
    tab.timelineIndex += 1;
    return this.#restoreTimelineEntry(tab);
  }

  reloadTab(tabId = this.activeTabId) {
    const tab = this.#findTab(tabId);
    if (!tab || tab.pageMode === 'home') return { ok: false };

    if (tab.pageMode === 'search' && tab.searchState?.query) {
      return this.searchTab(tab.id, tab.searchState.query, tab.searchState.category || 'all', {
        append: false,
        pushHistory: false,
      });
    }

    if (!tab.webContentsView) return { ok: false };
    const wc = tab.webContentsView.webContents;
    if (!wc.isDestroyed()) {
      tab.loadError = null;
      this.#syncVisibilityAndBounds();
      if (tab.url && wc.getURL() === '') {
        wc.loadURL(tab.url).catch(() => {});
      } else {
        wc.reload();
      }
      return { ok: true };
    }
    return { ok: false };
  }

  stopLoading(tabId = this.activeTabId) {
    const tab = this.#findTab(tabId);
    if (!tab) return { ok: false };

    if (tab.pageMode === 'search') {
      tab.searchRequestSeq += 1;
      tab.isLoading = false;
      this.#emitState();
      return { ok: true };
    }

    if (tab.pageMode !== 'web' || !tab.webContentsView) return { ok: false };
    const wc = tab.webContentsView.webContents;
    if (!wc.isDestroyed()) {
      wc.stop();
      tab.isLoading = false;
      this.#emitState();
      return { ok: true };
    }
    return { ok: false };
  }

  updateViewBounds(rawBounds) {
    if (!rawBounds || typeof rawBounds !== 'object') {
      return { ok: false, error: 'Invalid bounds payload.' };
    }
    this.viewBounds = this.#clampBounds(rawBounds);
    this.#syncVisibilityAndBounds();
    return { ok: true, bounds: this.viewBounds };
  }

  reclampBounds() {
    this.#syncVisibilityAndBounds();
  }

  setViewsSuppressed(suppressed) {
    this.viewsSuppressed = Boolean(suppressed);
    this.#syncVisibilityAndBounds();
    return { ok: true, suppressed: this.viewsSuppressed };
  }

  setZoom(direction, tabId = this.activeTabId) {
    const tab = this.#findTab(tabId);
    if (!tab) return { ok: false, error: 'Tab not found.' };
    const nextZoom = getNextZoomFactor(tab.zoomFactor, direction);
    tab.zoomFactor = nextZoom;

    const wc = tab.webContentsView?.webContents;
    if (wc && !wc.isDestroyed()) {
      wc.setZoomFactor(nextZoom);
    }

    this.#emitState();
    return { ok: true, zoomFactor: nextZoom };
  }

  zoomIn(tabId = this.activeTabId) {
    return this.setZoom(1, tabId);
  }

  zoomOut(tabId = this.activeTabId) {
    return this.setZoom(-1, tabId);
  }

  resetZoom(tabId = this.activeTabId) {
    return this.setZoom(0, tabId);
  }

  findInPage(text, options = {}, tabId = this.activeTabId) {
    const tab = this.#findTab(tabId);
    if (!tab) return { ok: false, error: 'Tab not found.' };

    const query = typeof text === 'string' ? text : '';
    const forward = options?.forward !== false;
    const findNext = Boolean(options?.findNext);

    if (!query) {
      return this.stopFindInPage(true, tab.id);
    }

    tab.findState = {
      ...tab.findState,
      isOpen: true,
      query,
    };

    const wc = tab.webContentsView?.webContents;
    if (tab.pageMode === 'web' && !tab.loadError && wc && !wc.isDestroyed()) {
      wc.findInPage(query, { forward, findNext });
      this.#emitState();
      return { ok: true, mode: 'web' };
    }

    this.#emitState();
    return { ok: false, error: 'Find in page is available on loaded web pages.' };
  }

  stopFindInPage(keepOpen = false, tabId = this.activeTabId) {
    const tab = this.#findTab(tabId);
    if (!tab) return { ok: false };

    const wc = tab.webContentsView?.webContents;
    if (wc && !wc.isDestroyed()) {
      wc.stopFindInPage('clearSelection');
    }

    tab.findState = {
      isOpen: Boolean(keepOpen),
      query: keepOpen ? tab.findState?.query || '' : '',
      activeMatchOrdinal: 0,
      matches: 0,
    };

    this.#emitState();
    return { ok: true };
  }

  goHome(tabId = this.activeTabId) {
    const tab = this.#findTab(tabId);
    if (!tab) return { ok: false };

    const wc = tab.webContentsView?.webContents;
    if (wc && !wc.isDestroyed()) {
      if (wc.isLoading()) wc.stop();
      if (tab.findState?.isOpen) {
        wc.stopFindInPage('clearSelection');
      }
    }

    if (tab.pageMode !== 'home') {
      tab.timeline = tab.timeline.slice(0, tab.timelineIndex + 1);
      tab.timeline.push({ kind: 'home' });
      tab.timelineIndex = tab.timeline.length - 1;
    }

    tab.searchRequestSeq += 1;
    tab.pageMode = 'home';
    tab.isHome = true;
    tab.isLoading = false;
    tab.loadError = null;
    tab.url = '';
    tab.favicon = '';
    tab.title = 'STORM Home';
    tab.canGoBack = tab.timelineIndex > 0;
    tab.canGoForward = false;
    tab.findState = { isOpen: false, query: '', activeMatchOrdinal: 0, matches: 0 };

    this.#syncVisibilityAndBounds();
    this.#emitState();
    return { ok: true };
  }

  #disposeTabView(tab) {
    if (!tab) return;
    try {
      if (typeof tab.cleanupListeners === 'function') {
        tab.cleanupListeners();
      }
    } catch {}

    const view = tab.webContentsView;
    if (view) {
      try {
        if (this.mainWindow && !this.mainWindow.isDestroyed()) {
          this.mainWindow.contentView.removeChildView(view);
        }
      } catch {}

      try {
        if (view.webContents && !view.webContents.isDestroyed()) {
          view.webContents.close({ waitForBeforeUnload: false });
        }
      } catch {}
    }

    tab.webContentsView = null;
    tab.cleanupListeners = null;
  }

  destroyAll() {
    for (const tab of this.tabs) {
      this.#disposeTabView(tab);
    }
    this.tabs = [];
    this.activeTabId = null;
  }
}

module.exports = {
  TabManager,
  classifyLoadError,
  getNextZoomFactor,
  ZOOM_STEPS,
};
