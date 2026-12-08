const { contextBridge, ipcRenderer } = require('electron');

const MAXIMIZE_CHANNEL = 'storm:window-maximized-changed';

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
});

contextBridge.exposeInMainWorld('stormAPI', stormAPI);
