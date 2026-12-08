const path = require('path');
const { pathToFileURL } = require('url');
const { app, BrowserWindow, WebContentsView, ipcMain, session } = require('electron');

const isDev = process.env.NODE_ENV === 'development';
const DEV_SERVER_URL = 'http://localhost:5173';
const DIST_INDEX_PATH = path.join(__dirname, '..', 'dist', 'index.html');
const DIST_INDEX_URL = pathToFileURL(DIST_INDEX_PATH).href;

/** @type {BrowserWindow | null} */
let mainWindow = null;

/**
 * Reserved architecture state for future WebContentsView integration.
 * Tabs and live web content views will attach to mainWindow.contentView in a later milestone.
 */
const viewHostConfig = {
  supported: typeof WebContentsView === 'function',
  chromeTopOffsetPx: 44,
  activeViewCount: 0,
};

/**
 * Verify that an IPC message originated from the trusted application UI window.
 * Prevents untrusted origins or frames from invoking main-process handlers.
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
 * Compute reserved content bounds below the custom browser titlebar
 * for future WebContentsView placement.
 */
function getReservedViewportBounds(win) {
  const [width, height] = win.getContentSize();
  const y = viewHostConfig.chromeTopOffsetPx;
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
    ? "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' http://localhost:5173 ws://localhost:5173; object-src 'none'; frame-src 'none';"
    : "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-src 'none';";

  defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [cspPolicy],
      },
    });
  });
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
  };

  mainWindow.on('maximize', emitMaximizeState);
  mainWindow.on('unmaximize', emitMaximizeState);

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
    if (!isTrustedSender(event)) {
      throw new Error('Unauthorized IPC sender');
    }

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
        supported: viewHostConfig.supported,
        reservedBounds: mainWindow ? getReservedViewportBounds(mainWindow) : null,
      },
    };
  });

  ipcMain.handle('storm:ping', (event) => {
    if (!isTrustedSender(event)) {
      throw new Error('Unauthorized IPC sender');
    }
    return { ok: true, timestamp: Date.now() };
  });

  ipcMain.handle('storm:window-is-maximized', (event) => {
    if (!isTrustedSender(event)) {
      throw new Error('Unauthorized IPC sender');
    }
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
}

app.whenReady().then(() => {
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
