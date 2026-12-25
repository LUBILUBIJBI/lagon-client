'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lagonConsole', {
  getLogs: () => ipcRenderer.invoke('console:get'),
  clear: () => ipcRenderer.invoke('console:clear'),
  close: () => window.close(),
  onLog: (callback) => {
    const listener = (_event, entry) => callback(entry);
    ipcRenderer.on('console:log', listener);
    return () => ipcRenderer.removeListener('console:log', listener);
  },
  onCleared: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('console:cleared', listener);
    return () => ipcRenderer.removeListener('console:cleared', listener);
  },
  onState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('console:state', listener);
    return () => ipcRenderer.removeListener('console:state', listener);
  }
});
