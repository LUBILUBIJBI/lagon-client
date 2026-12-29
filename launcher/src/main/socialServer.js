'use strict';

/**
 * Lagon Social Server
 * Kleiner, abhaengigkeitsfreier HTTP-Server fuer Lagon Accounts, Freunde,
 * Freundschaftsanfragen, Global-Chat, Direktnachrichten und Presence.
 *
 * Kann direkt in den Launcher eingebettet (127.0.0.1) oder eigenstaendig
 * ueber server/lagon-social-server.js betrieben werden.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const VERSION = '1.0.0';
const DEFAULT_PORT = 47821;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ONLINE_WINDOW_MS = 15000;
const MAX_BODY_BYTES = 64 * 1024;
const MAX_MESSAGES_STORED = 5000;
const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const MIN_PASSWORD = 6;
const MAX_PASSWORD = 72;
const MAX_MESSAGE_CHARS = 400;
const MAX_STATUS_CHARS = 60;

function emptyDb() {
  return {
    version: 1,
    nextUserId: 1,
    nextMessageId: 1,
    users: {},
    sessions: {},
    friendships: [],
    requests: [],
    messages: []
  };
}

function normalizeDb(data) {
  const db = data && typeof data === 'object' ? data : emptyDb();
  if (!db.users || typeof db.users !== 'object') db.users = {};
  if (!db.sessions || typeof db.sessions !== 'object') db.sessions = {};
  if (!Array.isArray(db.friendships)) db.friendships = [];
  if (!Array.isArray(db.requests)) db.requests = [];
  if (!Array.isArray(db.messages)) db.messages = [];
  db.nextUserId = Math.max(Number(db.nextUserId) || 1, ...Object.keys(db.users).map((id) => Number(id) + 1), 1);
  const maxMsg = db.messages.reduce((m, msg) => Math.max(m, Number(msg && msg.id) || 0), 0);
  db.nextMessageId = Math.max(Number(db.nextMessageId) || 1, maxMsg + 1, 1);
  return db;
}

function loadDb(file) {
  try {
    if (!fs.existsSync(file)) return emptyDb();
    const raw = fs.readFileSync(file, 'utf8');
    return normalizeDb(JSON.parse(raw));
  } catch (err) {
    try {
      const backup = file + '.corrupt-' + Date.now();
      fs.renameSync(file, backup);
      console.error('[Lagon Social] Datendatei beschaedigt, gesichert nach ' + backup + ': ' + err.message);
    } catch { /* ignore */ }
    return emptyDb();
  }
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function hashPassword(password, saltHex) {
  return crypto.scryptSync(String(password), Buffer.from(saltHex, 'hex'), 64).toString('hex');
}

function safeEqualHex(a, b) {
  try {
    const ba = Buffer.from(String(a), 'hex');
    const bb = Buffer.from(String(b), 'hex');
    return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

function cleanText(value, maxLen, singleLine) {
  let text = value == null ? '' : String(value);
  text = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  if (singleLine) text = text.replace(/[\r\n\t]+/g, ' ');
  text = text.trim();
  if (text.length > maxLen) text = text.slice(0, maxLen);
  return text;
}

function bool(v) {
  return v === true;
}

function createSocialServer(options = {}) {
  const dataFile = path.resolve(options.dataFile || path.join(process.cwd(), 'lagon-social-data.json'));
  const host = options.host || '127.0.0.1';
  let port = options.port == null ? DEFAULT_PORT : Number(options.port);
  const quiet = !!options.quiet;
  const trustProxy = options.trustProxy != null ? !!options.trustProxy : process.env.LAGON_TRUST_PROXY === '1';
  const log = (...args) => { if (!quiet) console.log(...args); };
  // Optionaler GitHub-Backup-Sync fuer Hosting ohne persistente Platte (z.B. Render Free):
  // LAGON_GITHUB_TOKEN + LAGON_GITHUB_REPO=owner/repo (privates Repo empfohlen).
  const githubToken = String(options.githubToken || process.env.LAGON_GITHUB_TOKEN || '').trim();
  const githubRepo = String(options.githubRepo || process.env.LAGON_GITHUB_REPO || '').trim();
  const githubPath = String(options.githubPath || process.env.LAGON_GITHUB_PATH || 'lagon-social-data.json').replace(/^\/+/, '');
  const githubBranch = String(options.githubBranch || process.env.LAGON_GITHUB_BRANCH || 'main').trim() || 'main';
  const githubSync = !!(githubToken && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(githubRepo));
  let githubSha = null;
  let githubPushTimer = null;
  let githubPushInFlight = false;
  let githubPushPending = false;

  let db = loadDb(dataFile);
  pruneSessions();
  let httpServer = null;
  let boundPort = port;
  let lastHeartbeatSave = 0;
  const rateBuckets = new Map();

  function save() {
    try {
      fs.mkdirSync(path.dirname(dataFile), { recursive: true });
      const tmp = dataFile + '.tmp-' + process.pid;
      fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
      fs.renameSync(tmp, dataFile);
      lastHeartbeatSave = Date.now();
      scheduleGithubPush();
    } catch (err) {
      console.error('[Lagon Social] Speichern fehlgeschlagen: ' + err.message);
    }
  }

  function githubUrl() {
    const encodedPath = githubPath.split('/').map(encodeURIComponent).join('/');
    return `https://api.github.com/repos/${githubRepo}/contents/${encodedPath}`;
  }

  async function githubRequest(method, body) {
    const url = githubUrl() + (method === 'GET' ? '?ref=' + encodeURIComponent(githubBranch) : '');
    const headers = {
      Authorization: 'Bearer ' + githubToken,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'LagonSocialServer'
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  }

  async function loadGithubDb() {
    if (!githubSync) return null;
    try {
      const res = await githubRequest('GET');
      if (res.status === 404) return null;
      if (!res.ok) {
        console.error('[Lagon Social] GitHub-Laden fehlgeschlagen: HTTP ' + res.status);
        return null;
      }
      const data = await res.json();
      if (!data || typeof data.content !== 'string') return null;
      const text = Buffer.from(data.content.replace(/\s+/g, ''), 'base64').toString('utf8');
      const parsed = JSON.parse(text);
      githubSha = data.sha || null;
      return normalizeDb(parsed);
    } catch (err) {
      console.error('[Lagon Social] GitHub-Laden fehlgeschlagen: ' + (err && err.message ? err.message : err));
      return null;
    }
  }

  function scheduleGithubPush() {
    if (!githubSync) return;
    githubPushPending = true;
    if (githubPushTimer) return;
    githubPushTimer = setTimeout(() => {
      githubPushTimer = null;
      flushGithubPush();
    }, 1500);
    if (githubPushTimer.unref) githubPushTimer.unref();
  }

  async function flushGithubPush() {
    if (!githubSync || githubPushInFlight || !githubPushPending) return;
    githubPushInFlight = true;
    githubPushPending = false;
    try {
      const content = Buffer.from(JSON.stringify(db, null, 2), 'utf8').toString('base64');
      const body = { message: 'Update Lagon Social data', content, branch: githubBranch };
      if (githubSha) body.sha = githubSha;
      let res = await githubRequest('PUT', body);
      if (res.status === 409 || res.status === 422) {
        // Datei wurde extern geaendert -> aktuellen SHA holen und erneut versuchen
        const fresh = await githubRequest('GET');
        if (fresh.ok) {
          const info = await fresh.json();
          if (info && info.sha) {
            githubSha = info.sha;
            body.sha = info.sha;
            res = await githubRequest('PUT', body);
          }
        }
      }
      if (!res.ok) {
        console.error('[Lagon Social] GitHub-Sync fehlgeschlagen: HTTP ' + res.status);
        githubPushPending = true;
      } else {
        try {
          const saved = await res.json();
          if (saved && saved.content && saved.content.sha) githubSha = saved.content.sha;
        } catch { /* SHA bleibt alt */ }
      }
    } catch (err) {
      console.error('[Lagon Social] GitHub-Sync fehlgeschlagen: ' + (err && err.message ? err.message : err));
      githubPushPending = true;
    } finally {
      githubPushInFlight = false;
      if (githubPushPending) {
        if (githubPushTimer) clearTimeout(githubPushTimer);
        githubPushTimer = setTimeout(() => { githubPushTimer = null; flushGithubPush(); }, 4000);
        if (githubPushTimer.unref) githubPushTimer.unref();
      }
    }
  }

  function saveHeartbeatThrottled() {
    if (Date.now() - lastHeartbeatSave >= 30000) save();
  }

  function pruneSessions() {
    const now = Date.now();
    let changed = false;
    for (const [key, session] of Object.entries(db.sessions)) {
      if (!session || !session.expiresAt || session.expiresAt <= now || !db.users[session.userId]) {
        delete db.sessions[key];
        changed = true;
      }
    }
    return changed;
  }

  function pruneMessages() {
    if (db.messages.length <= MAX_MESSAGES_STORED) return;
    db.messages.splice(0, db.messages.length - MAX_MESSAGES_STORED);
  }

  function rateLimit(key, max, windowMs) {
    const now = Date.now();
    let bucket = rateBuckets.get(key);
    if (!bucket) {
      bucket = [];
      rateBuckets.set(key, bucket);
    }
    while (bucket.length && now - bucket[0] > windowMs) bucket.shift();
    if (bucket.length >= max) return false;
    bucket.push(now);
    if (rateBuckets.size > 2000) {
      for (const [k, arr] of rateBuckets) {
        if (!arr || !arr.length || now - arr[arr.length - 1] > windowMs) rateBuckets.delete(k);
      }
    }
    return true;
  }

  function userList() {
    return Object.values(db.users);
  }

  function findUserByName(username) {
    const lower = String(username || '').trim().toLowerCase();
    if (!lower) return null;
    return userList().find((u) => u.usernameLower === lower) || null;
  }

  function findUserById(id) {
    return id == null ? null : db.users[String(id)] || null;
  }

  function publicSelf(user) {
    return {
      id: user.id,
      username: user.username,
      status: user.status || '',
      createdAt: user.createdAt || 0
    };
  }

  function isOnline(user) {
    return !!user && !!user.lastSeen && Date.now() - user.lastSeen <= ONLINE_WINDOW_MS;
  }

  function publicUser(user) {
    const online = isOnline(user);
    let activity = null;
    if (online && user.activity && typeof user.activity === 'object') {
      activity = {
        type: user.activity.type === 'playing' ? 'playing' : 'idle',
        label: cleanText(user.activity.label || '', 80, true),
        version: cleanText(user.activity.version || '', 32, true),
        since: Number(user.activity.since) || 0
      };
    }
    return {
      id: user.id,
      username: user.username,
      status: user.status || '',
      online,
      lastSeen: Number(user.lastSeen) || 0,
      activity
    };
  }

  function friendIdsOf(userId) {
    const me = String(userId);
    const ids = new Set();
    for (const link of db.friendships) {
      if (!link) continue;
      if (String(link.a) === me) ids.add(String(link.b));
      else if (String(link.b) === me) ids.add(String(link.a));
    }
    return ids;
  }

  function areFriends(a, b) {
    const sa = String(a);
    const sb = String(b);
    return db.friendships.some((l) => l && ((String(l.a) === sa && String(l.b) === sb) || (String(l.a) === sb && String(l.b) === sa)));
  }

  function addFriendship(a, b) {
    if (areFriends(a, b)) return;
    db.friendships.push({ a: String(a), b: String(b), since: Date.now() });
  }

  function removeFriendship(a, b) {
    const sa = String(a);
    const sb = String(b);
    db.friendships = db.friendships.filter((l) => !l || !((String(l.a) === sa && String(l.b) === sb) || (String(l.a) === sb && String(l.b) === sa)));
  }

  function findRequest(from, to) {
    const sf = String(from);
    const st = String(to);
    return db.requests.find((r) => r && String(r.from) === sf && String(r.to) === st) || null;
  }

  function removeRequestsBetween(a, b) {
    const sa = String(a);
    const sb = String(b);
    db.requests = db.requests.filter((r) => !r || !(
      (String(r.from) === sa && String(r.to) === sb) || (String(r.from) === sb && String(r.to) === sa)
    ));
  }

  function createSession(user) {
    const token = crypto.randomBytes(32).toString('hex');
    db.sessions[sha256(token)] = {
      userId: user.id,
      createdAt: Date.now(),
      expiresAt: Date.now() + SESSION_TTL_MS
    };
    return token;
  }

  function authUser(req) {
    const header = String(req.headers.authorization || '');
    const match = /^Bearer\s+([a-f0-9]{64})$/i.exec(header.trim());
    if (!match) return null;
    const session = db.sessions[sha256(match[1])];
    if (!session) return null;
    if (!session.expiresAt || session.expiresAt <= Date.now()) {
      const key = sha256(match[1]);
      delete db.sessions[key];
      save();
      return null;
    }
    const user = findUserById(session.userId);
    if (!user) return null;
    return { user, tokenHash: sha256(match[1]), session };
  }

  function normalizeActivity(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const type = raw.type === 'playing' ? 'playing' : 'idle';
    const label = cleanText(raw.label || '', 80, true);
    const version = cleanText(raw.version || '', 32, true);
    return {
      type,
      label,
      version,
      since: Number(raw.since) || Date.now()
    };
  }

  function setActivity(user, raw) {
    if (raw === undefined) return false;
    const next = normalizeActivity(raw);
    const prev = user.activity;
    const changed = JSON.stringify(prev || null) !== JSON.stringify(next || null);
    user.activity = next;
    return changed;
  }

  function touchUser(user, allowSave) {
    user.lastSeen = Date.now();
    if (allowSave) save();
    else saveHeartbeatThrottled();
  }

  function messageDto(msg, viewerId) {
    const fromUser = findUserById(msg.from);
    const toUser = msg.to == null ? null : findUserById(msg.to);
    return {
      id: msg.id,
      fromId: msg.from,
      from: fromUser ? fromUser.username : '?',
      to: msg.to == null ? null : (toUser ? toUser.username : '?'),
      text: msg.deleted ? '' : (msg.text || ''),
      ts: msg.ts || 0,
      deleted: !!msg.deleted,
      own: String(msg.from) === String(viewerId)
    };
  }

  /** Berechnet Ungelesen-Zaehler und letzte IDs fuer Global + alle Freundes-DMs in einem Durchlauf. */
  function computeConversationStats(user, friendIds) {
    const reads = user.reads || (user.reads = { global: 0, dms: {} });
    if (!reads.dms || typeof reads.dms !== 'object') reads.dms = {};
    const me = String(user.id);
    const globalCursor = Number(reads.global) || 0;
    const cursors = new Map();
    for (const fid of friendIds) cursors.set(String(fid), Number(reads.dms[String(fid)]) || 0);
    let globalCount = 0;
    let globalLatest = 0;
    const dmCounts = new Map();
    const dmLatest = new Map();
    for (const msg of db.messages) {
      if (!msg || msg.deleted) continue;
      const from = String(msg.from);
      if (msg.to == null) {
        if (msg.id > globalLatest) globalLatest = msg.id;
        if (from !== me && msg.id > globalCursor) globalCount++;
        continue;
      }
      const to = String(msg.to);
      const other = from === me ? to : from;
      if (!cursors.has(other)) continue;
      if (msg.id > (dmLatest.get(other) || 0)) dmLatest.set(other, msg.id);
      if (from === other && msg.id > (cursors.get(other) || 0)) {
        dmCounts.set(other, (dmCounts.get(other) || 0) + 1);
      }
    }
    return { globalCount, globalLatest, dmCounts, dmLatest, reads };
  }

  function buildSync(user, activityInput) {
    let activityChanged = false;
    if (activityInput !== undefined) activityChanged = setActivity(user, activityInput);
    user.lastSeen = Date.now();
    if (activityChanged) save();
    else saveHeartbeatThrottled();

    const fids = friendIdsOf(user.id);
    const friends = [];
    for (const fid of fids) {
      const f = findUserById(fid);
      if (f) friends.push(publicUser(f));
    }
    friends.sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      if (!!a.activity !== !!b.activity) return a.activity ? -1 : 1;
      return a.username.localeCompare(b.username, undefined, { sensitivity: 'base' });
    });

    const incoming = [];
    const outgoing = [];
    for (const r of db.requests) {
      if (!r) continue;
      if (String(r.to) === String(user.id)) {
        const u = findUserById(r.from);
        if (u) incoming.push({ id: u.id, username: u.username, createdAt: r.createdAt || 0 });
      } else if (String(r.from) === String(user.id)) {
        const u = findUserById(r.to);
        if (u) outgoing.push({ id: u.id, username: u.username, createdAt: r.createdAt || 0 });
      }
    }
    incoming.sort((a, b) => b.createdAt - a.createdAt);
    outgoing.sort((a, b) => b.createdAt - a.createdAt);

    const stats = computeConversationStats(user, fids);
    const reads = stats.reads;
    const unread = { global: stats.globalCount, dms: {} };
    const latest = { global: stats.globalLatest, dms: {} };
    const readDms = {};
    for (const fid of fids) {
      const f = findUserById(fid);
      if (!f) continue;
      unread.dms[f.username] = stats.dmCounts.get(String(fid)) || 0;
      latest.dms[f.username] = stats.dmLatest.get(String(fid)) || 0;
      readDms[f.username] = Number(reads.dms[String(fid)]) || 0;
    }
    const onlineCount = userList().filter(isOnline).length;
    return {
      ok: true,
      now: Date.now(),
      user: publicSelf(user),
      friends,
      incoming,
      outgoing,
      unread,
      latest,
      reads: { global: Number(reads.global) || 0, dms: readDms },
      onlineCount
    };
  }

  function sendJson(res, status, payload) {
    const body = Buffer.from(JSON.stringify(payload), 'utf8');
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS'
    });
    res.end(body);
  }

  function fail(res, status, code, message) {
    sendJson(res, status, { ok: false, error: { code, message: message || code } });
  }

  function readJson(req) {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      let done = false;
      const finish = (err, value) => { if (done) return; done = true; if (err) reject(err); else resolve(value); };
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BODY_BYTES) {
          finish(Object.assign(new Error('Body too large'), { status: 413, code: 'payload_too_large' }));
          try { req.destroy(); } catch { /* ignore */ }
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (!chunks.length) return finish(null, {});
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return finish(null, {});
          finish(null, parsed);
        } catch {
          finish(Object.assign(new Error('Invalid JSON'), { status: 400, code: 'bad_request' }));
        }
      });
      req.on('error', (err) => finish(err));
      req.on('aborted', () => finish(Object.assign(new Error('Request aborted'), { status: 400, code: 'bad_request' })));
    });
  }

  function clientIp(req) {
    // X-Forwarded-For nur hinter einem vertrauenswuerdigen Reverse-Proxy auswerten,
    // sonst kann jeder direkte Client die Rate-Limits per gefaelschtem Header umgehen.
    if (trustProxy) {
      const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
      if (fwd) return fwd;
    }
    return (req.socket && req.socket.remoteAddress) || 'local';
  }

  async function handle(req, res) {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Max-Age': '86400'
      });
      res.end();
      return;
    }
    const url = new URL(req.url || '/', 'http://localhost');
    const pathname = url.pathname || '/';
    const method = req.method || 'GET';

    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        name: 'Lagon Social',
        version: VERSION,
        time: Date.now(),
        users: userList().length,
        online: userList().filter(isOnline).length
      });
    }

    if (method === 'POST' && (pathname === '/api/auth/register' || pathname === '/api/auth/login')) {
      if (!rateLimit('auth:' + clientIp(req), 30, 5 * 60 * 1000)) {
        return fail(res, 429, 'rate_limited', 'Too many attempts');
      }
      const body = await readJson(req);
      const username = String(body.username == null ? '' : body.username).trim();
      const password = String(body.password == null ? '' : body.password);
      if (password.length > MAX_PASSWORD) return fail(res, 400, 'password_too_long', 'Password is too long');
      if (pathname === '/api/auth/register') {
        if (!USERNAME_RE.test(username)) return fail(res, 400, 'invalid_username', 'Username must be 3-16 characters (A-Z, 0-9, _)');
        if (password.length < MIN_PASSWORD) return fail(res, 400, 'weak_password', 'Password must be at least 6 characters');
        if (findUserByName(username)) return fail(res, 409, 'username_taken', 'Username is already taken');
        const id = String(db.nextUserId++);
        const salt = crypto.randomBytes(16).toString('hex');
        const user = {
          id,
          username,
          usernameLower: username.toLowerCase(),
          passSalt: salt,
          passHash: hashPassword(password, salt),
          createdAt: Date.now(),
          status: '',
          lastSeen: Date.now(),
          activity: null,
          reads: { global: 0, dms: {} }
        };
        db.users[id] = user;
        const token = createSession(user);
        save();
        return sendJson(res, 201, { ok: true, token, user: publicSelf(user) });
      }
      const user = findUserByName(username);
      if (!user) {
        // gleiche Antwortzeit/Fehlermeldung wie bei falschem Passwort
        const dummySalt = '00'.repeat(16);
        hashPassword(password, dummySalt);
        return fail(res, 401, 'invalid_credentials', 'Invalid username or password');
      }
      const calc = hashPassword(password, user.passSalt);
      if (!safeEqualHex(calc, user.passHash)) {
        return fail(res, 401, 'invalid_credentials', 'Invalid username or password');
      }
      user.lastSeen = Date.now();
      const token = createSession(user);
      save();
      return sendJson(res, 200, { ok: true, token, user: publicSelf(user) });
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      const auth = authUser(req);
      if (auth) {
        delete db.sessions[auth.tokenHash];
        save();
      }
      return sendJson(res, 200, { ok: true });
    }

    if (!pathname.startsWith('/api/')) return fail(res, 404, 'not_found', 'Not found');

    const auth = authUser(req);
    if (!auth) return fail(res, 401, 'unauthorized', 'Not signed in');
    const user = auth.user;

    if (method === 'POST' && pathname === '/api/sync') {
      const body = await readJson(req);
      const payload = buildSync(user, body.activity);
      return sendJson(res, 200, payload);
    }

    if (method === 'POST' && pathname === '/api/presence') {
      const body = await readJson(req);
      if (body.offline === true) user.lastSeen = Date.now() - ONLINE_WINDOW_MS - 1000;
      else user.lastSeen = Date.now();
      if (setActivity(user, body.activity)) save();
      else saveHeartbeatThrottled();
      return sendJson(res, 200, { ok: true });
    }

    if (method === 'POST' && pathname === '/api/account/status') {
      const body = await readJson(req);
      const status = cleanText(body.status, MAX_STATUS_CHARS, true);
      user.status = status;
      save();
      return sendJson(res, 200, { ok: true, user: publicSelf(user) });
    }

    if (method === 'GET' && pathname === '/api/messages') {
      const after = Math.max(0, parseInt(url.searchParams.get('after') || '0', 10) || 0);
      const limit = Math.max(1, Math.min(200, parseInt(url.searchParams.get('limit') || '100', 10) || 100));
      const withName = (url.searchParams.get('with') || '').trim();
      let other = null;
      if (withName) {
        other = findUserByName(withName);
        if (!other) return fail(res, 404, 'user_not_found', 'User not found');
        if (String(other.id) === String(user.id)) return fail(res, 400, 'cannot_dm_self', 'Cannot message yourself');
        if (!areFriends(user.id, other.id)) return fail(res, 403, 'not_friends', 'Not friends');
      }
      const me = String(user.id);
      const otherId = other ? String(other.id) : null;
      let result = [];
      for (const msg of db.messages) {
        if (!msg) continue;
        if (withName) {
          if (msg.to == null) continue;
          const from = String(msg.from);
          const to = String(msg.to);
          if (!((from === me && to === otherId) || (from === otherId && to === me))) continue;
        } else {
          if (msg.to != null) continue;
        }
        if (after > 0 ? msg.id > after : true) result.push(msg);
      }
      if (!after && result.length > limit) result = result.slice(result.length - limit);
      else if (result.length > limit) result = result.slice(0, limit);
      user.lastSeen = Date.now();
      return sendJson(res, 200, {
        ok: true,
        messages: result.map((m) => messageDto(m, user.id)),
        latest: result.length ? result[result.length - 1].id : after
      });
    }

    if (method === 'POST' && pathname === '/api/messages') {
      const body = await readJson(req);
      if (!rateLimit('msg:' + user.id, 15, 10 * 1000)) return fail(res, 429, 'rate_limited', 'Slow down');
      const text = cleanText(body.text, MAX_MESSAGE_CHARS, false);
      if (!text) return fail(res, 400, 'empty_message', 'Message is empty');
      const withName = body.with == null ? '' : String(body.with).trim();
      let other = null;
      if (withName) {
        other = findUserByName(withName);
        if (!other) return fail(res, 404, 'user_not_found', 'User not found');
        if (String(other.id) === String(user.id)) return fail(res, 400, 'cannot_dm_self', 'Cannot message yourself');
        if (!areFriends(user.id, other.id)) return fail(res, 403, 'not_friends', 'Not friends');
      }
      const msg = {
        id: db.nextMessageId++,
        from: user.id,
        to: other ? other.id : null,
        text,
        ts: Date.now(),
        deleted: false
      };
      db.messages.push(msg);
      pruneMessages();
      user.lastSeen = Date.now();
      save();
      return sendJson(res, 201, { ok: true, message: messageDto(msg, user.id) });
    }

    if (method === 'DELETE' && pathname.startsWith('/api/messages/')) {
      const id = parseInt(pathname.slice('/api/messages/'.length), 10);
      const msg = db.messages.find((m) => m && m.id === id);
      if (!msg) return fail(res, 404, 'message_not_found', 'Message not found');
      if (String(msg.from) !== String(user.id)) return fail(res, 403, 'not_your_message', 'Not your message');
      if (!msg.deleted) {
        msg.deleted = true;
        msg.text = '';
        msg.deletedAt = Date.now();
        save();
      }
      return sendJson(res, 200, { ok: true });
    }

    if (method === 'POST' && pathname === '/api/read') {
      const body = await readJson(req);
      const maxId = Math.max(0, Math.floor(Number(body.id) || 0));
      const reads = user.reads || (user.reads = { global: 0, dms: {} });
      if (!reads.dms || typeof reads.dms !== 'object') reads.dms = {};
      const withName = body.with == null ? '' : String(body.with).trim();
      if (withName) {
        const other = findUserByName(withName);
        if (!other) return fail(res, 404, 'user_not_found', 'User not found');
        if (!areFriends(user.id, other.id)) return fail(res, 403, 'not_friends', 'Not friends');
        const cur = Number(reads.dms[String(other.id)]) || 0;
        if (maxId > cur) reads.dms[String(other.id)] = maxId;
      } else if (maxId > (Number(reads.global) || 0)) {
        reads.global = maxId;
      }
      save();
      return sendJson(res, 200, { ok: true });
    }

    if (method === 'POST' && pathname.startsWith('/api/friends/')) {
      const action = pathname.slice('/api/friends/'.length);
      if (!['request', 'accept', 'decline', 'cancel', 'remove'].includes(action)) {
        return fail(res, 404, 'not_found', 'Not found');
      }
      if (action === 'request' && !rateLimit('friendreq:' + user.id, 20, 60 * 1000)) {
        return fail(res, 429, 'rate_limited', 'Slow down');
      }
      const body = await readJson(req);
      const targetName = String(body.username == null ? '' : body.username).trim();
      const target = findUserByName(targetName);
      if (!target) return fail(res, 404, 'user_not_found', 'User not found');
      if (String(target.id) === String(user.id)) return fail(res, 400, 'self_action', 'Cannot add yourself');
      user.lastSeen = Date.now();
      if (action === 'request') {
        if (areFriends(user.id, target.id)) return fail(res, 409, 'already_friends', 'Already friends');
        const existingOut = findRequest(user.id, target.id);
        if (existingOut) return fail(res, 409, 'request_exists', 'Request already sent');
        const incoming = findRequest(target.id, user.id);
        if (incoming) {
          removeRequestsBetween(user.id, target.id);
          addFriendship(user.id, target.id);
          save();
          return sendJson(res, 200, { ok: true, accepted: true });
        }
        db.requests.push({ from: user.id, to: target.id, createdAt: Date.now() });
        save();
        return sendJson(res, 200, { ok: true, requested: true });
      }
      if (action === 'accept') {
        const reqObj = findRequest(target.id, user.id);
        if (!reqObj) {
          if (areFriends(user.id, target.id)) return sendJson(res, 200, { ok: true });
          return fail(res, 404, 'no_request', 'No open request');
        }
        removeRequestsBetween(user.id, target.id);
        addFriendship(user.id, target.id);
        save();
        return sendJson(res, 200, { ok: true });
      }
      if (action === 'decline') {
        const reqObj = findRequest(target.id, user.id);
        if (!reqObj) return fail(res, 404, 'no_request', 'No open request');
        removeRequestsBetween(user.id, target.id);
        save();
        return sendJson(res, 200, { ok: true });
      }
      if (action === 'cancel') {
        const reqObj = findRequest(user.id, target.id);
        if (!reqObj) return fail(res, 404, 'no_request', 'No open request');
        removeRequestsBetween(user.id, target.id);
        save();
        return sendJson(res, 200, { ok: true });
      }
      if (action === 'remove') {
        removeFriendship(user.id, target.id);
        removeRequestsBetween(user.id, target.id);
        save();
        return sendJson(res, 200, { ok: true });
      }
    }

    return fail(res, 404, 'not_found', 'Not found');
  }

  async function start() {
    if (httpServer) return { url: `http://${host}:${boundPort}`, port: boundPort };
    if (githubSync) {
      const remote = await loadGithubDb();
      if (remote) {
        db = remote;
        pruneSessions();
        log('[Lagon Social] Daten aus GitHub geladen (' + githubRepo + '/' + githubPath + ')');
      }
    }
    return new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        handle(req, res).catch((err) => {
          const status = err && err.status ? err.status : 500;
          const code = err && err.code ? err.code : 'internal_error';
          if (status >= 500) console.error('[Lagon Social] Request error:', err);
          try {
            if (!res.headersSent) fail(res, status, code, status >= 500 ? 'Internal server error' : err.message);
            else try { res.end(); } catch { /* ignore */ }
          } catch { /* ignore */ }
        });
      });
      server.on('error', (err) => reject(err));
      server.listen(port, host, () => {
        httpServer = server;
        const addr = server.address();
        if (addr && typeof addr === 'object') boundPort = addr.port;
        log(`[Lagon Social] Server laeuft auf http://${host}:${boundPort} (Daten: ${dataFile})`);
        resolve({ url: `http://${host}:${boundPort}`, port: boundPort });
      });
    });
  }

  async function stop() {
    if (githubPushTimer) {
      clearTimeout(githubPushTimer);
      githubPushTimer = null;
      if (githubPushPending) await flushGithubPush();
    }
    return new Promise((resolve) => {
      if (!httpServer) return resolve();
      const server = httpServer;
      httpServer = null;
      try { server.close(() => resolve()); } catch { resolve(); }
      setTimeout(resolve, 1200);
    });
  }

  return {
    start,
    stop,
    dataFile,
    get port() { return boundPort; },
    get url() { return `http://${host}:${boundPort}`; }
  };
}

module.exports = { createSocialServer, VERSION, DEFAULT_PORT };
