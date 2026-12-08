const { WebContentsView, session } = require('electron');
const { isAllowedWebUrl, resolveNavigationInput } = require('./urlResolver');

const BROWSER_PARTITION = 'persist:storm-browser';
const MIN_CHROME_TOP_OFFSET = 132; // TitleBar (44) + TabBar (40) + NavigationToolbar (48)
const VIEW_BACKGROUND_COLOR = '#060b18';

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
   * @param {(state: { tabs: Array<object>, activeTabId: string | null }) => void} onStateChanged
   */
  constructor(mainWindow, onStateChanged) {
    this.mainWindow = mainWindow;
    this.onStateChanged = onStateChanged;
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

    // Enforce safe HTTP/HTTPS-only navigation and redirect rules
    wc.on('will-navigate', (event, navigationUrl) => {
      if (!isAllowedWebUrl(navigationUrl)) {
        event.preventDefault();
      }
    });

    wc.on('will-redirect', (event, redirectUrl) => {
      if (!isAllowedWebUrl(redirectUrl)) {
        event.preventDefault();
      }
    });

    wc.on('will-attach-webview', (event) => {
      event.preventDefault();
    });

    const syncHistoryAndUrl = (navUrl) => {
      const tab = this.#findTab(tabId);
      if (!tab || wc.isDestroyed()) return;
      if (navUrl && isAllowedWebUrl(navUrl)) {
        tab.url = navUrl;
        tab.isHome = false;
      }
      tab.canGoBack = wc.navigationHistory.canGoBack();
      tab.canGoForward = wc.navigationHistory.canGoForward();
      this.#syncVisibilityAndBounds();
      this.#emitState();
    };

    const onStartLoading = () => {
      const tab = this.#findTab(tabId);
      if (!tab) return;
      tab.isLoading = true;
      tab.loadError = null;
      this.#emitState();
    };

    const onStopLoading = () => {
      const tab = this.#findTab(tabId);
      if (!tab || tab.isHome || wc.isDestroyed()) return;
      tab.isLoading = false;
      tab.canGoBack = wc.navigationHistory.canGoBack();
      tab.canGoForward = wc.navigationHistory.canGoForward();
      const currentUrl = wc.getURL();
      if (currentUrl && isAllowedWebUrl(currentUrl)) {
        tab.url = currentUrl;
      }
      if (!tab.title || tab.title === 'New Tab' || tab.title === 'STORM Home') {
        const pageTitle = wc.getTitle();
        if (pageTitle) {
          tab.title = pageTitle;
        }
      }
      this.#emitState();
    };

    const onDidNavigate = (_event, url) => {
      syncHistoryAndUrl(url);
    };

    const onDidNavigateInPage = (_event, url, isMainFrame) => {
      if (isMainFrame) {
        syncHistoryAndUrl(url);
      }
    };

    const onTitleUpdated = (_event, title) => {
      const tab = this.#findTab(tabId);
      if (!tab || tab.isHome || tab.loadError) return;
      if (typeof title === 'string' && title.trim()) {
        tab.title = title.trim();
        this.#emitState();
      }
    };

    const onFaviconUpdated = (_event, favicons) => {
      const tab = this.#findTab(tabId);
      if (!tab || tab.isHome || !Array.isArray(favicons)) return;
      const validFavicon = favicons.find(isSafeFaviconUrl) || '';
      if (tab.favicon !== validFavicon) {
        tab.favicon = validFavicon;
        this.#emitState();
      }
    };

    const onDidFailLoad = (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) {
        // Ignore subframe failures and ERR_ABORTED (-3) triggered by redirects/cancelled loads
        return;
      }
      const tab = this.#findTab(tabId);
      if (!tab) return;
      tab.isLoading = false;
      tab.loadError = {
        errorCode,
        errorDescription: errorDescription || 'Failed to load webpage',
        url: validatedURL || tab.url,
      };
      this.#syncVisibilityAndBounds();
      this.#emitState();
    };

    const onDestroyed = () => {
      const tab = this.#findTab(tabId);
      if (tab) {
        tab.webContentsView = null;
      }
    };

    wc.on('did-start-loading', onStartLoading);
    wc.on('did-stop-loading', onStopLoading);
    wc.on('did-navigate', onDidNavigate);
    wc.on('did-navigate-in-page', onDidNavigateInPage);
    wc.on('page-title-updated', onTitleUpdated);
    wc.on('page-favicon-updated', onFaviconUpdated);
    wc.on('did-fail-load', onDidFailLoad);
    wc.on('destroyed', onDestroyed);

    const cleanupListeners = () => {
      if (wc.isDestroyed()) return;
      wc.removeListener('did-start-loading', onStartLoading);
      wc.removeListener('did-stop-loading', onStopLoading);
      wc.removeListener('did-navigate', onDidNavigate);
      wc.removeListener('did-navigate-in-page', onDidNavigateInPage);
      wc.removeListener('page-title-updated', onTitleUpdated);
      wc.removeListener('page-favicon-updated', onFaviconUpdated);
      wc.removeListener('did-fail-load', onDidFailLoad);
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
        !tab.isHome &&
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
      url: tab.url,
      title: tab.title,
      favicon: tab.favicon,
      isHome: tab.isHome,
      isLoading: tab.isLoading,
      canGoBack: tab.canGoBack,
      canGoForward: tab.canGoForward,
      loadError: tab.loadError,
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
      url: '',
      title: this.tabs.length === 0 ? 'STORM Home' : 'New Tab',
      favicon: '',
      isHome: true,
      isLoading: false,
      canGoBack: false,
      canGoForward: false,
      loadError: null,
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

    const resolved = resolveNavigationInput(rawInput);
    if (!resolved.ok) {
      return resolved;
    }

    if (!targetTab.webContentsView || targetTab.webContentsView.webContents.isDestroyed()) {
      const { view, cleanupListeners } = this.#createViewForTab(targetTab.id);
      targetTab.webContentsView = view;
      targetTab.cleanupListeners = cleanupListeners;
    }

    targetTab.isHome = false;
    targetTab.loadError = null;
    targetTab.url = resolved.url;
    targetTab.favicon = '';
    targetTab.isLoading = true;

    this.#syncVisibilityAndBounds();
    this.#emitState();

    targetTab.webContentsView.webContents.loadURL(resolved.url).catch((error) => {
      // ERR_ABORTED (-3) is expected when superseded by another navigation
      if (error && error.errno === -3) return;
      targetTab.isLoading = false;
      targetTab.loadError = {
        errorCode: error?.errno ?? -1,
        errorDescription: error?.message || 'Navigation failed',
        url: resolved.url,
      };
      this.#syncVisibilityAndBounds();
      this.#emitState();
    });

    return { ok: true, url: resolved.url };
  }

  goBack(tabId = this.activeTabId) {
    const tab = this.#findTab(tabId);
    if (!tab || tab.isHome || !tab.webContentsView) return { ok: false };
    const wc = tab.webContentsView.webContents;
    if (!wc.isDestroyed() && wc.navigationHistory.canGoBack()) {
      tab.loadError = null;
      wc.navigationHistory.goBack();
      return { ok: true };
    }
    return { ok: false };
  }

  goForward(tabId = this.activeTabId) {
    const tab = this.#findTab(tabId);
    if (!tab || tab.isHome || !tab.webContentsView) return { ok: false };
    const wc = tab.webContentsView.webContents;
    if (!wc.isDestroyed() && wc.navigationHistory.canGoForward()) {
      tab.loadError = null;
      wc.navigationHistory.goForward();
      return { ok: true };
    }
    return { ok: false };
  }

  reloadTab(tabId = this.activeTabId) {
    const tab = this.#findTab(tabId);
    if (!tab || tab.isHome || !tab.webContentsView) return { ok: false };
    const wc = tab.webContentsView.webContents;
    if (!wc.isDestroyed()) {
      tab.loadError = null;
      if (tab.url && wc.getURL() === '') {
        wc.loadURL(tab.url).catch(() => {});
      } else {
        wc.reload();
      }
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

  goHome(tabId = this.activeTabId) {
    const tab = this.#findTab(tabId);
    if (!tab) return { ok: false };
    tab.isHome = true;
    tab.isLoading = false;
    tab.loadError = null;
    tab.url = '';
    tab.favicon = '';
    tab.title = 'STORM Home';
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
};
