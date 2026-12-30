'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function on(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('lagon', {
  // config & system
  getConfig: () => ipcRenderer.invoke('config:get'),
  setConfig: (patch) => ipcRenderer.invoke('config:set', patch),
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  getAssetUrls: () => ipcRenderer.invoke('assets:urls'),
  getSystemInfo: () => ipcRenderer.invoke('system:info'),
  getPathsInfo: () => ipcRenderer.invoke('paths:info'),
  openExternal: (url) => ipcRenderer.invoke('shell:open', url),
  copyText: (text) => ipcRenderer.invoke('app:copy-text', text),
  pickFolder: () => ipcRenderer.invoke('dialog:pickFolder'),
  openFolder: (which) => ipcRenderer.invoke('folder:open', which),
  getScreenshots: () => ipcRenderer.invoke('extras:screenshots'),
  openScreenshot: (filePath) => ipcRenderer.invoke('extras:open-screenshot', filePath),

  // versions
  getCatalog: () => ipcRenderer.invoke('versions:catalog'),
  installVersion: (mcVersion, fabric) => ipcRenderer.invoke('versions:install', { mcVersion, fabric: !!fabric }),
  selectVersion: (key) => ipcRenderer.invoke('versions:select', key),
  onTaskProgress: (callback) => on('task:progress', callback),

  // game
  getGameState: () => ipcRenderer.invoke('game:state'),
  launchGame: () => ipcRenderer.invoke('game:launch'),
  stopGame: () => ipcRenderer.invoke('game:stop'),
  cancelLaunch: () => ipcRenderer.invoke('launch:cancel'),
  onGameState: (callback) => on('game:state', callback),
  onGameLog: (callback) => on('game:log', callback),

  // Updates
  getUpdateStatus: () => ipcRenderer.invoke('update:status'),
  checkForUpdates: (force) => ipcRenderer.invoke('update:check', !!force),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  applyUpdate: () => ipcRenderer.invoke('update:apply'),
  onUpdateAvailable: (callback) => on('update:available', callback),
  onUpdateProgress: (callback) => on('update:progress', callback),

  // Mods
  listMods: (key) => ipcRenderer.invoke('mods:list', key),
  searchModrinth: (query, mcVersion, opts) => ipcRenderer.invoke('mods:search', query, mcVersion, opts || {}),
  getModVersions: (projectId, mcVersion, loader, opts) => ipcRenderer.invoke('mods:versions', projectId, mcVersion, loader, opts || {}),
  installModrinth: (args) => ipcRenderer.invoke('mods:install-modrinth', args),
  pickLocalMods: () => ipcRenderer.invoke('mods:install-local'),
  removeMod: (args) => ipcRenderer.invoke('mods:remove', args),
  toggleMod: (args) => ipcRenderer.invoke('mods:toggle', args),
  openModsFolder: (key) => ipcRenderer.invoke('mods:open-folder', key),
  showConsole: () => ipcRenderer.invoke('console:open'),
  checkContentUpdates: (key) => ipcRenderer.invoke('content:check', key),
  setContentVersion: (args) => ipcRenderer.invoke('content:set-version', args || {}),

  // Modpacks (Modrinth)
  listModpacks: () => ipcRenderer.invoke('modpacks:list'),
  searchModpacks: (query) => ipcRenderer.invoke('modpacks:search', query),
  installModpack: (args) => ipcRenderer.invoke('modpacks:install', args),
  removeModpack: (key) => ipcRenderer.invoke('modpacks:remove', key),
  searchModpackContent: (args) => ipcRenderer.invoke('modpacks:search-content', args || {}),
  resolveCurseForgeContent: (args) => ipcRenderer.invoke('modpacks:cf-resolve', args || {}),
  createModpack: (args) => ipcRenderer.invoke('modpacks:create', args || {}),
  setModpackLagon: (key, enabled) => ipcRenderer.invoke('modpacks:set-lagon', { key, enabled: !!enabled }),
  getGiftPacks: () => ipcRenderer.invoke('modpacks:gifts'),
  createGiftPack: (giftId) => ipcRenderer.invoke('modpacks:create-gift', giftId),

  // Charakter (Skin & Cape)
  setCharacter: (patch) => ipcRenderer.invoke('character:set', patch),
  pickCharacterPng: (kind) => ipcRenderer.invoke('character:pick-png', kind),
  fetchOfficialSkin: () => ipcRenderer.invoke('character:fetch-official'),
  uploadSkin: () => ipcRenderer.invoke('character:upload-skin'),
  browseSkins: () => ipcRenderer.invoke('character:browse-skins'),

  // Microsoft login
  msStart: () => ipcRenderer.invoke('auth:ms-start'),
  msCancel: () => ipcRenderer.invoke('auth:ms-cancel'),
  logout: () => ipcRenderer.invoke('auth:logout'),
  onMsDone: (callback) => on('auth:ms-done', callback),

  // Lagon Social (Account, Freunde, Chat)
  socialInfo: (opts) => ipcRenderer.invoke('social:info', opts || {}),
  socialAuth: (payload) => ipcRenderer.invoke('social:auth', payload || {}),
  socialLogout: () => ipcRenderer.invoke('social:logout'),
  socialSync: (payload) => ipcRenderer.invoke('social:sync', payload || {}),
  socialMessages: (payload) => ipcRenderer.invoke('social:messages', payload || {}),
  socialSend: (payload) => ipcRenderer.invoke('social:send', payload || {}),
  socialDelete: (id) => ipcRenderer.invoke('social:delete', id),
  socialRead: (payload) => ipcRenderer.invoke('social:read', payload || {}),
  socialFriend: (payload) => ipcRenderer.invoke('social:friend', payload || {}),
  socialStatus: (payload) => ipcRenderer.invoke('social:status', payload || {}),

  requestAttention: () => ipcRenderer.send('app:attention'),

  // window controls
  minimize: () => ipcRenderer.send('win:minimize'),
  toggleMaximize: () => ipcRenderer.send('win:toggle-maximize'),
  close: () => ipcRenderer.send('win:close'),
  onMaximized: (callback) => on('win:maximized', callback)
});
