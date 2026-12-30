'use strict';

const { app, BrowserWindow, ipcMain, Menu, shell, clipboard, dialog, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const zlib = require('zlib');
const { Store, DEFAULT_CLIENT_ID } = require('./store');
const paths = require('./paths');
const mojang = require('./mojang');
const auth = require('./auth');
const character = require('./character');
const mods = require('./mods');
const content = require('./content');
const modpackLib = require('./modpacks');
const updater = require('./updater');
const { createSocialManager } = require('./social');
const { installInstance } = require('./installer');
const { spawn } = require('child_process');
const { launchGame, resolveMemoryMb } = require('./launch');

const argv = process.argv.slice(1);
const hasFlag = (flag) => argv.includes(flag);
const argValue = (prefix) => {
  const hit = argv.find((a) => a.startsWith(prefix + '='));
  return hit ? hit.slice(prefix.length + 1) : null;
};

const SMOKE = hasFlag('--smoke');
const SMOKE_OUT = argValue('--smoke-out');
const DATA_DIR = argValue('--data-dir');

if (DATA_DIR) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  app.setPath('userData', DATA_DIR);
}
app.setName('Lagon Client');
if (process.platform === 'win32') app.setAppUserModelId('client.lagon.launcher');

/** @type {BrowserWindow | null} */
let win = null;
/** @type {Store | null} */
let store = null;
let runningGame = null;
let launchStoppedReason = null;
let launchingGame = null;
let launchCancelToken = { cancelled: false };
let gameLogCount = 0;
let gameLogWindowStart = 0;
let msLoginSession = null;
let social = null;
const SOCIAL_PORT = Number(argValue('--social-port')) || (SMOKE ? 47831 : 47821);
const tasks = new Map();
const updateState = { checked: false, available: false, info: null, downloading: false, progress: 0, downloaded: null, error: null, applied: false };
/** Wird in registerIpc gesetzt; createWindow liegt außerhalb und darf die Funktion nicht direkt aufrufen. */
let triggerBackgroundUpdateCheck = null;

// ---------------------------------------------------------------------------
// Konsole (eigenes Fenster mit Live-Logs)
// ---------------------------------------------------------------------------
/** @type {BrowserWindow | null} */
let consoleWin = null;
let consoleLogs = [];
const CONSOLE_LOG_MAX = 4000;
let consoleState = { running: false, launching: false, pid: null, version: null, phase: 'idle', label: 'Bereit' };

function consoleTr(de, en, zh) {
  const lang = (store && store.data && store.data.language) || 'de';
  return lang === 'de' ? de : lang === 'zh' ? zh : en;
}

function pushConsoleLog(line, kind = 'game') {
  const text = String(line == null ? '' : line).replace(/\r$/, '');
  if (!text) return;
  const entry = { t: Date.now(), line: text.length > 4000 ? text.slice(0, 4000) + '…' : text, kind };
  consoleLogs.push(entry);
  if (consoleLogs.length > CONSOLE_LOG_MAX) consoleLogs.splice(0, consoleLogs.length - CONSOLE_LOG_MAX);
  if (consoleWin && !consoleWin.isDestroyed()) {
    try { consoleWin.webContents.send('console:log', entry); } catch { /* ignore */ }
  }
}

function broadcastConsoleState(patch) {
  consoleState = { ...consoleState, ...patch };
  if (consoleWin && !consoleWin.isDestroyed()) {
    try { consoleWin.webContents.send('console:state', consoleState); } catch { /* ignore */ }
  }
}

function resetConsoleLogs(initialLines = []) {
  consoleLogs = [];
  if (consoleWin && !consoleWin.isDestroyed()) {
    try { consoleWin.webContents.send('console:cleared'); } catch { /* ignore */ }
  }
  for (const line of initialLines) pushConsoleLog(line, 'launcher');
}

function createConsoleWindow() {
  if (consoleWin && !consoleWin.isDestroyed()) {
    if (consoleWin.isMinimized()) consoleWin.restore();
    consoleWin.show();
    consoleWin.focus();
    return consoleWin;
  }
  consoleWin = new BrowserWindow({
    width: 900,
    height: 500,
    minWidth: 560,
    minHeight: 300,
    show: false,
    frame: true,
    autoHideMenuBar: true,
    minimizable: true,
    maximizable: true,
    resizable: true,
    skipTaskbar: false,
    center: true,
    backgroundColor: '#0b0507',
    title: 'Lagon Console',
    icon: assetPath('icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'console-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      backgroundThrottling: false
    }
  });
  consoleWin.setMenuBarVisibility(false);
  consoleWin.once('ready-to-show', () => {
    if (consoleWin && !consoleWin.isDestroyed()) { consoleWin.show(); consoleWin.focus(); }
  });
  consoleWin.on('closed', () => { consoleWin = null; });
  consoleWin.webContents.on('did-finish-load', () => {
    if (consoleWin && !consoleWin.isDestroyed()) {
      try { consoleWin.webContents.send('console:state', consoleState); } catch { /* ignore */ }
    }
  });
  consoleWin.loadFile(path.join(__dirname, '..', 'console', 'index.html'));
  return consoleWin;
}

function appRoot() {
  const dir = path.join(__dirname, '..', '..');
  return dir;
}

function assetPath(name) {
  const packed = path.join(__dirname, '..', '..', 'assets', name);
  if (fs.existsSync(packed)) return packed;
  const unpacked = process.resourcesPath ? path.join(process.resourcesPath, 'lagon-assets', name) : packed;
  return fs.existsSync(unpacked) ? unpacked : packed;
}

function assetUrl(name) {
  const packed = path.join(__dirname, '..', '..', 'assets', name);
  if (fs.existsSync(packed)) return '../'.repeat(3) + 'assets/' + name;
  if (process.resourcesPath) return 'file:///' + path.join(process.resourcesPath, 'lagon-assets', name).replace(/\\/g, '/');
  return '../'.repeat(3) + 'assets/' + name;
}

function assetDataUrl(name) {
  for (const p of [path.join(__dirname, '..', '..', 'assets', name), process.resourcesPath ? path.join(process.resourcesPath, 'lagon-assets', name) : null]) {
    if (p && fs.existsSync(p)) {
      try {
        const ext = path.extname(name).toLowerCase();
        const mime = ext === '.svg' ? 'image/svg+xml' : (ext === '.ico' ? 'image/x-icon' : 'image/png');
        return `data:${mime};base64,` + fs.readFileSync(p).toString('base64');
      } catch { /* ignore */ }
    }
  }
  return null;
}

function send(channel, payload) {
  if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
    win.webContents.send(channel, payload);
  }
}

function hasPlayed120Save(gameDir) {
  try {
    const savesDir = path.join(gameDir, 'saves');
    if (!fs.existsSync(savesDir)) return false;
    for (const entry of fs.readdirSync(savesDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const levelFile = path.join(savesDir, entry.name, 'level.dat');
      if (!fs.existsSync(levelFile)) continue;
      let buf = null;
      try { buf = zlib.gunzipSync(fs.readFileSync(levelFile)); } catch { try { buf = fs.readFileSync(levelFile); } catch { buf = null; } }
      if (!buf) continue;
      const needle = Buffer.from([0x03, 0x00, 0x0b, ...Buffer.from('DataVersion')]);
      const idx = buf.indexOf(needle);
      if (idx >= 0 && idx + 18 <= buf.length) {
        const dv = buf.readInt32BE(idx + 14);
        // 1.20 (3463), 1.20.1 (3465), 1.20.2 (3578), 1.20.3/4 (3698/3700), 1.20.5/6 (3837/3839)
        if (dv >= 3463 && dv <= 3839) return true;
      }
    }
  } catch { /* ignore */ }
  return false;
}

function markPlayedVersion(info) {
  if (!store || !info) return;
  try {
    const ver = String(info.mcVersion || info.version || info.id || '').trim();
    if (!ver) return;
    const prev = store.data.playedVersions && typeof store.data.playedVersions === 'object' ? store.data.playedVersions : {};
    const next = { ...prev, [ver]: new Date().toISOString() };
    store.set({ playedVersions: next });
  } catch { /* ignore */ }
}

function ensurePlayedVersionHistory() {
  if (!store) return;
  try {
    const prev = store.data.playedVersions && typeof store.data.playedVersions === 'object' ? store.data.playedVersions : {};
    const has120 = Object.keys(prev).some((v) => String(v).startsWith('1.20'));
    if (!has120 && hasPlayed120Save(paths.resolveGameDir(store.data))) {
      store.set({ playedVersions: { ...prev, '1.20': new Date().toISOString() } });
    }
  } catch { /* ignore */ }
}

function publicConfig() {
  const data = JSON.parse(JSON.stringify(store.data));
  if (data.profile && data.profile.type === 'microsoft') {
    delete data.profile.accessToken;
    delete data.profile.refreshToken;
    delete data.profile.msAccessExpiresAt;
  }
  if (data.lagonAccount) {
    data.lagonAccount = { username: data.lagonAccount.username || null };
  }
  return data;
}

function refreshInstalled() {
  let changed = false;
  const gameDir = paths.resolveGameDir(store.data);
  const installed = store.data.installed || (store.data.installed = {});
  for (const key of Object.keys(installed)) {
    const instFile = path.join(gameDir, 'versions', key, 'instance.json');
    if (!fs.existsSync(instFile)) {
      delete installed[key];
      changed = true;
    }
  }
  // pick up instances that exist on disk but are missing in the config
  try {
    const versionsDir = path.join(gameDir, 'versions');
    for (const entry of fs.readdirSync(versionsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      let inst = null;
      try { inst = JSON.parse(fs.readFileSync(path.join(versionsDir, entry.name, 'instance.json'), 'utf8')); } catch { inst = null; }
      if (!inst || !inst.mcVersion) continue;
      const base = {
        id: entry.name,
        mcVersion: inst.mcVersion,
        fabric: !!inst.fabric,
        loaderVersion: inst.loaderVersion || null,
        installedAt: inst.installedAt || new Date().toISOString()
      };
      if (inst.modpack) base.modpack = inst.modpack;
      if (inst.isolation) base.isolation = inst.isolation;
      if (typeof inst.lagonMods === 'boolean') base.lagonMods = inst.lagonMods;
      const prev = installed[entry.name];
      if (!prev) { installed[entry.name] = base; changed = true; }
      else if (JSON.stringify(prev) !== JSON.stringify(base)) { installed[entry.name] = base; changed = true; }
    }
  } catch { /* versions dir does not exist yet */ }
  const keys = Object.keys(installed);
  if (store.data.selectedVersion && !installed[store.data.selectedVersion]) {
    store.data.selectedVersion = null;
    changed = true;
  }
  if (!store.data.selectedVersion && keys.length) {
    keys.sort((a, b) => String(installed[b].installedAt || '').localeCompare(String(installed[a].installedAt || '')));
    store.data.selectedVersion = keys[0];
    changed = true;
  }
  if (changed) store.save();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 1000,
    minHeight: 660,
    frame: false,
    show: false,
    backgroundColor: '#070b14',
    title: 'Lagon Client',
    icon: assetPath('icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      backgroundThrottling: false
    }
  });

  win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => {
    if (!win) return;
    win.show();
    if (!SMOKE && !hasFlag('--no-update-check')) {
      setTimeout(() => {
        if (!win || win.isDestroyed()) return;
        if (triggerBackgroundUpdateCheck) triggerBackgroundUpdateCheck();
      }, 2500);
    }
  });
  win.on('focus', () => { try { win.flashFrame(false); } catch { /* ignore */ } });
  win.on('maximize', () => win && win.webContents.send('win:maximized', true));
  win.on('unmaximize', () => win && win.webContents.send('win:maximized', false));
  win.on('closed', () => {
    win = null;
    if (consoleWin && !consoleWin.isDestroyed()) {
      try { consoleWin.close(); } catch { /* ignore */ }
    }
  });

  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

function registerIpc() {
  ipcMain.handle('config:get', () => {
    refreshInstalled();
    return publicConfig();
  });

  ipcMain.handle('config:set', (_event, patch) => {
    if (!patch || typeof patch !== 'object') return publicConfig();
    const clean = {};
    if (typeof patch.language === 'string' && ['de', 'en', 'zh', 'es', 'fr', 'pt', 'ru', 'ja', 'ko'].includes(patch.language)) clean.language = patch.language;
    if ('profile' in patch) {
      if (patch.profile === null) clean.profile = null;
      else if (patch.profile && patch.profile.type === 'offline') {
        const name = String(patch.profile.name || '').trim();
        if (name.length >= 3 && name.length <= 16 && /^[A-Za-z0-9_.]+$/.test(name)) {
          clean.profile = { type: 'offline', name };
        }
      }
    }
    if ('gameDir' in patch) {
      clean.gameDir = typeof patch.gameDir === 'string' && patch.gameDir.trim() ? patch.gameDir.trim() : null;
    }
    if (patch.memory && typeof patch.memory === 'object') {
      clean.memory = {};
      if ('auto' in patch.memory) clean.memory.auto = !!patch.memory.auto;
      if ('mb' in patch.memory) {
        const mb = Number(patch.memory.mb);
        clean.memory.mb = Number.isFinite(mb) && mb > 0 ? Math.round(mb) : null;
      }
    }
    if ('clientId' in patch) {
      clean.clientId = typeof patch.clientId === 'string' && patch.clientId.trim() ? patch.clientId.trim() : DEFAULT_CLIENT_ID;
    }
    if ('showConsole' in patch) {
      clean.showConsole = !!patch.showConsole;
    }
    if (typeof patch.visualQuality === 'string' && ['off', 'low', 'medium', 'high', 'max'].includes(patch.visualQuality)) {
      clean.visualQuality = patch.visualQuality;
    }
    if ('socialServerUrl' in patch) {
      const raw = typeof patch.socialServerUrl === 'string' ? patch.socialServerUrl.trim().replace(/\/+$/, '') : '';
      if (!raw) clean.socialServerUrl = '';
      else {
        let valid = false;
        try {
          const u = new URL(raw);
          valid = (u.protocol === 'http:' || u.protocol === 'https:') && !!u.hostname && raw.length <= 200;
        } catch { valid = false; }
        if (!valid) throw new Error('Invalid social server URL (use http:// or https://).');
        clean.socialServerUrl = raw;
      }
    }
    if ('selectedVersion' in patch) {
      const key = patch.selectedVersion;
      if (key === null || (store.data.installed && store.data.installed[key])) clean.selectedVersion = key;
    }
    store.set(clean);
    if ('language' in clean && consoleWin && !consoleWin.isDestroyed()) {
      try { consoleWin.webContents.send('console:lang', clean.language); } catch { /* ignore */ }
    }
    if ('gameDir' in clean) {
      refreshInstalled();
      return publicConfig();
    }
    return publicConfig();
  });

  ipcMain.on('app:attention', () => {
    if (win && !win.isDestroyed()) {
      try { win.flashFrame(true); } catch { /* ignore */ }
    }
  });

  ipcMain.handle('app:copy-text', (_event, text) => {
    try { clipboard.writeText(String(text == null ? '' : text)); return true; } catch { return false; }
  });

  ipcMain.handle('assets:urls', () => ({
    icon: assetUrl('icon-32.png'),
    logo: assetUrl('lagon-icon-white.svg'),
    iconData: assetDataUrl('icon-32.png'),
    logoData: assetDataUrl('lagon-icon-white.svg')
  }));

  // -------------------------------------------------------------------------
  // Modpacks (Modrinth, Fabric, isolierte Instanz)
  // -------------------------------------------------------------------------
  ipcMain.handle('modpacks:list', () => {
    refreshInstalled();
    const packs = [];
    for (const [key, info] of Object.entries(store.data.installed || {})) {
      if (info && info.modpack) packs.push({ key, ...info.modpack, mcVersion: info.mcVersion, fabric: !!info.fabric, isolation: !!info.isolation, lagonMods: info.lagonMods !== false });
    }
    return packs;
  });

  ipcMain.handle('modpacks:gifts', () => modpackLib.GIFT_PACKS.map((g) => ({
    id: g.id,
    name: g.name,
    mcVersion: g.mcVersion,
    mods: g.items.length,
    items: g.items.map((i) => i.title)
  })));

  ipcMain.handle('modpacks:search', async (_event, query) => {
    return modpackLib.searchModrinth(String(query || ''));
  });

  ipcMain.handle('modpacks:search-content', async (_event, args) => {
    return modpackLib.searchContent(
      String((args && args.projectType) || 'mod'),
      String((args && args.query) || ''),
      (args && args.mcVersion) || null,
      { limit: (args && args.limit) || 24, offset: (args && args.offset) || 0 }
    );
  });

  ipcMain.handle('modpacks:cf-resolve', async (_event, args) => {
    return mods.resolveCurseForge(
      String((args && args.input) || ''),
      (args && args.mcVersion) || null,
      (args && args.projectType) || null
    );
  });

  ipcMain.handle('modpacks:set-lagon', (_event, args) => {
    const key = args && args.key;
    refreshInstalled();
    const info = key && store.data.installed ? store.data.installed[key] : null;
    if (!info) throw new Error('Modpack nicht gefunden.');
    const enabled = !(args && args.enabled === false);
    info.lagonMods = enabled;
    store.save();
    try {
      const gameDir = paths.resolveGameDir(store.data);
      const instFile = path.join(gameDir, 'versions', key, 'instance.json');
      if (fs.existsSync(instFile)) {
        const inst = JSON.parse(fs.readFileSync(instFile, 'utf8'));
        inst.lagonMods = enabled;
        fs.writeFileSync(instFile, JSON.stringify(inst, null, 2), 'utf8');
      }
    } catch { /* egal */ }
    return publicConfig();
  });

  ipcMain.handle('modpacks:create', async (_event, args) => {
    const name = String((args && args.name) || '').trim();
    const mcVersion = String((args && args.mcVersion) || '').trim();
    const items = Array.isArray(args && args.items) ? args.items : [];
    const taskId = 'pack:create';
    const emit = (p) => send('task:progress', { taskId, kind: 'modpack', ...p });
    const gameDir = paths.resolveGameDir(store.data);
    const result = await modpackLib.createCustomModpack({
      gameDir,
      name,
      mcVersion,
      items,
      includeFabricApi: !(args && args.includeFabricApi === false),
      includeLagonMods: !(args && args.includeLagonMods === false),
      emit
    });
    store.data.installed[result.key] = {
      id: result.key,
      mcVersion: result.mcVersion,
      fabric: true,
      loaderVersion: result.loaderVersion || null,
      installedAt: new Date().toISOString(),
      modpack: result.modpack,
      isolation: true,
      lagonMods: result.lagonMods !== false
    };
    store.data.selectedVersion = result.key;
    store.save();
    return { ...result, instance: store.data.installed[result.key], config: publicConfig() };
  });

  ipcMain.handle('modpacks:create-gift', async (_event, giftId) => {
    const gift = modpackLib.getGiftPack(String(giftId || ''));
    if (!gift) throw new Error('Geschenk-Modpack nicht gefunden.');
    const taskId = 'gift:' + gift.id;
    const emit = (p) => send('task:progress', { taskId, kind: 'gift', giftId: gift.id, ...p });
    const gameDir = paths.resolveGameDir(store.data);
    const result = await modpackLib.createCustomModpack({
      gameDir,
      name: gift.name,
      mcVersion: gift.mcVersion,
      items: gift.items,
      includeFabricApi: true,
      includeLagonMods: true,
      gift: gift.id,
      emit
    });
    store.data.installed[result.key] = {
      id: result.key,
      mcVersion: result.mcVersion,
      fabric: true,
      loaderVersion: result.loaderVersion || null,
      installedAt: new Date().toISOString(),
      modpack: result.modpack,
      isolation: true,
      lagonMods: true
    };
    store.data.selectedVersion = result.key;
    store.save();
    return { ...result, instance: store.data.installed[result.key], config: publicConfig() };
  });

  ipcMain.handle('modpacks:install', async (_event, args) => {
    const projectId = String((args && args.projectId) || '').trim();
    const slug = String((args && args.slug) || '').trim();
    if (!projectId && !slug) throw new Error('Kein Modpack angegeben.');
    const emit = (p) => send('task:progress', { taskId: `pack:${projectId}`, kind: 'modpack', projectId, ...p });
    const gameDir = paths.resolveGameDir(store.data);
    const result = await modpackLib.installModpack({ gameDir, project: { projectId, slug }, emit, httpPost: (u, body) => fetchBuffer(u, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) }) });
    store.data.installed[result.key] = {
      id: result.key,
      mcVersion: result.mcVersion,
      fabric: true,
      loaderVersion: result.loaderVersion || null,
      installedAt: new Date().toISOString(),
      modpack: result.modpack,
      isolation: result.isolation,
      lagonMods: result.lagonMods !== false
    };
    store.data.selectedVersion = result.key;
    store.save();
    return { ...result, config: publicConfig() };
  });

  ipcMain.handle('modpacks:remove', async (_event, key) => {
    refreshInstalled();
    const info = key && store.data.installed ? store.data.installed[key] : null;
    if (!info) throw new Error('Modpack nicht gefunden.');
    if (!info.modpack) throw new Error('Diese Instanz ist kein Modpack.');
    if (runningGame) throw new Error('Bitte beende zuerst das laufende Spiel.');
    const gameDir = paths.resolveGameDir(store.data);
    const instDir = path.join(gameDir, 'versions', key);
    const resolved = path.resolve(instDir);
    if (resolved.startsWith(path.resolve(path.join(gameDir, 'versions')) + path.sep)) {
      fs.rmSync(resolved, { recursive: true, force: true });
    }
    delete store.data.installed[key];
    if (store.data.selectedVersion === key) {
      store.data.selectedVersion = Object.keys(store.data.installed)[0] || null;
    }
    store.save();
    return publicConfig();
  });

  // -------------------------------------------------------------------------
  // Updates (GitHub Releases)
  // -------------------------------------------------------------------------
  function updateStatus() {
    return {
      current: app.getVersion(),
      checked: updateState.checked,
      available: updateState.available,
      version: updateState.info ? updateState.info.version : null,
      url: updateState.info ? updateState.info.url : null,
      size: updateState.info ? updateState.info.size : null,
      downloading: updateState.downloading,
      progress: updateState.progress,
      downloaded: !!updateState.downloaded,
      applied: updateState.applied,
      error: updateState.error
    };
  }

  ipcMain.handle('update:status', () => updateStatus());

  async function checkForUpdates(force) {
    if (updateState.checked && !force) return updateStatus();
    const repo = updater.resolveRepo(app, appRoot());
    if (!repo) {
      updateState.checked = true;
      updateState.error = null;
      updateState.repoMissing = true;
      return updateStatus();
    }
    updateState.repoMissing = false;
    try {
      const res = await updater.checkForUpdate({ currentVersion: app.getVersion(), repo });
      updateState.checked = true;
      updateState.repoMissing = false;
      updateState.error = null;
      if (res.available) {
        updateState.available = true;
        updateState.info = res;
      } else {
        updateState.available = false;
      }
    } catch (err) {
      updateState.checked = true;
      updateState.error = err && err.message ? err.message : String(err);
    }
    return updateStatus();
  }

  async function checkUpdateInBackground() {
    if (updateState.checked) return;
    if (!updater.canSelfUpdate()) return;
    const status = await checkForUpdates(false);
    if (status.available) send('update:available', status);
  }
  triggerBackgroundUpdateCheck = checkUpdateInBackground;

  ipcMain.handle('update:check', (_event, force) => checkForUpdates(!!force));

  ipcMain.handle('update:download', async () => {
    if (!updateState.available || !updateState.info) throw new Error('Kein Update verfügbar.');
    if (updateState.downloading) throw new Error('Update wird bereits geladen.');
    const exe = updater.launcherExePath();
    if (!updater.canSelfUpdate()) {
      throw new Error('Updates gehen nur in der installierten oder portablen Lagon-App (nicht im Entwicklungsmodus).');
    }
    updateState.downloading = true;
    updateState.progress = 0;
    updateState.error = null;
    const startedAt = Date.now();
    let lastSent = 0;
    try {
      const res = await updater.downloadUpdate(updateState.info, {
        currentExePath: exe,
        onProgress: (got, total) => {
          const now = Date.now();
          if (now - lastSent > 250 || got >= total) {
            lastSent = now;
            updateState.progress = total ? Math.min(100, Math.round((got / total) * 100)) : 0;
            send('update:progress', { progress: updateState.progress, got, total });
          }
        }
      });
      updateState.downloaded = res.file;
      updateState.downloading = false;
      updateState.progress = 100;
      send('update:progress', { progress: 100, done: true, elapsedMs: Date.now() - startedAt });
      return updateStatus();
    } catch (err) {
      updateState.downloading = false;
      updateState.error = err && err.message ? err.message : String(err);
      throw err;
    }
  });

  ipcMain.handle('update:apply', () => {
    if (!updateState.downloaded) throw new Error('Update wurde noch nicht geladen.');
    const exe = updater.launcherExePath();
    const mode = updateState.info && updateState.info.mode ? updateState.info.mode : undefined;
    const ok = updater.applyUpdateOnExit(exe, updateState.downloaded, true, { mode, pid: process.pid });
    if (ok) {
      updateState.applied = true;
      setTimeout(() => app.quit(), 200);
    }
    return ok;
  });

  ipcMain.handle('app:info', () => ({
    name: 'Lagon Client',
    version: app.getVersion(),
    smoke: SMOKE,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node
  }));

  ipcMain.handle('system:info', () => ({
    totalMemMb: Math.round(os.totalmem() / 1048576),
    freeMemMb: Math.round(os.freemem() / 1048576),
    cpus: os.cpus().length,
    platform: process.platform,
    arch: process.arch,
    autoMemoryMb: resolveMemoryMb({ memory: { auto: true } })
  }));

  ipcMain.handle('paths:info', () => ({
    defaultGameDir: paths.defaultGameDir(),
    defaultMinecraftDir: paths.defaultMinecraftDir(),
    effectiveGameDir: paths.resolveGameDir(store.data)
  }));

  ipcMain.on('win:minimize', () => win && win.minimize());
  ipcMain.on('win:toggle-maximize', () => {
    if (!win) return;
    if (win.isMaximized()) win.unmaximize(); else win.maximize();
  });
  ipcMain.on('win:close', () => win && win.close());

  ipcMain.handle('shell:open', (_event, url) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) return shell.openExternal(url);
    return false;
  });

  ipcMain.handle('clipboard:write', (_event, text) => {
    clipboard.writeText(String(text || ''));
    return true;
  });

  ipcMain.handle('dialog:pickFolder', async () => {
    if (!win) return null;
    const result = await dialog.showOpenDialog(win, {
      title: 'Spielordner wählen',
      properties: ['openDirectory', 'createDirectory']
    });
    return result.canceled || !result.filePaths.length ? null : result.filePaths[0];
  });

  ipcMain.handle('folder:open', async (_event, which) => {
    const gameDir = paths.resolveGameDir(store.data);
    const map = {
      game: gameDir,
      logs: path.join(gameDir, 'logs'),
      screenshots: path.join(gameDir, 'screenshots'),
      versions: path.join(gameDir, 'versions'),
      runtime: path.join(gameDir, 'runtime')
    };
    const target = map[which];
    if (!target) return 'Unbekannter Ordner.';
    fs.mkdirSync(target, { recursive: true });
    return shell.openPath(target);
  });

  // Extras: Screenshot-Galerie (nur Bilder aus <gameDir>/screenshots, Thumbnails via nativeImage)
  ipcMain.handle('extras:screenshots', async () => {
    const gameDir = paths.resolveGameDir(store.data);
    const dir = path.join(gameDir, 'screenshots');
    let names = [];
    try { names = fs.readdirSync(dir); } catch { names = []; }
    const files = [];
    for (const name of names) {
      if (!/\.(png|jpe?g|webp)$/i.test(name)) continue;
      const full = path.join(dir, name);
      try {
        const st = fs.statSync(full);
        if (st.isFile()) files.push({ path: full, name, mtime: st.mtimeMs, size: st.size });
      } catch { /* ignore */ }
    }
    files.sort((a, b) => b.mtime - a.mtime);
    const recent = files.slice(0, 18);
    const items = recent.map((f) => {
      let thumb = null;
      try {
        const img = nativeImage.createFromPath(f.path);
        if (!img.isEmpty()) thumb = img.resize({ width: 320 }).toDataURL();
      } catch { /* ignore */ }
      return { ...f, thumb };
    });
    return { dir, total: files.length, items };
  });

  ipcMain.handle('extras:open-screenshot', async (_event, filePath) => {
    const gameDir = paths.resolveGameDir(store.data);
    const shotsDir = path.resolve(path.join(gameDir, 'screenshots'));
    const target = path.resolve(String(filePath || ''));
    if (!target.startsWith(shotsDir + path.sep) || !fs.existsSync(target)) return 'Screenshot nicht gefunden.';
    return shell.openPath(target);
  });

  // -------------------------------------------------------------------------
  // Versionen / Installation
  // -------------------------------------------------------------------------
  ipcMain.handle('versions:catalog', async () => {
    refreshInstalled();
    const catalog = await mojang.getCatalog();
    return {
      catalog,
      installed: store.data.installed || {},
      selected: store.data.selectedVersion || null
    };
  });

  ipcMain.handle('versions:install', async (_event, args) => {
    const mcVersion = String((args && args.mcVersion) || '').trim();
    const fabric = !!(args && args.fabric);
    if (!mcVersion) throw new Error('Keine Version angegeben.');
    if (fabric && !mojang.supportsFabric(mcVersion)) throw new Error(`Fabric ist für ${mcVersion} nicht verfügbar.`);
    const key = paths.instanceKey(mcVersion, fabric);
    if (tasks.has(key)) throw new Error('Diese Version wird bereits installiert.');
    refreshInstalled();
    tasks.set(key, true);
    const gameDir = paths.resolveGameDir(store.data);
    const emit = (progress) => send('task:progress', { taskId: key, instanceKey: key, ...progress });
    try {
      const info = await installInstance({ gameDir, mcVersion, fabric, emit });
      // bestehende Modpack-Metadaten (Name/Icon/Modliste) beim Neu-Installieren erhalten
      const prevInst = store.data.installed[key] || {};
      store.data.installed[key] = {
        ...prevInst,
        id: key,
        mcVersion,
        fabric,
        loaderVersion: info.loaderVersion || null,
        installedAt: info.installedAt
      };
      if (!store.data.selectedVersion || !store.data.installed[store.data.selectedVersion]) {
        store.data.selectedVersion = key;
      }
      store.save();
      return { instance: store.data.installed[key], config: publicConfig() };
    } finally {
      tasks.delete(key);
    }
  });

  ipcMain.handle('versions:select', (_event, key) => {
    refreshInstalled();
    if (key && !(store.data.installed && store.data.installed[key])) throw new Error('Diese Version ist nicht installiert.');
    store.set({ selectedVersion: key || null });
    return publicConfig();
  });

  // -------------------------------------------------------------------------
  // Microsoft-Login (Device-Code-Flow)
  // -------------------------------------------------------------------------
  ipcMain.handle('auth:ms-start', async () => {
    const clientId = store.data.clientId || DEFAULT_CLIENT_ID;
    if (!clientId) throw new Error('Bitte trage zuerst in den Einstellungen deine Microsoft Client-ID ein.');
    if (msLoginSession) msLoginSession.cancelled = true;
    const dc = await auth.startDeviceCode(clientId);
    const session = { cancelled: false };
    msLoginSession = session;
    (async () => {
      try {
        const profile = await auth.waitForMicrosoftLogin({
          clientId,
          deviceCode: dc.device_code,
          interval: dc.interval,
          expiresIn: dc.expires_in,
          isCancelled: () => session.cancelled || msLoginSession !== session
        });
        if (session.cancelled) return;
        msLoginSession = null;
        store.set({ profile });
        send('auth:ms-done', { ok: true, config: publicConfig() });
      } catch (err) {
        if (session.cancelled) return;
        msLoginSession = null;
        send('auth:ms-done', { ok: false, error: err && err.message ? err.message : String(err) });
      }
    })();
    return {
      userCode: dc.user_code,
      verificationUri: dc.verification_uri || dc.verification_url || 'https://microsoft.com/devicelogin',
      expiresIn: dc.expires_in,
      interval: dc.interval
    };
  });

  ipcMain.handle('auth:ms-cancel', () => {
    if (msLoginSession) msLoginSession.cancelled = true;
    msLoginSession = null;
    return true;
  });

  ipcMain.handle('auth:logout', () => {
    if (msLoginSession) msLoginSession.cancelled = true;
    msLoginSession = null;
    store.set({ profile: null });
    return publicConfig();
  });

  // -------------------------------------------------------------------------
  // Mods (Modrinth + lokale Downloads)
  // -------------------------------------------------------------------------
  function requireFabricInstance(key) {
    refreshInstalled();
    const info = key && store.data.installed ? store.data.installed[key] : null;
    if (!info) throw new Error('Bitte installiere und wähle zuerst eine Version.');
    if (!info.fabric) {
      throw new Error('Mods brauchen Fabric. Installiere die Version in „Versionen“ neu und wähle dort Fabric.');
    }
    return info;
  }

  // Mods-Ordner einer Instanz: Modpacks nutzen versions/<key>/game/mods, normale Fabric-Instanzen versions/<key>/mods
  function modsDirFor(key, info) {
    const gameDir = paths.resolveGameDir(store.data);
    const instDir = path.join(gameDir, 'versions', key);
    if (info && info.isolation) return path.join(instDir, 'game', 'mods');
    return path.join(instDir, 'mods');
  }

  function hasFabricApi(dir) {
    try {
      return fs.readdirSync(dir).some((n) => /^fabric-api.*\.jar$/i.test(n));
    } catch {
      return false;
    }
  }

  /** Entfernt alte Dateien desselben Projekts (anderer Dateiname) nach einer Neuinstallation. */
  async function cleanupOldProjectFiles(gameDir, key, dirAbs, dirName, projectId, source, projectType, keepFile) {
    try {
      const items = content.readMeta(gameDir, key);
      for (const it of items) {
        if (!it || it.source !== source || String(it.projectId || '') !== String(projectId)) continue;
        if ((it.projectType || 'mod') !== projectType || (it.dir || 'mods') !== dirName) continue;
        for (const name of [it.file, it.file ? it.file + '.disabled' : null]) {
          if (!name || name === keepFile) continue;
          try { fs.rmSync(path.join(dirAbs, path.basename(String(name))), { force: true }); } catch { /* ignore */ }
        }
      }
    } catch { /* Metadaten optional */ }
  }

  /** Stellt sicher, dass Fabric API im Mods-Ordner liegt (viele Mods brauchen sie als Abhängigkeit). */
  async function ensureFabricApi(gameDir, key, info, dir) {
    try {
      if (!info || !info.fabric || hasFabricApi(dir)) return { installed: false };
      const res = await mods.installFromModrinth({ gameDir, key, destDir: dir, projectId: 'P7dR8mSH', mcVersion: info.mcVersion, loader: 'fabric', projectType: 'mod' });
      await cleanupOldProjectFiles(gameDir, key, dir, 'mods', 'P7dR8mSH', 'modrinth', 'mod', res.file);
      try {
        await content.upsertItem(gameDir, key, {
          dir: 'mods',
          file: res.file,
          source: 'modrinth',
          projectId: 'P7dR8mSH',
          slug: 'fabric-api',
          title: 'Fabric API',
          projectType: 'mod',
          versionId: (res.version && res.version.id) || null,
          versionNumber: res.version ? (res.version.versionNumber || res.version.name || '') : ''
        });
      } catch { /* Metadaten optional */ }
      return { installed: true, file: res.file };
    } catch (err) {
      return { installed: false, error: err && err.message ? err.message : String(err) };
    }
  }

  ipcMain.handle('mods:dir-info', (_event, key) => {
    const info = key && store.data.installed ? store.data.installed[key] : null;
    if (!info) return null;
    return { dir: modsDirFor(key, info), isolation: !!info.isolation };
  });

  ipcMain.handle('mods:list', async (_event, key) => {
    const info = key && store.data.installed ? store.data.installed[key] : null;
    if (!info) return { key: key || null, fabric: false, installed: [], disabled: [], dir: null };
    const gameDir = paths.resolveGameDir(store.data);
    const res = await mods.listLocalMods(modsDirFor(key, info));
    return { key, fabric: !!info.fabric, mcVersion: info.mcVersion, isolation: !!info.isolation, ...res, meta: content.readMeta(gameDir, key) };
  });

  ipcMain.handle('mods:search', async (_event, query, mcVersion, opts) => {
    return mods.searchModrinth(String(query || ''), mcVersion || null, opts || {});
  });

  ipcMain.handle('mods:versions', async (_event, projectId, mcVersion, loader, opts) => {
    return mods.getProjectVersions(String(projectId || ''), mcVersion || null, loader || 'fabric', opts || {});
  });

  ipcMain.handle('mods:install-modrinth', async (_event, args) => {
    const key = args && args.key;
    const info = requireFabricInstance(key);
    const gameDir = paths.resolveGameDir(store.data);
    const projectType = ['mod', 'resourcepack', 'shader'].includes(args && args.projectType) ? args.projectType : 'mod';
    const result = await mods.installFromModrinth({
      gameDir,
      key,
      destDir: modsDirFor(key, info),
      projectId: String((args && args.projectId) || ''),
      versionId: (args && args.versionId) || null,
      mcVersion: info.mcVersion,
      loader: args && args.loader,
      projectType
    });
    try {
      const dirName = projectType === 'resourcepack' ? 'resourcepacks' : projectType === 'shader' ? 'shaderpacks' : 'mods';
      await cleanupOldProjectFiles(gameDir, key, modsDirFor(key, info), dirName, String((args && args.projectId) || ''), 'modrinth', projectType, result.file);
      await content.upsertItem(gameDir, key, {
        dir: dirName,
        file: result.file,
        source: 'modrinth',
        projectId: String((args && args.projectId) || ''),
        slug: (args && args.slug) || null,
        title: (args && args.title) || result.title || String((args && args.projectId) || ''),
        projectType,
        versionId: (result.version && result.version.id) || null,
        versionNumber: result.version ? (result.version.versionNumber || result.version.name || '') : ''
      });
    } catch { /* Metadaten sind optional */ }
    const pid = String((args && args.projectId) || '');
    if (projectType === 'mod' && pid !== 'P7dR8mSH') {
      await ensureFabricApi(gameDir, key, info, modsDirFor(key, info));
    }
    return result;
  });

  ipcMain.handle('mods:install-local', async () => {
    if (!win) return null;
    const result = await dialog.showOpenDialog(win, {
      title: 'Mod-Dateien wählen',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Mod-JAR', extensions: ['jar'] }]
    });
    if (result.canceled || !result.filePaths.length) return [];
    const key = store.data.selectedVersion;
    const info = requireFabricInstance(key);
    const gameDir = paths.resolveGameDir(store.data);
    const installed = [];
    const errors = [];
    for (const file of result.filePaths) {
      try {
        installed.push(await mods.installLocalJar({ gameDir, key, destDir: modsDirFor(key, info), sourcePath: file }));
      } catch (err) {
        errors.push(`${path.basename(file)}: ${err.message}`);
      }
    }
    return { installed, errors };
  });

  ipcMain.handle('mods:remove', async (_event, args) => {
    const key = args && args.key;
    const info = key && store.data.installed ? store.data.installed[key] : null;
    if (!info) throw new Error('Instance nicht gefunden.');
    const gameDir = paths.resolveGameDir(store.data);
    const res = await mods.removeLocalMod({ gameDir, key, destDir: modsDirFor(key, info), file: args && args.file });
    try { await content.removeItemByFile(gameDir, key, 'mods', args && args.file); } catch { /* egal */ }
    return res;
  });

  ipcMain.handle('mods:toggle', async (_event, args) => {
    const key = args && args.key;
    const info = key && store.data.installed ? store.data.installed[key] : null;
    if (!info) throw new Error('Instance nicht gefunden.');
    const gameDir = paths.resolveGameDir(store.data);
    return mods.toggleLocalMod({ gameDir, key, destDir: modsDirFor(key, info), file: args && args.file });
  });

  ipcMain.handle('mods:open-folder', async (_event, key) => {
    const info = key && store.data.installed ? store.data.installed[key] : null;
    if (!info) return 'Instance nicht gefunden.';
    const dir = modsDirFor(key, info);
    fs.mkdirSync(dir, { recursive: true });
    return shell.openPath(dir);
  });

  ipcMain.handle('content:check', async (_event, key) => {
    refreshInstalled();
    const info = key && store.data.installed ? store.data.installed[key] : null;
    if (!info) return [];
    const gameDir = paths.resolveGameDir(store.data);
    return content.checkUpdates({ gameDir, key, info });
  });

  ipcMain.handle('content:set-version', async (_event, args) => {
    const key = args && args.key;
    refreshInstalled();
    const info = key && store.data.installed ? store.data.installed[key] : null;
    if (!info) throw new Error('Instance nicht gefunden.');
    const gameDir = paths.resolveGameDir(store.data);
    return content.setVersion({ gameDir, key, info, itemKey: args && args.itemKey, versionId: args && args.versionId });
  });

  // -------------------------------------------------------------------------
  // Charakter: Skin & Cape
  // -------------------------------------------------------------------------
  function persistCharacter() {
    try {
      character.saveCharacterFiles(paths.resolveGameDir(store.data), store.data.character);
    } catch (err) {
      console.error('[character] Dateien konnten nicht gespeichert werden:', err.message);
    }
  }

  ipcMain.handle('character:set', (_event, patch) => {
    if (!patch || typeof patch !== 'object') return publicConfig();
    const next = { ...store.data.character };
    if ('model' in patch && (patch.model === 'classic' || patch.model === 'slim')) next.model = patch.model;
    if ('skin' in patch) {
      if (patch.skin === null || patch.skin === '') {
        next.skin = null;
        next.skinSource = 'default';
      } else {
        const { buffer, width, height } = character.parsePngDataUrl(patch.skin);
        if (!((width === 64 && height === 64) || (width === 64 && height === 32))) {
          throw new Error('Skin muss 64×64 oder 64×32 Pixel groß sein.');
        }
        character.validateSkin(buffer);
        next.skin = patch.skin;
        next.skinSource = patch.skinSource === 'official' ? 'official' : 'custom';
      }
    }
    if ('cape' in patch) {
      if (patch.cape === null || patch.cape === '') {
        next.cape = null;
      } else {
        const { buffer } = character.parsePngDataUrl(patch.cape);
        character.validateCape(buffer);
        next.cape = patch.cape;
      }
    }
    store.set({ character: next });
    persistCharacter();
    return publicConfig();
  });

  ipcMain.handle('character:pick-png', async (_event, kind) => {
    if (!win) return null;
    const isCape = kind === 'cape';
    const result = await dialog.showOpenDialog(win, {
      title: isCape ? 'Cape-PNG wählen' : 'Skin-PNG wählen',
      properties: ['openFile'],
      filters: [{ name: 'PNG-Bilder', extensions: ['png'] }]
    });
    if (result.canceled || !result.filePaths.length) return null;
    const file = result.filePaths[0];
    const buffer = fs.readFileSync(file);
    if (buffer.length > 2 * 1024 * 1024) throw new Error('Die Datei ist zu groß (maximal 2 MB).');
    const info = character.parsePngBuffer(buffer);
    return {
      name: path.basename(file),
      width: info.width,
      height: info.height,
      dataUrl: 'data:image/png;base64,' + buffer.toString('base64')
    };
  });

  ipcMain.handle('character:fetch-official', async () => {
    const profile = store.data.profile;
    if (!profile || profile.type !== 'microsoft') {
      throw new Error('Melde dich zuerst mit Microsoft an, um deinen Minecraft-Skin zu laden.');
    }
    const fresh = await auth.ensureFreshProfile(profile);
    if (fresh !== profile) store.set({ profile: fresh });
    const textures = await character.fetchOfficialTextures(fresh);
    const next = { ...store.data.character };
    let found = false;
    if (textures.skin) {
      next.skin = textures.skin;
      next.skinSource = 'official';
      found = true;
    }
    if (textures.cape) next.cape = textures.cape;
    if (found) {
      store.set({ character: next });
      persistCharacter();
    }
    return { config: publicConfig(), found: { skin: !!textures.skin, cape: !!textures.cape } };
  });

  ipcMain.handle('character:browse-skins', async () => character.browseSkins(12));

  ipcMain.handle('character:upload-skin', async () => {
    let profile = store.data.profile;
    if (!profile || profile.type !== 'microsoft') {
      throw new Error('Melde dich zuerst mit Microsoft an, um deinen Skin im Spiel zu ändern.');
    }
    const next = store.data.character;
    if (!next.skin) throw new Error('Lade zuerst einen eigenen Skin hoch.');
    const { buffer } = character.parsePngDataUrl(next.skin);
    character.validateSkin(buffer);
    const gameDir = paths.resolveGameDir(store.data);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      let result;
      try {
        result = await character.uploadSkinToMinecraft(profile, buffer, next.model);
      } catch (err) {
        throw new Error('Minecraft konnte nicht erreicht werden: ' + (err && err.message ? err.message : err));
      }
      if (result.ok) {
        store.set({ character: { ...next, appliedAt: new Date().toISOString() } });
        persistCharacter();
        return { config: publicConfig(), ok: true };
      }
      if (result.unauthorized && attempt === 0) {
        try {
          profile = await auth.refreshMicrosoftProfile(profile);
          store.set({ profile });
          continue;
        } catch (err) {
          throw new Error('Microsoft-Sitzung abgelaufen. Bitte melde dich neu an.');
        }
      }
      throw new Error(result.error || 'Skin konnte nicht hochgeladen werden.');
    }
    throw new Error('Skin konnte nicht hochgeladen werden.');
  });

  // -------------------------------------------------------------------------
  // Spiel starten
  // -------------------------------------------------------------------------
  ipcMain.handle('console:open', () => { createConsoleWindow(); return true; });
  ipcMain.handle('console:lang', () => (store && store.data && store.data.language) || 'de');
  ipcMain.handle('console:get', () => consoleLogs);
  ipcMain.handle('console:clear', () => {
    consoleLogs = [];
    if (consoleWin && !consoleWin.isDestroyed()) {
      try { consoleWin.webContents.send('console:cleared'); } catch { /* ignore */ }
    }
    return true;
  });

  ipcMain.handle('game:state', () => ({
    running: !!runningGame,
    launching: !!launchingGame,
    pid: runningGame ? runningGame.pid : null,
    startedAt: runningGame ? runningGame.startedAt : null,
    playedVersions: store.data.playedVersions || {}
  }));

  async function stopRunningGame(reason) {
    const rg = runningGame;
    if (!rg || !rg.child) return false;
    const child = rg.child;
    launchStoppedReason = reason || 'user';
    try {
      if (process.platform === 'win32') {
        // Java-Prozess beenden (kein Fenster, das Programmende reicht nicht immer)
        spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
        await new Promise((resolve) => {
          const t = setTimeout(() => { try { child.kill(); } catch { /* ignore */ } resolve(); }, 2500);
          child.once('exit', () => { clearTimeout(t); resolve(); });
        });
      } else {
        child.kill('SIGTERM');
      }
    } catch { /* ignore */ }
    return true;
  }

  ipcMain.handle('game:stop', () => stopRunningGame('user'));

  ipcMain.handle('launch:cancel', () => {
    if (!launchingGame) return { cancelled: false };
    launchCancelToken.cancelled = true;
    return { cancelled: true };
  });

  ipcMain.handle('game:launch', async () => {
    if (runningGame) throw new Error('Es läuft bereits ein Spiel.');
    if (launchingGame) throw new Error('Das Spiel wird bereits gestartet.');
    const cancelToken = { cancelled: false };
    launchCancelToken = cancelToken;
    launchingGame = { startedAt: Date.now() };
    send('game:state', { launching: true });
    const profile = store.data.profile;
    if (!profile) throw new Error('Bitte melde dich zuerst an.');
    refreshInstalled();
    const key = store.data.selectedVersion;
    const info = key && store.data.installed ? store.data.installed[key] : null;
    if (!info) throw new Error('Bitte installiere und wähle zuerst eine Version.');

    let launchProfile = profile;
    if (profile.type === 'microsoft') {
      const fresh = await auth.ensureFreshProfile(profile);
      if (fresh !== profile) {
        store.set({ profile: fresh });
        launchProfile = fresh;
      }
    }

    try {
    const gameDir = paths.resolveGameDir(store.data);
    resetConsoleLogs([
      consoleTr(
        `[Lagon] Starte Minecraft ${info.mcVersion}${info.fabric ? ' (Fabric' + (info.loaderVersion ? ' ' + info.loaderVersion : '') + ')' : ' (Vanilla)'} …`,
        `[Lagon] Starting Minecraft ${info.mcVersion}${info.fabric ? ' (Fabric' + (info.loaderVersion ? ' ' + info.loaderVersion : '') + ')' : ' (Vanilla)'} …`,
        `[Lagon] 正在启动 Minecraft ${info.mcVersion}${info.fabric ? ' (Fabric' + (info.loaderVersion ? ' ' + info.loaderVersion : '') + ')' : ' (Vanilla)'} …`
      ),
      consoleTr(
        `[Lagon] Profil: ${profile.name} (${profile.type === 'microsoft' ? 'Microsoft' : 'Offline'})`,
        `[Lagon] Profile: ${profile.name} (${profile.type === 'microsoft' ? 'Microsoft' : 'Offline'})`,
        `[Lagon] 档案: ${profile.name} (${profile.type === 'microsoft' ? 'Microsoft' : 'Offline'})`
      )
    ]);
    try { character.saveCharacterFiles(paths.resolveGameDir(store.data), store.data.character || {}); } catch { /* nicht kritisch */ }
    broadcastConsoleState({ running: false, launching: true, pid: null, version: info.mcVersion, phase: 'launching', label: consoleTr('Spiel wird gestartet…', 'Starting game…', '正在启动游戏…') });
    if (store.data.showConsole !== false && !SMOKE) createConsoleWindow();
    gameLogCount = 0;
    gameLogWindowStart = Date.now();
    let launchedPid = null;
    let earlyExit = null;
    // Eingebaute Lagon-Mods (Zoom, Fullbright, In-Game-Menü) für Fabric-Instanzen bereitstellen
    try {
      if (info.fabric) {
        const mcVer = String(info.mcVersion || info.version || info.id || '');
        // Versionsspezifische Lagon-Mods-Jars (26.3 / 26.4.1 / 1.21.11 / 1.20.1)
        const lagonJarName = mcVer.startsWith('26.3') ? 'lagon-mods-26.3.jar'
          : mcVer.startsWith('26.4') ? 'lagon-mods.jar'
          : mcVer.startsWith('1.21.11') ? 'lagon-mods-1.21.11.jar'
          : null;
        const lagonSupported = !!lagonJarName;
        // Modpack-Instanzen: versions/<key>/game/mods (Fabric scannt den Ordner automatisch)
        // Normale Instanzen: lagon-mods/<versionsspezifisches Jar> (wird per -Dfabric.addMods geladen)
        const targetDir = info.isolation
          ? path.join(gameDir, 'versions', info.id, 'game', 'mods')
          : path.join(gameDir, 'lagon-mods');
        if (info.isolation) {
          fs.mkdirSync(targetDir, { recursive: true });
          // Alte Lagon-Jars immer entfernen (auch wenn das Modpack deaktiviert/aeltere MC-Version ist)
          for (const oldName of ['lagon-mods.jar', 'lagon-mods-26.3.jar', 'lagon-mods-1.21.11.jar', 'lagon-mods-1.20.1.jar']) {
            try { fs.rmSync(path.join(targetDir, oldName), { force: true }); } catch { /* egal */ }
          }
        }
        if (lagonSupported) {
          const jarName = lagonJarName;
          const srcJar = assetPath('lagon-mods/' + jarName);
          // Lagon-Mods gelten fuer Modpacks (einstellbar in den Modpack-Einstellungen).
          // Normale Versionen (Vanilla/Fabric) haben Lagon-Mods immer aktiv.
          const useLagon = info.isolation ? info.lagonMods !== false : true;
          if (!info.isolation) fs.mkdirSync(targetDir, { recursive: true });
          const targetFile = path.join(targetDir, info.isolation ? 'lagon-mods.jar' : jarName);
          if (useLagon && fs.existsSync(srcJar)) {
            fs.copyFileSync(srcJar, targetFile);
          } else {
            try { fs.rmSync(targetFile, { force: true }); } catch { /* egal */ }
          }
        } else {
          pushConsoleLog(consoleTr(
            `[Lagon] Lagon Mods sind für Minecraft ${mcVer} nicht verfügbar – Start ohne Lagon Mods.`,
            `[Lagon] Lagon Mods are not available for Minecraft ${mcVer} – starting without Lagon Mods.`,
            `[Lagon] Lagon 模组不适用于 Minecraft ${mcVer} – 将不加载 Lagon 模组启动。`
          ), 'launcher');
        }
      }
    } catch (err) {
      console.error('[lagon-mods] konnte nicht bereitgestellt werden:', err && err.message ? err.message : err);
    }
    // Fabric API automatisch ergänzen, wenn Mods installiert sind, aber Fabric API fehlt
    if (info.fabric) {
      try {
        const launchModsDir = info.isolation
          ? path.join(gameDir, 'versions', info.id, 'game', 'mods')
          : path.join(gameDir, 'versions', info.id, 'mods');
        const hasAnyMod = fs.existsSync(launchModsDir) && fs.readdirSync(launchModsDir).some((n) => /\.jar$/i.test(n) && !/^lagon-mods/i.test(n));
        if (hasAnyMod && !hasFabricApi(launchModsDir)) {
          pushConsoleLog(consoleTr('[Lagon] Fabric API fehlt – wird automatisch nachinstalliert …', '[Lagon] Fabric API missing – installing automatically …', '[Lagon] 缺少 Fabric API – 正在自动安装…'), 'launcher');
          await ensureFabricApi(gameDir, info.id, info, launchModsDir);
        }
      } catch { /* nicht kritisch */ }
    }
    // Modpack-Instanzen: eigener Spielordner versions/<key>/game
    const workDir = info.isolation ? path.join(gameDir, 'versions', info.id, 'game') : gameDir;
    if (info.isolation) fs.mkdirSync(workDir, { recursive: true });
    const result = await launchGame({
      gameDir: workDir,
      config: { ...store.data, characterDir: path.join(paths.resolveGameDir(store.data), 'character') },
      instance: info,
      profile: launchProfile,
      onLog: (line) => {
        pushConsoleLog(line, 'game');
        const now = Date.now();
        if (now - gameLogWindowStart > 1000) {
          gameLogWindowStart = now;
          gameLogCount = 0;
        }
        if (gameLogCount < 15) {
          gameLogCount += 1;
          send('game:log', { line: line.slice(0, 500) });
        }
      },
      shouldCancel: () => cancelToken.cancelled,
      onExit: (exitInfo) => {
        if (!runningGame || runningGame.pid !== launchedPid) {
          earlyExit = exitInfo;
          return;
        }
        const stopped = !!launchStoppedReason;
        launchStoppedReason = null;
        runningGame = null;
        pushConsoleLog(consoleTr(
          `[Lagon] Spiel beendet (Code ${exitInfo && exitInfo.code != null ? exitInfo.code : '?'}${stopped ? ', gestoppt' : ''})`,
          `[Lagon] Game exited (code ${exitInfo && exitInfo.code != null ? exitInfo.code : '?'}${stopped ? ', stopped' : ''})`,
          `[Lagon] 游戏已退出 (代码 ${exitInfo && exitInfo.code != null ? exitInfo.code : '?'}${stopped ? '，已停止' : ''})`
        ), 'launcher');
        if (social) social.setGameActivity(null);
        broadcastConsoleState({ running: false, launching: false, pid: null, phase: stopped ? 'stopped' : 'ended', label: stopped ? consoleTr('Spiel gestoppt', 'Game stopped', '游戏已停止') : consoleTr('Spiel beendet', 'Game exited', '游戏已退出') });
        send('game:state', { running: false, ...exitInfo, stopped, playedVersions: store.data.playedVersions || {} });
      }
    });

    if (cancelToken.cancelled && result.child) {
      try { result.child.kill(); } catch { /* ignore */ }
      launchingGame = null;
      if (social) social.setGameActivity(null);
      pushConsoleLog(consoleTr('[Lagon] Start abgebrochen.', '[Lagon] Launch cancelled.', '[Lagon] 启动已取消。'), 'launcher');
      broadcastConsoleState({ running: false, launching: false, pid: null, phase: 'cancelled', label: consoleTr('Start abgebrochen', 'Launch cancelled', '启动已取消') });
      return { running: false, cancelled: true, pid: result.pid };
    }
    launchedPid = result.pid;
    if (earlyExit) {
      pushConsoleLog(consoleTr(
        `[Lagon] Spiel wurde sofort beendet (Code ${earlyExit.code != null ? earlyExit.code : '?'}).`,
        `[Lagon] Game exited immediately (code ${earlyExit.code != null ? earlyExit.code : '?'}).`,
        `[Lagon] 游戏立即退出 (代码 ${earlyExit.code != null ? earlyExit.code : '?'})。`
      ), 'launcher');
      broadcastConsoleState({ running: false, launching: false, pid: null, phase: 'early', label: consoleTr('Spiel sofort beendet', 'Game exited immediately', '游戏立即退出') });
      if (social) social.setGameActivity(null);
      const state = { running: false, pid: result.pid, code: earlyExit.code, signal: earlyExit.signal, early: true, tail: earlyExit.tail || [] };
      send('game:state', state);
      return state;
    }
    runningGame = {
      pid: result.pid,
      child: result.child,
      startedAt: Date.now(),
      logFile: result.logFile
    };
    markPlayedVersion(info);
    const state = { running: true, pid: result.pid, startedAt: runningGame.startedAt, memMb: result.plan.memMb, mcVersion: info.mcVersion, playedVersions: store.data.playedVersions || {} };
    pushConsoleLog(consoleTr(
      `[Lagon] Spiel gestartet · PID ${result.pid} · Speicher ${result.plan.memMb} MB`,
      `[Lagon] Game started · PID ${result.pid} · Memory ${result.plan.memMb} MB`,
      `[Lagon] 游戏已启动 · PID ${result.pid} · 内存 ${result.plan.memMb} MB`
    ), 'launcher');
    broadcastConsoleState({ running: true, launching: false, pid: result.pid, version: info.mcVersion, phase: 'running', label: consoleTr('Spiel läuft', 'Game running', '游戏运行中') });
    if (social) {
      const packName = info.modpack && info.modpack.name ? info.modpack.name : (info.modpack && info.modpack.title ? info.modpack.title : '');
      social.setGameActivity({ type: 'playing', version: info.mcVersion || '', label: packName || key || '' });
    }
    send('game:state', state);
    return state;
    } catch (err) {
      pushConsoleLog(consoleTr(`[Lagon] Fehler beim Start: ${err && err.message ? err.message : err}`, `[Lagon] Launch error: ${err && err.message ? err.message : err}`, `[Lagon] 启动错误: ${err && err.message ? err.message : err}`), 'launcher');
      broadcastConsoleState({ running: false, launching: false, pid: null, phase: 'error', label: consoleTr('Fehler beim Start', 'Launch error', '启动错误') });
      if (cancelToken.cancelled) return { running: false, cancelled: true };
      throw err;
    } finally {
      if (launchCancelToken === cancelToken) {
        launchingGame = null;
        broadcastConsoleState({ launching: false });
        if (!runningGame) send('game:state', { launching: false });
      }
    }
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function runningGameStoppedReason(exitInfo) { return !!(exitInfo && exitInfo.stopped) || (exitInfo && exitInfo.code === null && exitInfo.signal === 'SIGTERM'); }

async function runSmoke() {
  if (!SMOKE_OUT || !win) {
    if (win) win.webContents.once('did-finish-load', () => app.quit());
    return;
  }
  fs.mkdirSync(SMOKE_OUT, { recursive: true });
  const wc = win.webContents;
  const shot = async (name) => {
    const image = await wc.capturePage();
    fs.writeFileSync(path.join(SMOKE_OUT, name + '.png'), image.toPNG());
    console.log('[smoke] ' + name);
  };
  const run = async (js) => {
    try {
      return await wc.executeJavaScript(js, true);
    } catch (err) {
      console.error('[smoke] step failed:', err && err.message ? err.message : err);
      return null;
    }
  };
  const waitFor = async (js, timeout = 8000) => {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      try {
        if (await wc.executeJavaScript(js, true)) return true;
      } catch { /* page still loading */ }
      await sleep(100);
    }
    return false;
  };
  try {
    await wc.insertCSS('*,*::before,*::after{animation:none!important;transition:none!important}');
    if (hasFlag('--smoke-social-auto')) {
      await waitFor(`!!document.querySelector('#shell:not(.hidden)')`, 8000);
      await sleep(1200);
      const accName = await run(`(() => { const el = document.querySelector('#side-account-name'); return el ? el.textContent : ''; })()`);
      console.log('[smoke] auto account name=' + accName);
      await run(`document.querySelector('[data-nav="social"]').click()`);
      const autoOk = await waitFor(`!!document.querySelector('#social-app')`, 6000);
      console.log('[smoke] social auto relogin ok=' + autoOk);
      await sleep(450);
      await shot('auto-social-relogin');
      return;
    }
    await waitFor(`!!document.querySelector('#onboarding:not(.hidden), #shell:not(.hidden)')`);
    await sleep(350);
    await shot('01-onboarding-de');
    await run(`document.querySelector('[data-lang="en"]').click()`);
    await sleep(400);
    await shot('02-onboarding-en');
    await run(`document.querySelector('[data-lang="zh"]').click()`);
    await sleep(400);
    await shot('03-onboarding-zh');
    await run(`document.querySelector('[data-lang="de"]').click()`);
    await sleep(250);
    await run(`document.querySelector('#continue-btn').click()`);
    await waitFor(`!!document.querySelector('#shell:not(.hidden)')`);
    await sleep(500);
    await shot('04-play');
    await run(`(() => { const b = document.querySelector('#play-version-box'); if (b && !b.classList.contains('disabled')) b.click(); })()`);
    await sleep(300);
    await shot('04b-play-menu');
    await run(`(() => { const b = document.querySelector('#play-version-backdrop'); if (b) b.click(); })()`);
    await sleep(200);
    await run(`document.querySelector('[data-nav="skin"]').click()`);
    await waitFor(`!!document.querySelector('#skin-canvas')`);
    await sleep(900);
    await shot('05-skin');
    await run(`document.querySelector('#cape-build').click()`);
    await waitFor(`!!document.querySelector('.skin-msg') && document.querySelector('.skin-msg').textContent.trim().length > 0`, 6000);
    await sleep(600);
    await shot('06-skin-cape');
    await run(`document.querySelector('[data-nav="settings"]').click()`);
    await sleep(700);
    await run(`(() => { const main = document.querySelector('#main'); if (main) main.scrollTop = main.scrollHeight; })()`);
    await sleep(250);
    await shot('07-settings-updates');
    await run(`(() => { const main = document.querySelector('#main'); if (main) main.scrollTop = 0; })()`);
    await run(`document.querySelector('[data-nav="versions"]').click()`);
    await waitFor(`!!document.querySelector('.version-card')`, 8000);
    await waitFor(`!!document.querySelector('#versions-modpacks')`, 6000);
    await sleep(500);
    await shot('08-versions');
    await run(`(() => { const el = document.querySelector('#versions-modpacks'); if (el) el.scrollIntoView({ block: 'start' }); })()`);
    await sleep(350);
    await shot('08b-versions-modpacks');
    const giftHiddenBefore = await run(`!document.querySelector('.gift-section')`);
    console.log('[smoke] gift section hidden before 1.20 play=' + giftHiddenBefore);
    await run(`document.querySelector('[data-nav="play"]').click()`);
    await sleep(450);
    await run(`(() => { const i = document.querySelector('#offline-name'); i.value = 'Lubi'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#offline-form').requestSubmit(); })()`);
    await waitFor(`!!document.querySelector('.acc-signed')`);
    await sleep(350);
    await shot('09-play-logged-in');
    // "Modpack verwalten" auf der Spielen-Seite -> oeffnet Modpack-Detail in Versionen
    const manageClicked = await run(`(() => { const b = document.querySelector('#play-manage-pack'); if (b) { b.click(); return true; } return false; })()`);
    if (manageClicked) {
      const manageOk = await waitFor(`!!document.querySelector('.mods-mount .mods-page, .mods-mount .mods-empty')`, 7000);
      console.log('[smoke] play manage modpack opens in versions=' + manageOk);
      await sleep(350);
      await shot('09b-play-manage-pack');
    }
    await run(`document.querySelector('[data-nav="versions"]').click()`);
    await sleep(800);
    await run(`(() => { const el = document.querySelector('#versions-modpacks'); if (el) el.scrollIntoView({ block: 'start' }); })()`);
    await sleep(350);
    await shot('10m-modpacks-installed');
    // Gift-Freischaltung testen: erst nach 1.20-Spielstand sichtbar
    try {
      await run(`(() => { window.dispatchEvent(new CustomEvent('lagon-debug-noop')); })()`);
      await wc.send('game:state', { running: true, pid: 424242, startedAt: Date.now(), mcVersion: '1.20.1', playedVersions: { '1.20.1': new Date().toISOString() } });
      await sleep(450);
      const giftShown = await run(`!!document.querySelector('.gift-section')`);
      console.log('[smoke] gift section shown after 1.20 play=' + giftShown);
      await run(`(() => { const el = document.querySelector('#versions-modpacks'); if (el) el.scrollIntoView({ block: 'start' }); })()`);
      await sleep(250);
      await shot('10m2-gifts-after-120-play');
      await wc.send('game:state', { running: false, code: 0, stopped: true, playedVersions: { '1.20.1': new Date().toISOString() } });
      await sleep(300);
    } catch (giftErr) { console.error('[smoke] gift gate test failed:', giftErr && giftErr.message ? giftErr.message : giftErr); }
    await run(`(() => { const b = document.querySelector('[data-packs-tab="browse"]'); if (b) b.click(); })()`);
    await sleep(450);
    await run(`(() => { const el = document.querySelector('#versions-modpacks'); if (el) el.scrollIntoView({ block: 'start' }); })()`);
    await sleep(250);
    await shot('10n-modpacks-browse');
    await run(`(() => { const b = document.querySelector('[data-packs-tab="create"]'); if (b) b.click(); })()`);
    await sleep(3000);
    await run(`(() => { const el = document.querySelector('#versions-modpacks'); if (el) el.scrollIntoView({ block: 'start' }); })()`);
    await sleep(300);
    await shot('10o-modpacks-create');
    if (hasFlag('--smoke-modpacks-search')) {
      await run(`(() => { const i = document.querySelector('#packs-query'); if (i) { i.value = 'fabulously optimized'; i.dispatchEvent(new Event('input', { bubbles: true })); } const b = document.querySelector('#packs-search-btn'); if (b) b.click(); })()`);
      await waitFor(`document.querySelectorAll('.pack-result').length > 0`, 20000);
      await sleep(500);
      await shot('10o-modpacks-search');
    }
    if (hasFlag('--smoke-modpacks-detail')) {
      await run(`document.querySelector('[data-nav="versions"]').click()`);
      await sleep(400);
      await run(`(() => { const b = document.querySelector('[data-packs-tab="installed"]'); if (b) b.click(); })()`);
      await sleep(400);
      await run(`(() => { const b = document.querySelector('[data-pack-open]'); if (b) { b.scrollIntoView({ block: 'center' }); b.click(); } })()`);
      await waitFor(`!!document.querySelector('.mods-mount .mods-page, .mods-mount .mods-empty')`, 6000);
      await sleep(400);
      await shot('10-mods-installed');
      await run(`(() => { const b = document.querySelector('[data-mods-tab="browse"]'); if (b) b.click(); })()`);
      await sleep(400);
      await shot('10b-mods-browse');
      await run(`(() => { const b = document.querySelector('[data-pack-detail-tab="settings"]'); if (b) b.click(); })()`);
      await sleep(400);
      await shot('10b2-modpack-settings');
    }
    await sleep(500);
    if (hasFlag('--smoke-mods-search')) {
      await run(`(() => { const b = document.querySelector('[data-mods-tab="browse"]'); if (b) b.click(); })()`);
      await sleep(300);
      await run(`(() => { const i = document.querySelector('#mods-query'); if (i) { i.value = 'sodium'; i.dispatchEvent(new Event('input', { bubbles: true })); } const b = document.querySelector('#mods-search-btn'); if (b) b.click(); })()`);
      await waitFor(`document.querySelectorAll('.mod-result').length > 0`, 20000);
      await sleep(500);
      await shot('10c-mods-search');
      if (hasFlag('--smoke-mods-install')) {
        // echte Installation über Modrinth (Sodium) austesten
        await run(`document.querySelector('.mod-result [data-install-project]').click()`);
        await waitFor(`!!document.querySelector('.mod-row')`, 90000);
        await sleep(500);
        await shot('10d-mods-installed-row');
        await run(`document.querySelector('[data-mods-tab="installed"]').click()`);
        await sleep(500);
        await shot('10e-mods-installed-list');
      }
    }
    if (hasFlag('--smoke-update-modal')) {
      await run(`(() => { window.dispatchEvent(new CustomEvent('lagon-debug-update', { detail: { checked: true, available: true, version: 'v9.9.9', url: 'https://example.invalid/Lagon.exe', size: 100, downloading: false, progress: 0, downloaded: false, applied: false, error: null } })); })()`);
      await waitFor(`!!document.querySelector('.update-modal')`, 5000);
      await sleep(350);
      await shot('10f-update-modal');
      await run(`(() => { const b = document.querySelector('#upd-later'); if (b) b.click(); })()`);
      await sleep(300);
      await shot('10g-update-pill');
    }
    // Hilfe-Modal + Schnellzugriff (Ctrl+K) testen
    await run(`document.querySelector('#side-help').click()`);
    await waitFor(`!!document.querySelector('.help-modal')`, 4000);
    await sleep(250);
    await shot('10p-help');
    await run(`document.querySelector('#help-close').click()`);
    await sleep(200);
    await run(`document.querySelector('#side-cmd').click()`);
    await waitFor(`!!document.querySelector('#palette-input')`, 4000);
    await sleep(300);
    await shot('10q-palette');
    await run(`(() => { const i = document.querySelector('#palette-input'); i.value = 'sprache'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await sleep(250);
    await shot('10r-palette-filter');
    await run(`document.querySelector('.palette-item').click()`);
    await sleep(600);
    await shot('10s-palette-action');
    await run(`document.querySelector('[data-nav="settings"]').click()`);
    await sleep(450);
    await run(`document.querySelector('[data-set-lang="en"]').click()`);
    await waitFor(`document.documentElement.lang === 'en'`);
    await sleep(350);
    await shot('11-settings-en');
    await run(`document.querySelector('[data-nav="skin"]').click()`);
    await waitFor(`!!document.querySelector('#skin-canvas')`);
    await sleep(900);
    await shot('12-skin-en');
    await run(`document.querySelector('[data-nav="play"]').click()`);
    await sleep(600);
    await shot('13-play-en');

    // Extras: Screenshot-Galerie, Mod-Liste, Diagnose, Schnellzugriff
    await run(`document.querySelector('[data-nav="extras"]').click()`);
    await waitFor(`!!document.querySelector('.extras-page')`, 5000);
    await sleep(900);
    const extrasOk = await run(`!!document.querySelector('#extras-diag').textContent.trim() && !!document.querySelector('#extras-shots-refresh') && !!document.querySelector('#extras-mods-key') && !!document.querySelector('#extras-diag-copy')`);
    console.log('[smoke] extras ok=' + extrasOk);
    await run(`document.querySelector('#extras-diag-copy').click()`);
    await sleep(300);
    await shot('13b-extras');

    // Lagon Social: Account, Freunde & Chat testen
    try {
      const socialBase = 'http://127.0.0.1:' + SOCIAL_PORT;
      const socialApi = async (method, pathname, body, token) => {
        const res = await fetch(socialBase + pathname, {
          method,
          headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
          body: body === undefined ? undefined : JSON.stringify(body)
        });
        let data = null;
        try { data = await res.json(); } catch { data = null; }
        return { status: res.status, data };
      };
      let serverReady = false;
      for (let i = 0; i < 80; i++) {
        try { const r = await fetch(socialBase + '/api/health'); if (r.ok) { serverReady = true; break; } } catch { /* warte */ }
        await sleep(100);
      }
      console.log('[smoke] social server ready=' + serverReady + ' port=' + SOCIAL_PORT);
      await run(`document.querySelector('[data-nav="social"]').click()`);
      await waitFor(`!!document.querySelector('#social-auth-form')`, 6000);
      await sleep(350);
      await shot('14-social-auth');
      await run(`document.querySelector('[data-social-tab="register"]').click()`);
      await waitFor(`!!document.querySelector('#social-password2')`, 3000);
      await sleep(250);
      await run(`(() => { document.querySelector('#social-username').value = 'lagon_smoke'; document.querySelector('#social-password').value = 'smoke12345'; document.querySelector('#social-password2').value = 'smoke12345'; document.querySelector('#social-auth-form').requestSubmit(); })()`);
      await waitFor(`!!document.querySelector('#social-app')`, 8000);
      await sleep(500);
      await shot('14b-social-empty');

      let bobReg = await socialApi('POST', '/api/auth/register', { username: 'bob_smoke', password: 'bob12345' });
      if (bobReg.status === 409) bobReg = await socialApi('POST', '/api/auth/login', { username: 'bob_smoke', password: 'bob12345' });
      const bobToken = bobReg.data && bobReg.data.token;
      await socialApi('POST', '/api/friends/request', { username: 'lagon_smoke' }, bobToken);
      await run(`document.querySelector('#social-refresh').click()`);
      await waitFor(`!!document.querySelector('[data-friend-action="accept"]')`, 6000);
      await sleep(350);
      await shot('14c-social-request');
      await run(`document.querySelector('[data-friend-action="accept"]').click()`);
      await waitFor(`!!document.querySelector('.friend-row')`, 6000);
      await sleep(400);
      await shot('14d-social-friend');
      await socialApi('POST', '/api/sync', { activity: { type: 'playing', label: 'Leit26.3', version: '26.3' } }, bobToken);
      await socialApi('POST', '/api/messages', { text: 'Hello from Bob!' }, bobToken);
      await socialApi('POST', '/api/messages', { with: 'lagon_smoke', text: 'Hey lagon_smoke, DM test!' }, bobToken);
      await run(`document.querySelector('#social-refresh').click()`);
      await waitFor(`document.querySelectorAll('.chat-msg').length > 0`, 6000);
      await sleep(450);
      await shot('14e-social-global');
      await run(`document.querySelector('.friend-row [data-open-dm]').click()`);
      await waitFor(`document.querySelector('#social-messages') && document.querySelector('#social-messages').textContent.includes('DM test')`, 6000);
      await sleep(350);
      await shot('14f-social-dm');
      await run(`(() => { const i = document.querySelector('#social-message-input'); i.value = 'Hi Bob, works!'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#social-composer').requestSubmit(); })()`);
      await waitFor(`!!document.querySelector('.chat-msg.own')`, 6000);
      await sleep(400);
      await shot('14g-social-dm-sent');
      await run(`document.querySelector('#social-logout').click()`);
      await waitFor(`!!document.querySelector('#social-auth-form')`, 5000);
      await sleep(300);
      await shot('14h-social-logout');
      await run(`(() => { document.querySelector('#social-username').value = 'lagon_smoke'; document.querySelector('#social-password').value = 'smoke12345'; document.querySelector('#social-auth-form').requestSubmit(); })()`);
      const reloginOk = await waitFor(`!!document.querySelector('#social-app')`, 8000);
      console.log('[smoke] social relogin ok=' + reloginOk);
      await sleep(450);
      await shot('14i-social-relogin');
      // UI: DM loeschen, Global senden, Freundesanfrage senden/zurueckziehen
      await run(`document.querySelector('.friend-row [data-open-dm]').click()`);
      await waitFor(`document.querySelector('#social-messages') && document.querySelector('#social-messages').textContent.includes('DM test')`, 6000);
      await run(`(() => { const b = document.querySelector('.chat-msg.own .msg-delete'); if (b) b.click(); })()`);
      const deletedOk = await waitFor(`!!document.querySelector('.chat-msg.deleted')`, 5000);
      console.log('[smoke] social delete message ok=' + deletedOk);
      await run(`document.querySelector('#social-chat-global').click()`);
      await sleep(400);
      await run(`(() => { const i = document.querySelector('#social-message-input'); i.value = 'Global from UI'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#social-composer').requestSubmit(); })()`);
      const globalSent = await waitFor(`document.querySelector('#social-messages') && document.querySelector('#social-messages').textContent.includes('Global from UI')`, 6000);
      console.log('[smoke] social global send ok=' + globalSent);
      await sleep(350);
      await shot('14k-social-global-sent');
      let carolReg = await socialApi('POST', '/api/auth/register', { username: 'carol_smoke', password: 'carol12345' });
      if (carolReg.status === 409) carolReg = await socialApi('POST', '/api/auth/login', { username: 'carol_smoke', password: 'carol12345' });
      await run(`(() => { const i = document.querySelector('#friend-add-input'); i.value = 'carol_smoke'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#friend-add-form').requestSubmit(); })()`);
      const reqSent = await waitFor(`!!document.querySelector('[data-friend-action="cancel"]')`, 6000);
      console.log('[smoke] social friend request UI ok=' + reqSent);
      await run(`(() => { const b = document.querySelector('[data-friend-action="cancel"]'); if (b) b.click(); })()`);
      const reqGone = await waitFor(`!document.querySelector('[data-friend-action="cancel"]')`, 6000);
      console.log('[smoke] social friend cancel UI ok=' + reqGone);
      await run(`document.querySelector('#social-chat-global').click()`);
      await sleep(250);
      // Presence: Hauptprozess meldet Spielstatus an den Social-Server
      if (social) social.setGameActivity({ type: 'playing', label: 'SmokeWorld', version: '26.4.1' });
      await sleep(650);
      const pres = await socialApi('POST', '/api/sync', {}, bobToken);
      const selfFriend = pres.data && Array.isArray(pres.data.friends) ? pres.data.friends.find((f) => f.username === 'lagon_smoke') : null;
      console.log('[smoke] presence activity=' + JSON.stringify(selfFriend && selfFriend.activity ? selfFriend.activity : null));
      if (social) social.setGameActivity(null);
      await run(`document.querySelector('[data-nav="settings"]').click()`);
      await sleep(450);
      await run(`(() => { const card = document.querySelector('#set-social'); if (card) card.scrollIntoView({ block: 'center' }); })()`);
      await sleep(250);
      await run(`document.querySelector('#social-url-test').click()`);
      const tested = await waitFor(`document.querySelector('#social-url-status') && /reachable \\(|erreichbar \\(/.test(document.querySelector('#social-url-status').textContent)`, 6000);
      console.log('[smoke] social settings test ok=' + tested);
      await sleep(300);
      await shot('14j-settings-social');
    } catch (socialErr) {
      console.error('[smoke] social step failed:', socialErr && socialErr.message ? socialErr.message : socialErr);
    }

    if (hasFlag('--smoke-launch')) {
      await run(`document.querySelector('#play-btn').click()`);
      const started = await waitFor(`window.lagon.getGameState().then(s => !!(s && s.running))`, 25000);
      await sleep(3500);
      await shot(started ? '14-game-running' : '14-game-failed');
      if (runningGame) {
        try { runningGame.child.kill(); } catch { /* ignore */ }
        await waitFor(`window.lagon.getGameState().then(s => !(s && s.running))`, 15000);
        await sleep(700);
        await shot('15-game-after');
      }
    }
    // Konsole testen: Fenster öffnen, Beispiel-Logs einspeisen, Screenshot
    try {
      resetConsoleLogs();
      pushConsoleLog('[Lagon] Smoke-Test: Konsole geöffnet', 'launcher');
      pushConsoleLog('[12:00:00] [Render thread/INFO]: Hello from Minecraft log', 'game');
      pushConsoleLog('WARN Beispiel: Warnung', 'game');
      pushConsoleLog('ERROR Beispiel: Testfehler-Zeile', 'game');
      const cw = createConsoleWindow();
      await new Promise((resolve) => cw.webContents.once('did-finish-load', resolve));
      await sleep(600);
      const cimg = await cw.webContents.capturePage();
      fs.writeFileSync(path.join(SMOKE_OUT, '99-console.png'), cimg.toPNG());
      cw.destroy();
    } catch (err) {
      console.error('[smoke] console failed:', err);
    }
  } catch (err) {
    console.error('[smoke] failed:', err);
  } finally {
    setTimeout(() => app.quit(), 300);
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock && !SMOKE) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    store = new Store(path.join(app.getPath('userData'), 'config.json'));
    refreshInstalled();
    ensurePlayedVersionHistory();
    registerIpc();
    if (SMOKE) {
      try { store.data.socialServerUrl = store.data.socialServerUrl || ''; } catch { /* ignore */ }
    }
    social = createSocialManager({
      store,
      ipcMain,
      dataDir: app.getPath('userData'),
      localPort: SOCIAL_PORT,
      quiet: SMOKE
    });
    social.registerIpc();
    social.startEmbedded().catch(() => {}).finally(() => {
      createWindow();
      if (SMOKE) {
        win.webContents.once('did-finish-load', () => { runSmoke(); });
      }
    });
  });

  app.on('before-quit', () => {
    if (runningGame && runningGame.child) {
      try { spawn('taskkill', ['/PID', String(runningGame.child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); } catch { /* ignore */ }
    }
    if (social) {
      try { social.stopEmbedded(); } catch { /* ignore */ }
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
