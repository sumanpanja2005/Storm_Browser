const { contextBridge, ipcRenderer } = require('electron');

const MAXIMIZE_CHANNEL = 'storm:window-maximized-changed';
const BROWSER_STATE_CHANNEL = 'storm:browser-state-changed';

/**
 * Strictly scoped bridge exposed to the React shell renderer.
 * No Node.js APIs, raw ipcRenderer, or arbitrary channel access are exposed.
 */
const stormAPI = Object.freeze({
  getAppInfo: () => ipcRenderer.invoke('storm:get-app-info'),
  ping: () => ipcRenderer.invoke('storm:ping'),
  windowControls: Object.freeze({
    minimize: () => ipcRenderer.send('storm:window-minimize'),
    toggleMaximize: () => ipcRenderer.send('storm:window-toggle-maximize'),
    close: () => ipcRenderer.send('storm:window-close'),
    isMaximized: () => ipcRenderer.invoke('storm:window-is-maximized'),
    onMaximizeChange: (callback) => {
      if (typeof callback !== 'function') {
        return () => {};
      }
      const listener = (_event, isMaximized) => callback(Boolean(isMaximized));
      ipcRenderer.on(MAXIMIZE_CHANNEL, listener);
      return () => {
        ipcRenderer.removeListener(MAXIMIZE_CHANNEL, listener);
      };
    },
  }),
  browser: Object.freeze({
    createTab: () => ipcRenderer.invoke('storm:browser-create-tab'),
    closeTab: (tabId) => ipcRenderer.invoke('storm:browser-close-tab', tabId),
    switchTab: (tabId) => ipcRenderer.invoke('storm:browser-switch-tab', tabId),
    navigate: (url) => ipcRenderer.invoke('storm:browser-navigate', url),
    goBack: () => ipcRenderer.invoke('storm:browser-go-back'),
    goForward: () => ipcRenderer.invoke('storm:browser-go-forward'),
    reload: () => ipcRenderer.invoke('storm:browser-reload'),
    stopLoading: () => ipcRenderer.invoke('storm:browser-stop-loading'),
    goHome: () => ipcRenderer.invoke('storm:browser-go-home'),
    search: (payload) => ipcRenderer.invoke('storm:browser-search', payload),
    openExternalSearch: (payload) =>
      ipcRenderer.invoke('storm:browser-open-external-search', payload),
    getTabs: () => ipcRenderer.invoke('storm:browser-get-tabs'),
    setViewBounds: (bounds) => ipcRenderer.invoke('storm:browser-set-view-bounds', bounds),
    setViewsSuppressed: (suppressed) =>
      ipcRenderer.invoke('storm:browser-set-views-suppressed', Boolean(suppressed)),
    onStateChanged: (callback) => {
      if (typeof callback !== 'function') {
        return () => {};
      }
      const listener = (_event, state) => callback(state);
      ipcRenderer.on(BROWSER_STATE_CHANNEL, listener);
      return () => {
        ipcRenderer.removeListener(BROWSER_STATE_CHANNEL, listener);
      };
    },
  }),
});

contextBridge.exposeInMainWorld('stormAPI', stormAPI);
