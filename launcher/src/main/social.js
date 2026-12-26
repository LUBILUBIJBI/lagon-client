'use strict';

/**
 * Lagon Social – Hauptprozess-Anbindung.
 * Startet optional den eingebetteten lokalen Server, verwaltet den
 * Lagon-Account-Token und stellt den Renderer-IPC bereit.
 */

const path = require('path');
const { createSocialServer, DEFAULT_PORT } = require('./socialServer');

const REQUEST_TIMEOUT_MS = 8000;

function createSocialManager(options) {
  const store = options.store;
  const ipcMain = options.ipcMain;
  const dataDir = options.dataDir;
  const localPort = Number(options.localPort) || DEFAULT_PORT;
  const quiet = !!options.quiet;
  const localUrl = `http://127.0.0.1:${localPort}`;

  let server = null;
  let embeddedRunning = false;
  let serverError = null;
  let gameActivity = null;
  let serverUrlOverride = '';
  let lastPresenceSync = 0;

  function log(...args) {
    if (!quiet) console.log(...args);
  }

  function configuredUrl() {
    const raw = store && store.data ? store.data.socialServerUrl : '';
    return typeof raw === 'string' ? raw.trim() : '';
  }

  function baseUrlFor(custom) {
    const candidate = custom != null ? String(custom).trim() : configuredUrl();
    if (candidate) return candidate.replace(/\/+$/, '');
    return localUrl;
  }

  function serverInfo() {
    const override = configuredUrl();
    return {
      serverUrl: baseUrlFor(null),
      configuredUrl: override,
      embedded: !override,
      localUrl,
      localEmbeddedRunning: embeddedRunning,
      localError: serverError,
      port: localPort
    };
  }

  function token() {
    const acc = store && store.data ? store.data.lagonAccount : null;
    return acc && typeof acc.token === 'string' ? acc.token : '';
  }

  function accountName() {
    const acc = store && store.data ? store.data.lagonAccount : null;
    return acc && typeof acc.username === 'string' ? acc.username : '';
  }

  function clearAccount() {
    if (!store) return;
    store.set({ lagonAccount: null });
  }

  function errObj(err) {
    if (err && err.code && err.message) return { code: err.code, message: err.message, status: err.status || 0 };
    if (err && err.name === 'AbortError') return { code: 'timeout', message: 'Server timeout', status: 0 };
    const msg = err && err.message ? String(err.message) : 'Network error';
    return { code: 'network_error', message: msg, status: 0 };
  }

  function makeError(code, message, status) {
    const e = new Error(message || code);
    e.code = code;
    e.status = status || 0;
    return e;
  }

  async function apiRequest(pathname, opts = {}) {
    const base = baseUrlFor(opts.baseOverride);
    const url = base + pathname;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeout || REQUEST_TIMEOUT_MS);
    try {
      const headers = { Accept: 'application/json' };
      if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
      const tok = token();
      if (opts.auth !== false && tok) headers.Authorization = 'Bearer ' + tok;
      const res = await fetch(url, {
        method: opts.method || 'GET',
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: controller.signal
      });
      let data = null;
      const text = await res.text();
      if (text) {
        try { data = JSON.parse(text); } catch { data = null; }
      }
      if (!res.ok) {
        const code = data && data.error && data.error.code ? data.error.code : (res.status === 401 ? 'unauthorized' : 'http_error');
        const message = data && data.error && data.error.message ? data.error.message : ('HTTP ' + res.status);
        const err = makeError(code, message, res.status);
        if (res.status === 401 && opts.auth !== false) {
          clearAccount();
        }
        throw err;
      }
      return data && typeof data === 'object' ? data : { ok: true };
    } finally {
      clearTimeout(timer);
    }
  }

  async function startEmbedded() {
    server = createSocialServer({ dataFile: path.join(dataDir, 'lagon-social-data.json'), host: '127.0.0.1', port: localPort, quiet });
    try {
      await server.start();
      embeddedRunning = true;
      serverError = null;
      log('[Lagon Social] Eingebetteter Server gestartet: ' + localUrl);
    } catch (err) {
      embeddedRunning = false;
      serverError = err && err.code === 'EADDRINUSE' ? 'port_in_use' : (err && err.message ? err.message : String(err));
      if (serverError !== 'port_in_use') console.error('[Lagon Social] Eingebetteter Server fehlgeschlagen: ' + serverError);
      // Port belegt ist in Ordnung: vermutlich laeuft bereits ein Lagon-Server.
    }
  }

  async function stopEmbedded() {
    if (!server) return;
    try { await server.stop(); } catch { /* ignore */ }
    server = null;
    embeddedRunning = false;
  }

  async function pushPresence() {
    const tok = token();
    if (!tok) return;
    try {
      await apiRequest('/api/presence', {
        method: 'POST',
        body: { activity: gameActivity, offline: false },
        timeout: 3500
      });
      lastPresenceSync = Date.now();
    } catch { /* Server evtl. offline – Sync uebernimmt spaeter */ }
  }

  function setGameActivity(activity) {
    const next = activity && typeof activity === 'object' ? {
      type: activity.type === 'playing' ? 'playing' : 'idle',
      label: String(activity.label || '').slice(0, 80),
      version: String(activity.version || '').slice(0, 32),
      since: Date.now()
    } : null;
    const prev = gameActivity;
    if (JSON.stringify(prev) === JSON.stringify(next)) return;
    gameActivity = next;
    if (token()) pushPresence().catch(() => {});
  }

  async function sync(extra = {}) {
    if (!token()) {
      return { ok: true, loggedIn: false, info: serverInfo(), ...extra };
    }
    try {
      const data = await apiRequest('/api/sync', {
        method: 'POST',
        body: { activity: gameActivity }
      });
      return { ...data, ok: true, loggedIn: true, info: serverInfo(), ...extra };
    } catch (err) {
      const e = errObj(err);
      const out = { ok: false, error: e, loggedIn: !!token(), info: serverInfo(), ...extra };
      if (e.code === 'unauthorized') out.loggedIn = false;
      return out;
    }
  }

  function registerIpc() {
    if (!ipcMain) return;

    ipcMain.handle('social:info', async (_e, opts) => {
      if (opts && opts.testUrl != null) {
        let url = String(opts.testUrl || '').trim();
        if (!url) url = baseUrlFor(null);
        url = url.replace(/\/+$/, '');
        if (!/^https?:\/\//i.test(url)) {
          return { ok: false, error: { code: 'invalid_url', message: 'Invalid URL' } };
        }
        const started = Date.now();
        try {
          const health = await apiRequest('/api/health', { baseOverride: url, auth: false, timeout: 4500 });
          return {
            ok: true,
            latencyMs: Date.now() - started,
            health,
            info: serverInfo()
          };
        } catch (err) {
          return { ok: false, error: errObj(err) };
        }
      }
      return { ok: true, info: serverInfo(), account: { username: accountName() } };
    });

    ipcMain.handle('social:auth', async (_e, payload) => {
      const mode = payload && payload.mode === 'register' ? 'register' : 'login';
      const username = String(payload && payload.username != null ? payload.username : '').trim();
      const password = String(payload && payload.password != null ? payload.password : '');
      try {
        const data = await apiRequest('/api/auth/' + mode, {
          method: 'POST',
          body: { username, password },
          auth: false,
          timeout: 9000
        });
        if (!data.token || !data.user) return { ok: false, error: { code: 'bad_response', message: 'Invalid server response' } };
        store.set({ lagonAccount: { token: data.token, username: data.user.username } });
        pushPresence();
        const synced = await sync();
        return { ...synced, ok: true, loggedIn: true, info: serverInfo() };
      } catch (err) {
        return { ok: false, error: errObj(err), info: serverInfo() };
      }
    });

    ipcMain.handle('social:logout', async () => {
      try {
        if (token()) await apiRequest('/api/auth/logout', { method: 'POST', body: {}, timeout: 3000 });
      } catch { /* egal */ }
      clearAccount();
      return { ok: true, loggedIn: false, info: serverInfo() };
    });

    ipcMain.handle('social:sync', async (_e, payload) => {
      const extra = payload && typeof payload === 'object' ? (payload.extra || {}) : {};
      // Renderer kann eine kurze UI-Info mitsenden, die unveraendert zurueckkommt (nicht noetig, aber praktisch)
      return sync(extra && typeof extra === 'object' ? extra : {});
    });

    ipcMain.handle('social:messages', async (_e, payload) => {
      const withName = payload && payload.with ? String(payload.with) : '';
      const after = Math.max(0, Math.floor(Number(payload && payload.after) || 0));
      const limit = Math.max(1, Math.min(200, Math.floor(Number(payload && payload.limit) || 100)));
      const qs = new URLSearchParams();
      if (withName) qs.set('with', withName);
      if (after > 0) qs.set('after', String(after));
      qs.set('limit', String(limit));
      try {
        const data = await apiRequest('/api/messages?' + qs.toString());
        return { ...data, ok: true };
      } catch (err) {
        return { ok: false, error: errObj(err) };
      }
    });

    ipcMain.handle('social:send', async (_e, payload) => {
      const withName = payload && payload.with ? String(payload.with) : null;
      const text = payload && payload.text != null ? String(payload.text) : '';
      try {
        const data = await apiRequest('/api/messages', { method: 'POST', body: { with: withName, text } });
        return { ...data, ok: true };
      } catch (err) {
        return { ok: false, error: errObj(err) };
      }
    });

    ipcMain.handle('social:delete', async (_e, id) => {
      const num = Math.max(1, Math.floor(Number(id) || 0));
      try {
        const data = await apiRequest('/api/messages/' + num, { method: 'DELETE' });
        return { ...data, ok: true };
      } catch (err) {
        return { ok: false, error: errObj(err) };
      }
    });

    ipcMain.handle('social:read', async (_e, payload) => {
      const withName = payload && payload.with ? String(payload.with) : null;
      const id = Math.max(0, Math.floor(Number(payload && payload.id) || 0));
      try {
        const data = await apiRequest('/api/read', { method: 'POST', body: { with: withName, id } });
        return { ...data, ok: true };
      } catch (err) {
        return { ok: false, error: errObj(err) };
      }
    });

    ipcMain.handle('social:friend', async (_e, payload) => {
      const action = payload && payload.action ? String(payload.action) : '';
      const username = payload && payload.username ? String(payload.username) : '';
      if (!['request', 'accept', 'decline', 'cancel', 'remove'].includes(action)) {
        return { ok: false, error: { code: 'bad_request', message: 'Unknown action' } };
      }
      try {
        const data = await apiRequest('/api/friends/' + action, { method: 'POST', body: { username } });
        const synced = await sync();
        return { ...synced, ok: true, action, actionResult: data };
      } catch (err) {
        return { ok: false, error: errObj(err), info: serverInfo() };
      }
    });

    ipcMain.handle('social:status', async (_e, payload) => {
      const status = payload && payload.status != null ? String(payload.status) : '';
      try {
        const data = await apiRequest('/api/account/status', { method: 'POST', body: { status } });
        const synced = await sync();
        return { ...synced, ok: true, actionResult: data };
      } catch (err) {
        return { ok: false, error: errObj(err), info: serverInfo() };
      }
    });
  }

  return {
    startEmbedded,
    stopEmbedded,
    registerIpc,
    sync,
    setGameActivity,
    pushPresence,
    serverInfo,
    baseUrl: () => baseUrlFor(null),
    localUrl,
    getAccountUsername: accountName
  };
}

module.exports = { createSocialManager };
