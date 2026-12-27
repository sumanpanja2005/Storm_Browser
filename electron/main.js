const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { app, BrowserWindow, WebContentsView, ipcMain, session } = require('electron');
const { TabManager } = require('./tabManager');
const { SearchService, SUPPORTED_CATEGORIES } = require('./searchService');
const {
  DEFAULT_SEARCH_ENGINE,
  SEARCH_ENGINES,
  isValidSearchEngine,
  normalizeSearchEngine,
} = require('./urlResolver');

const isDev = !app.isPackaged && process.env.NODE_ENV === 'development';
const isMac = process.platform === 'darwin';
const DEV_SERVER_URL = 'http://localhost:5173';
const DIST_INDEX_PATH = path.join(__dirname, '..', 'dist', 'index.html');
const DIST_INDEX_URL = pathToFileURL(DIST_INDEX_PATH).href;
const CHROME_TOP_OFFSET_PX = 132; // TitleBar (44) + TabBar (40) + NavigationToolbar (48)
const TAB_ID_PATTERN = /^tab-\d+$/;
const MAX_URL_INPUT_LENGTH = 8192;
const MAX_FIND_QUERY_LENGTH = 512;

/** @type {BrowserWindow | null} */
let mainWindow = null;

/** @type {TabManager | null} */
let tabManager = null;

/** @type {{ defaultSearchEngine: string }} */
let appSettings = { defaultSearchEngine: DEFAULT_SEARCH_ENGINE };

function getSettingsFilePath() {
  return path.join(app.getPath('userData'), 'storm-settings.json');
}

function loadSettings() {
  try {
    const filePath = getSettingsFilePath();
    if (!fs.existsSync(filePath)) {
      return { defaultSearchEngine: DEFAULT_SEARCH_ENGINE };
    }
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return {
      defaultSearchEngine: normalizeSearchEngine(raw?.defaultSearchEngine),
    };
  } catch {
    return { defaultSearchEngine: DEFAULT_SEARCH_ENGINE };
  }
}

function saveSettings(nextSettings) {
  const sanitized = {
    defaultSearchEngine: normalizeSearchEngine(nextSettings?.defaultSearchEngine),
  };
  appSettings = sanitized;
  try {
    const filePath = getSettingsFilePath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(sanitized, null, 2), 'utf8');
  } catch (error) {
    console.warn('[STORM] Failed to persist settings:', error?.message);
  }
  return sanitized;
}

const searchService = new SearchService({ isDev, defaultSearchEngine: DEFAULT_SEARCH_ENGINE });

/**
 * Verify that an IPC message originated from the trusted application UI window.
 * Prevents untrusted origins, remote WebContentsViews, or subframes from invoking privileged handlers.
 */
function isTrustedSender(event) {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return false;
  }
  if (event.sender !== mainWindow.webContents || !event.senderFrame) {
    return false;
  }

  try {
    const senderUrl = new URL(event.senderFrame.url);
    if (isDev) {
      const devUrl = new URL(DEV_SERVER_URL);
      return senderUrl.origin === devUrl.origin;
    }
    return senderUrl.href.toLowerCase().startsWith(DIST_INDEX_URL.toLowerCase());
  } catch {
    return false;
  }
}

function assertTrustedSender(event) {
  if (!isTrustedSender(event)) {
    throw new Error('Unauthorized IPC sender');
  }
}

function isValidTabId(tabId) {
  return typeof tabId === 'string' && TAB_ID_PATTERN.test(tabId);
}

/**
 * Determine whether a navigation URL belongs to the trusted application shell UI.
 */
function isTrustedShellUrl(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    if (isDev) {
      return parsed.origin === new URL(DEV_SERVER_URL).origin;
    }
    return parsed.href.toLowerCase().startsWith(DIST_INDEX_URL.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Compute default viewport bounds below TitleBar + TabBar + NavigationToolbar.
 */
function getReservedViewportBounds(win) {
  const [width, height] = win.getContentSize();
  const y = Math.min(CHROME_TOP_OFFSET_PX, height);
  return {
    x: 0,
    y,
    width: Math.max(0, width),
    height: Math.max(0, height - y),
  };
}

function configureSessionSecurity() {
  const defaultSession = session.defaultSession;

  // Deny elevated permissions (camera, mic, geolocation, etc.) in the browser shell UI.
  defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });

  const cspPolicy = isDev
    ? "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: http:; font-src 'self'; connect-src 'self' http://localhost:5173 ws://localhost:5173; object-src 'none'; frame-src 'none';"
    : "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: http:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-src 'none';";

  defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [cspPolicy],
      },
    });
  });
}

function emitBrowserState(state) {
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send('storm:browser-state-changed', state);
  }
}

function emitUiCommand(command) {
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.focus();
    mainWindow.webContents.send('storm:ui-command', { command });
  }
}

/**
 * Shared application-level shortcut handler for both the React shell and every WebContentsView.
 * Returns true if the input event was consumed as a browser shortcut.
 */
function handleShortcutInput(input, event) {
  if (!input || input.type !== 'keyDown' || !tabManager || !mainWindow || mainWindow.isDestroyed()) {
    return false;
  }

  const key = typeof input.key === 'string' ? input.key.toLowerCase() : '';
  const code = typeof input.code === 'string' ? input.code : '';
  const primaryMod = isMac ? Boolean(input.meta) : Boolean(input.control);
  const hasSecondaryConflicts = isMac ? Boolean(input.control) : Boolean(input.meta);

  // Alt + Left / Right -> History navigation (do not collide with AltGr)
  if (input.alt && !input.control && !input.meta && !input.shift) {
    if (key === 'arrowleft') {
      event.preventDefault();
      tabManager.goBack();
      return true;
    }
    if (key === 'arrowright') {
      event.preventDefault();
      tabManager.goForward();
      return true;
    }
  }

  // F5 -> Reload active tab
  if (key === 'f5' && !input.alt && !input.control && !input.meta) {
    event.preventDefault();
    tabManager.reloadTab();
    return true;
  }

  // Ctrl + Tab / Ctrl + Shift + Tab -> Switch tabs (uses Control on all platforms)
  if (input.control && !input.alt && !input.meta && key === 'tab') {
    event.preventDefault();
    tabManager.switchRelativeTab(input.shift ? -1 : 1);
    return true;
  }

  // Ignore AltGr / conflicting modifier chords for primary browser shortcuts
  if (!primaryMod || input.alt || hasSecondaryConflicts) {
    return false;
  }

  if (key === 't' && !input.shift) {
    event.preventDefault();
    tabManager.createTab({ activate: true });
    emitUiCommand('focus-address-bar');
    return true;
  }

  if (key === 'w' && !input.shift) {
    event.preventDefault();
    const activeTab = tabManager.getActiveTab();
    if (activeTab?.id) {
      tabManager.closeTab(activeTab.id);
    }
    return true;
  }

  if (key === 'r' && !input.shift) {
    event.preventDefault();
    tabManager.reloadTab();
    return true;
  }

  if (key === 'l' && !input.shift) {
    event.preventDefault();
    emitUiCommand('focus-address-bar');
    return true;
  }

  if (key === 'f' && !input.shift) {
    event.preventDefault();
    emitUiCommand('open-find');
    return true;
  }

  // Zoom in: Ctrl++ / Ctrl+= / NumpadAdd
  if (key === '+' || key === '=' || code === 'Equal' || code === 'NumpadAdd') {
    event.preventDefault();
    tabManager.zoomIn();
    return true;
  }

  // Zoom out: Ctrl+- / Ctrl+_ / NumpadSubtract
  if (key === '-' || key === '_' || code === 'Minus' || code === 'NumpadSubtract') {
    event.preventDefault();
    tabManager.zoomOut();
    return true;
  }

  // Reset zoom: Ctrl+0 / Numpad0
  if (key === '0' || code === 'Digit0' || code === 'Numpad0') {
    if (!input.shift) {
      event.preventDefault();
      tabManager.resetZoom();
      return true;
    }
  }

  return false;
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    show: false,
    title: 'STORM Browser',
    icon: path.join(__dirname, '..', 'src', 'assets', 'icon.ico'),
    backgroundColor: '#060b18',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
    },
  });

  tabManager = new TabManager(mainWindow, searchService, emitBrowserState, {
    isDev,
    defaultSearchEngine: appSettings.defaultSearchEngine,
    onShortcutInput: handleShortcutInput,
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    handleShortcutInput(input, event);
  });

  // Block popups and untrusted navigations in the application shell UI window.
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  mainWindow.webContents.on('will-navigate', (event, navigationUrl) => {
    if (!isTrustedShellUrl(navigationUrl)) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      console.log('[STORM] Window ready-to-show; visible:', mainWindow.isVisible(), 'bounds:', mainWindow.getBounds());
    }
  });

  mainWindow.webContents.on('did-finish-load', () => {
    console.log('[STORM] Renderer did-finish-load:', mainWindow?.webContents.getURL());
    if (tabManager) {
      emitBrowserState(tabManager.getState());
    }
  });

  mainWindow.webContents.on('console-message', (details) => {
    if (details.level === 'warning' || details.level === 'error') {
      console.warn('[STORM][Renderer]', {
        level: details.level,
        message: details.message,
        lineNumber: details.lineNumber,
        sourceId: details.sourceId,
      });
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error('[STORM] Renderer did-fail-load:', { errorCode, errorDescription, validatedURL });
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[STORM] Renderer process gone:', details);
  });

  mainWindow.webContents.on('preload-error', (_event, preloadPath, error) => {
    console.error('[STORM] Preload error:', preloadPath, error);
  });

  const emitMaximizeState = () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('storm:window-maximized-changed', mainWindow.isMaximized());
    }
    if (tabManager) {
      tabManager.reclampBounds();
    }
  };

  mainWindow.on('resize', () => {
    if (tabManager) {
      tabManager.reclampBounds();
    }
  });

  mainWindow.on('maximize', emitMaximizeState);
  mainWindow.on('unmaximize', emitMaximizeState);

  mainWindow.on('close', () => {
    if (tabManager) {
      tabManager.destroyAll();
      tabManager = null;
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (isDev) {
    mainWindow.loadURL(DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(DIST_INDEX_PATH);
  }
}

function registerIpcHandlers() {
  ipcMain.handle('storm:get-app-info', (event) => {
    assertTrustedSender(event);

    return {
      name: 'STORM Browser',
      version: app.getVersion(),
      platform: process.platform,
      arch: process.arch,
      isDev,
      versions: {
        electron: process.versions.electron,
        chromium: process.versions.chrome,
        node: process.versions.node,
      },
      security: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
      webContentsView: {
        supported: typeof WebContentsView === 'function',
        reservedBounds: mainWindow ? getReservedViewportBounds(mainWindow) : null,
      },
    };
  });

  ipcMain.handle('storm:ping', (event) => {
    assertTrustedSender(event);
    return { ok: true, timestamp: Date.now() };
  });

  ipcMain.handle('storm:window-is-maximized', (event) => {
    assertTrustedSender(event);
    return mainWindow ? mainWindow.isMaximized() : false;
  });

  ipcMain.on('storm:window-minimize', (event) => {
    if (!isTrustedSender(event) || !mainWindow) return;
    mainWindow.minimize();
  });

  ipcMain.on('storm:window-toggle-maximize', (event) => {
    if (!isTrustedSender(event) || !mainWindow) return;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  });

  ipcMain.on('storm:window-close', (event) => {
    if (!isTrustedSender(event) || !mainWindow) return;
    mainWindow.close();
  });

  // Browser tab & WebContentsView IPC handlers
  ipcMain.handle('storm:browser-get-tabs', (event) => {
    assertTrustedSender(event);
    return tabManager ? tabManager.getState() : { tabs: [], activeTabId: null };
  });

  ipcMain.handle('storm:browser-create-tab', (event) => {
    assertTrustedSender(event);
    if (!tabManager) return { ok: false, error: 'Tab manager unavailable.' };
    const created = tabManager.createTab({ activate: true });
    return { ok: Boolean(created), tab: created, state: tabManager.getState() };
  });

  ipcMain.handle('storm:browser-close-tab', (event, tabId) => {
    assertTrustedSender(event);
    if (!tabManager) return { ok: false, error: 'Tab manager unavailable.' };
    if (!isValidTabId(tabId)) return { ok: false, error: 'Invalid tab ID.' };
    return tabManager.closeTab(tabId);
  });

  ipcMain.handle('storm:browser-switch-tab', (event, tabId) => {
    assertTrustedSender(event);
    if (!tabManager) return { ok: false, error: 'Tab manager unavailable.' };
    if (!isValidTabId(tabId)) return { ok: false, error: 'Invalid tab ID.' };
    return tabManager.switchTab(tabId);
  });

  ipcMain.handle('storm:browser-navigate', (event, urlInput) => {
    assertTrustedSender(event);
    if (!tabManager) return { ok: false, error: 'Tab manager unavailable.' };
    if (typeof urlInput !== 'string' || urlInput.length > MAX_URL_INPUT_LENGTH) {
      return { ok: false, error: 'Invalid URL input.' };
    }
    return tabManager.navigateTab(urlInput);
  });

  ipcMain.handle('storm:browser-go-back', (event) => {
    assertTrustedSender(event);
    if (!tabManager) return { ok: false };
    return tabManager.goBack();
  });

  ipcMain.handle('storm:browser-go-forward', (event) => {
    assertTrustedSender(event);
    if (!tabManager) return { ok: false };
    return tabManager.goForward();
  });

  ipcMain.handle('storm:browser-reload', (event) => {
    assertTrustedSender(event);
    if (!tabManager) return { ok: false };
    return tabManager.reloadTab();
  });

  ipcMain.handle('storm:browser-stop-loading', (event) => {
    assertTrustedSender(event);
    if (!tabManager) return { ok: false };
    return tabManager.stopLoading();
  });

  ipcMain.handle('storm:browser-go-home', (event) => {
    assertTrustedSender(event);
    if (!tabManager) return { ok: false };
    return tabManager.goHome();
  });

  ipcMain.handle('storm:browser-search', async (event, payload) => {
    assertTrustedSender(event);
    if (!tabManager) return { ok: false, error: 'Tab manager unavailable.' };
    if (!payload || typeof payload !== 'object') {
      return { ok: false, error: 'Invalid search payload.' };
    }
    const query = typeof payload.query === 'string' ? payload.query.trim() : '';
    if (!query || query.length > 2048) {
      return { ok: false, error: 'Invalid search query.' };
    }
    const category = SUPPORTED_CATEGORIES.has(payload.category) ? payload.category : 'all';
    const append = Boolean(payload.append);
    return tabManager.searchTab(undefined, query, category, { append, pushHistory: !append });
  });

  ipcMain.handle('storm:browser-open-external-search', (event, payload) => {
    assertTrustedSender(event);
    if (!tabManager) return { ok: false, error: 'Tab manager unavailable.' };
    if (!payload || typeof payload !== 'object') {
      return { ok: false, error: 'Invalid search payload.' };
    }
    const query = typeof payload.query === 'string' ? payload.query.trim() : '';
    if (!query || query.length > 2048) {
      return { ok: false, error: 'Invalid search query.' };
    }
    const category = SUPPORTED_CATEGORIES.has(payload.category) ? payload.category : 'all';
    return tabManager.openExternalSearch(query, category);
  });

  ipcMain.handle('storm:browser-set-view-bounds', (event, bounds) => {
    assertTrustedSender(event);
    if (!tabManager) return { ok: false };
    if (
      !bounds ||
      typeof bounds !== 'object' ||
      !Number.isFinite(bounds.x) ||
      !Number.isFinite(bounds.y) ||
      !Number.isFinite(bounds.width) ||
      !Number.isFinite(bounds.height)
    ) {
      return { ok: false, error: 'Invalid bounds arguments.' };
    }
    return tabManager.updateViewBounds(bounds);
  });

  ipcMain.handle('storm:browser-set-views-suppressed', (event, suppressed) => {
    assertTrustedSender(event);
    if (!tabManager) return { ok: false };
    return tabManager.setViewsSuppressed(Boolean(suppressed));
  });

  ipcMain.handle('storm:browser-find-in-page', (event, payload) => {
    assertTrustedSender(event);
    if (!tabManager) return { ok: false, error: 'Tab manager unavailable.' };
    if (!payload || typeof payload !== 'object') {
      return { ok: false, error: 'Invalid find payload.' };
    }
    const query = typeof payload.query === 'string' ? payload.query : '';
    if (query.length > MAX_FIND_QUERY_LENGTH) {
      return { ok: false, error: 'Find query is too long.' };
    }
    return tabManager.findInPage(query, {
      forward: payload.forward !== false,
      findNext: Boolean(payload.findNext),
    });
  });

  ipcMain.handle('storm:browser-stop-find', (event, keepOpen) => {
    assertTrustedSender(event);
    if (!tabManager) return { ok: false };
    return tabManager.stopFindInPage(Boolean(keepOpen));
  });

  ipcMain.handle('storm:browser-set-zoom', (event, action) => {
    assertTrustedSender(event);
    if (!tabManager) return { ok: false };
    if (action === 'in') return tabManager.zoomIn();
    if (action === 'out') return tabManager.zoomOut();
    if (action === 'reset') return tabManager.resetZoom();
    return { ok: false, error: 'Invalid zoom action.' };
  });

  ipcMain.handle('storm:settings-get', (event) => {
    assertTrustedSender(event);
    return {
      defaultSearchEngine: appSettings.defaultSearchEngine,
      searchEngines: Object.values(SEARCH_ENGINES),
      hasNativeSearchProvider: searchService.hasConfiguredProvider(),
    };
  });

  ipcMain.handle('storm:settings-set', (event, partial) => {
    assertTrustedSender(event);
    if (!partial || typeof partial !== 'object') {
      return { ok: false, error: 'Invalid settings payload.' };
    }
    if (partial.defaultSearchEngine !== undefined) {
      if (!isValidSearchEngine(partial.defaultSearchEngine)) {
        return { ok: false, error: 'Unsupported search engine.' };
      }
      const next = saveSettings({
        ...appSettings,
        defaultSearchEngine: partial.defaultSearchEngine,
      });
      searchService.setDefaultSearchEngine(next.defaultSearchEngine);
      if (tabManager) {
        tabManager.setDefaultSearchEngine(next.defaultSearchEngine);
      }
    }
    return {
      ok: true,
      settings: {
        defaultSearchEngine: appSettings.defaultSearchEngine,
        searchEngines: Object.values(SEARCH_ENGINES),
        hasNativeSearchProvider: searchService.hasConfiguredProvider(),
      },
    };
  });
}

app.whenReady().then(() => {
  appSettings = loadSettings();
  searchService.setDefaultSearchEngine(appSettings.defaultSearchEngine);
  configureSessionSecurity();
  registerIpcHandlers();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
