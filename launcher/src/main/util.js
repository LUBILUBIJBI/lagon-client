'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');

const UA = 'LagonClient/0.1.0 (Electron launcher)';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function hashFile(file, algo = 'sha1') {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash(algo);
    const stream = fs.createReadStream(file);
    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function fileExists(file) {
  try {
    const stat = await fsp.stat(file);
    return stat.isFile() ? stat : null;
  } catch {
    return null;
  }
}

async function fetchJson(url, opts = {}) {
  let lastError;
  const attempts = opts.attempts || 3;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json', ...(opts.headers || {}) },
        signal: AbortSignal.timeout(opts.timeout || 45000)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} für ${url}`);
      return await res.json();
    } catch (err) {
      lastError = err;
      if (attempt < attempts - 1) await sleep(500 * (attempt + 1));
    }
  }
  throw lastError;
}

async function fetchBuffer(url, opts = {}) {
  let lastError;
  const attempts = opts.attempts || 3;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const res = await fetch(url, {
        method: opts.method || 'GET',
        headers: { 'User-Agent': UA, ...(opts.headers || {}) },
        body: opts.body,
        signal: AbortSignal.timeout(opts.timeout || 45000)
      });
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { /* plain text */ }
      return { ok: res.ok, status: res.status, data, text };
    } catch (err) {
      lastError = err;
      if (attempt < attempts - 1) await sleep(500 * (attempt + 1));
    }
  }
  throw lastError;
}

/**
 * Download a file to dest with optional sha1/size verification and resume-safe
 * temp file handling. Returns { downloaded: boolean, bytes }.
 */
async function downloadFile(url, dest, opts = {}) {
  const { sha1 = null, size = null, onBytes = null, attempts = 5, existing = 'auto' } = opts;

  const existingStat = await fileExists(dest);
  if (existingStat && existing !== 'force') {
    if (sha1) {
      if (existing === 'size-only' && size != null) {
        if (existingStat.size === size) return { downloaded: false, bytes: existingStat.size };
      } else {
        const actual = await hashFile(dest);
        if (actual === sha1) return { downloaded: false, bytes: existingStat.size };
      }
    } else if (size != null) {
      if (existingStat.size === size) return { downloaded: false, bytes: existingStat.size };
    } else if (existingStat.size > 0 && existing === 'trust') {
      return { downloaded: false, bytes: existingStat.size };
    }
  }

  await fsp.mkdir(path.dirname(dest), { recursive: true });

  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const tmp = `${dest}.part-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
    const controller = new AbortController();
    const stallTimeout = opts.stallTimeout || 30000;
    let stallTimer = null;
    const armStall = () => {
      if (stallTimer) clearTimeout(stallTimer);
      stallTimer = setTimeout(() => controller.abort(new Error('Zeitüberschreitung beim Download')), stallTimeout);
    };
    try {
      armStall();
      const res = await fetch(url, {
        headers: { 'User-Agent': UA },
        signal: controller.signal
      });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} für ${url}`);
      armStall();
      const total = Number(res.headers.get('content-length')) || size || 0;
      let received = 0;
      const hash = sha1 ? crypto.createHash('sha1') : null;
      const meter = new Transform({
        transform(chunk, _enc, callback) {
          armStall();
          received += chunk.length;
          if (hash) hash.update(chunk);
          if (onBytes) {
            try { onBytes(chunk.length, received, total); } catch { /* ignore listener errors */ }
          }
          callback(null, chunk);
        }
      });
      await pipeline(Readable.fromWeb(res.body), meter, fs.createWriteStream(tmp));
      if (stallTimer) clearTimeout(stallTimer);
      if (size != null && received !== size) throw new Error(`Größe stimmt nicht (${received} statt ${size}): ${url}`);
      if (hash) {
        const actual = hash.digest('hex');
        if (actual !== sha1) throw new Error(`SHA1 stimmt nicht für ${url}`);
      }
      await fsp.rm(dest, { force: true });
      await fsp.rename(tmp, dest);
      return { downloaded: true, bytes: received };
    } catch (err) {
      if (stallTimer) clearTimeout(stallTimer);
      lastError = err;
      await fsp.rm(tmp, { force: true }).catch(() => {});
      if (attempt < attempts - 1) await sleep(500 * (attempt + 1));
    }
  }
  throw lastError;
}

/** Run an async worker over items with limited concurrency. */
async function runPool(items, concurrency, worker) {
  let next = 0;
  let failed = null;
  const workers = [];
  const count = Math.min(concurrency, items.length);
  for (let w = 0; w < count; w += 1) {
    workers.push((async () => {
      while (!failed) {
        const index = next;
        if (index >= items.length) return;
        next += 1;
        try {
          await worker(items[index], index);
        } catch (err) {
          failed = failed || err;
          return;
        }
      }
    })());
  }
  await Promise.all(workers);
  if (failed) throw failed;
}

function offlineUuid(name) {
  const bytes = crypto.createHash('md5').update(`OfflinePlayer:${name}`, 'utf8').digest();
  bytes[6] = (bytes[6] & 0x0f) | 0x30;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function throttle(fn, ms = 120) {
  let last = 0;
  let pending = null;
  let timer = null;
  const invoke = () => {
    last = Date.now();
    timer = null;
    const args = pending;
    pending = null;
    if (args) fn(...args);
  };
  return (...args) => {
    pending = args;
    const wait = ms - (Date.now() - last);
    if (wait <= 0) invoke();
    else if (!timer) timer = setTimeout(invoke, wait);
  };
}

module.exports = {
  UA,
  sleep,
  hashFile,
  fileExists,
  fetchJson,
  fetchBuffer,
  downloadFile,
  runPool,
  offlineUuid,
  throttle
};
