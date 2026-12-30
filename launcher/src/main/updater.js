'use strict';

/**
 * Selbst-Update für Lagon Client:
 *  - portable Lagon.exe: neue Lagon.exe herunterladen und nach dem Beenden austauschen
 *  - installierte App (Lagon-Setup.exe): Setup still installieren und danach neu starten
 * Fragt GitHub Releases ab, vergleicht die Version und lädt das passende Paket
 * in den Puffer, bevor der Launcher es beim Beenden anwendet.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const { spawn, execFileSync } = require('child_process');

const RELEASES_URL = 'https://api.github.com/repos/{repo}/releases/latest';
const UA = 'LagonClient-Updater/0.2.0';

let cachedRepo = undefined;

/** Repository (owner/name) aus package.json oder --update-repo=owner/name oder Git-Remote. */
function resolveRepo(app, rootDir) {
  if (cachedRepo !== undefined) return cachedRepo;
  cachedRepo = null;
  const argv = process.argv.slice(1);
  const arg = argv.find((a) => a.startsWith('--update-repo='));
  if (arg) {
    cachedRepo = arg.slice('--update-repo='.length).trim();
    return cachedRepo;
  }
  try {
    const fromEnv = process.env.LAGON_UPDATE_REPO;
    if (fromEnv) { cachedRepo = fromEnv.trim(); return cachedRepo; }
  } catch { /* ignore */ }
  try {
    const pkgFile = path.join(rootDir, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
    if (pkg.repository) {
      const url = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository.url;
      const m = /github\.com[/:]([^/]+)\/([^/.]+)(?:\.git)?/i.exec(String(url || ''));
      if (m && !/^DEIN-NAME$/i.test(m[1])) { cachedRepo = `${m[1]}/${m[2]}`; return cachedRepo; }
    }
  } catch { /* ignore */ }
  // Fallback: Git-Remote lesen (source checkout)
  try {
    const out = execFileSync('git', ['-C', path.join(rootDir, '..'), 'remote', 'get-url', 'origin'], { timeout: 4000, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').trim();
    const m = /github\.com[/:]([^/]+)\/([^/.]+)(?:\.git)?/i.exec(out);
    if (m) { cachedRepo = `${m[1]}/${m[2]}`; return cachedRepo; }
  } catch { /* ignore */ }
  return null;
}

/** Läuft der Launcher als portable Lagon.exe (electron-builder Portable)? */
function isPortableRuntime() {
  return !!(process.env.PORTABLE_EXECUTABLE_FILE || process.env.PORTABLE_EXECUTABLE_DIR);
}

/** Pfad der EXE, die ausgetauscht wird: bei Portable die Wrapper-Lagon.exe, sonst Lagon.exe. */
function launcherExePath() {
  return process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
}

/** Selbst-Updates gehen nur in der gebauten Windows-App (Lagon.exe), nicht im Entwicklungsmodus. */
function canSelfUpdate() {
  if (process.platform !== 'win32') return false;
  return /^Lagon\.exe$/i.test(path.basename(launcherExePath()));
}

function parseVersion(v) {
  return String(v || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
}

function isNewer(remote, local) {
  const a = parseVersion(remote);
  const b = parseVersion(local);
  for (let i = 0; i < 3; i += 1) {
    const x = a[i] || 0, y = b[i] || 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
}

/** Wählt aus den Release-Dateien das passende Paket für portable oder installierte App. */
function pickReleaseAsset(assets, mode) {
  const list = (Array.isArray(assets) ? assets : []).filter((a) => a && a.name && a.browser_download_url);
  if (mode === 'portable') {
    return list.find((a) => /^lagon\.exe$/i.test(a.name))
      || list.find((a) => /^lagon.*\.exe$/i.test(a.name) && !/setup/i.test(a.name))
      || null;
  }
  return list.find((a) => /^lagon[-_ ]?setup.*\.exe$/i.test(a.name))
    || list.find((a) => /setup/i.test(a.name) && /\.exe$/i.test(a.name))
    || null;
}

function requestJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': UA, Accept: 'application/vnd.github+json' } }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        if (res.statusCode !== 200) {
          const err = new Error(`HTTP ${res.statusCode}`);
          err.statusCode = res.statusCode;
          return reject(err);
        }
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.setTimeout(15000, () => req.destroy(new Error('Zeitüberschreitung')));
  });
}

/**
 * Liefert { available, version, url, mode, size, notes } oder wirft.
 * mode: 'portable' (Lagon.exe) oder 'installed' (Lagon-Setup.exe).
 */
async function checkForUpdate({ currentVersion, repo, portable = isPortableRuntime() }) {
  if (!repo) return { available: false, version: null, reason: 'kein Repository hinterlegt' };
  const mode = portable ? 'portable' : 'installed';
  let data;
  try {
    data = await requestJson(RELEASES_URL.replace('{repo}', repo));
  } catch (err) {
    if (err && err.statusCode === 404) return { available: false, version: null, reason: 'noch kein Release veröffentlicht' };
    throw err;
  }
  const tag = data.tag_name || data.name || '';
  const wantVersion = String(currentVersion || '0.1.0');
  if (!isNewer(tag, wantVersion)) return { available: false, version: tag || null, mode };
  const asset = pickReleaseAsset(data.assets, mode);
  if (!asset) {
    return {
      available: false,
      version: tag || null,
      mode,
      reason: mode === 'portable' ? 'kein Lagon.exe im Release' : 'kein Lagon-Setup.exe im Release'
    };
  }
  return {
    available: true,
    version: tag,
    name: data.name || tag,
    url: asset.browser_download_url,
    mode,
    size: asset.size || null,
    notes: data.body || '',
    publishedAt: data.published_at || null
  };
}

function downloadToFile(url, dest, onProgress, redirects = 0) {
  return new Promise((resolve, reject) => {
    const tmp = dest + '.part';
    let settled = false;
    let file = null;
    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      if (err) {
        try { if (file) file.destroy(); } catch { /* ignore */ }
        try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
        reject(err);
      } else {
        resolve(value);
      }
    };
    const req = https.get(url, { headers: { 'User-Agent': UA } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if (redirects >= 5) return finish(new Error('Zu viele Weiterleitungen beim Download'));
        try {
          const { URL } = require('url');
          const nextUrl = new URL(res.headers.location, url).toString();
          if (!/^https:\/\//i.test(nextUrl)) return finish(new Error('Unsicheres Redirect-Ziel beim Download'));
          return downloadToFile(nextUrl, dest, onProgress, redirects + 1).then((value) => {
            if (!settled) { settled = true; resolve(value); }
          }, (err) => {
            if (!settled) { settled = true; reject(err); }
          });
        } catch (err) {
          return finish(err);
        }
      }
      if (res.statusCode !== 200) {
        res.resume();
        return finish(new Error('HTTP ' + res.statusCode));
      }
      let got = 0;
      try {
        fs.rmSync(tmp, { force: true });
        file = fs.createWriteStream(tmp);
      } catch (err) {
        return finish(err);
      }
      file.on('error', (err) => { try { res.destroy(); } catch { /* ignore */ } finish(err); });
      res.on('error', (err) => finish(err));
      res.on('aborted', () => finish(new Error('Download abgebrochen')));
      const total = Number(res.headers['content-length']) || 0;
      res.on('data', (chunk) => {
        got += chunk.length;
        if (onProgress) { try { onProgress(got, total); } catch { /* ignore */ } }
      });
      res.pipe(file);
      file.on('finish', () => file.close((closeErr) => {
        if (settled) return;
        if (closeErr) return finish(closeErr);
        try {
          if (fs.existsSync(dest)) fs.rmSync(dest, { force: true });
          fs.renameSync(tmp, dest);
          if (!settled) { settled = true; resolve({ bytes: got }); }
        } catch (e) { finish(e); }
      }));
    });
    req.on('error', (err) => finish(err));
    req.setTimeout(180000, () => { req.destroy(new Error('Zeitüberschreitung beim Download')); try { if (file) file.destroy(); } catch { /* ignore */ } });
  });
}

/** Lädt das Update paket in den Puffer (Portable: neben die Wrapper-EXE, installiert: %TEMP%). */
async function downloadUpdate(info, { currentExePath, onProgress }) {
  if (!info || !info.url) throw new Error('Keine Update-URL vorhanden.');
  const mode = info.mode || (isPortableRuntime() ? 'portable' : 'installed');
  const dir = mode === 'portable' ? path.dirname(currentExePath) : path.join(os.tmpdir(), 'LagonUpdate');
  const dest = path.join(dir, mode === 'portable' ? 'Lagon.exe.new' : 'Lagon-Setup.exe');
  fs.mkdirSync(dir, { recursive: true });
  fs.rmSync(dest, { force: true });
  await downloadToFile(info.url, dest, onProgress);
  if (info.size && Number.isFinite(Number(info.size))) {
    const got = fs.statSync(dest).size;
    if (got !== Number(info.size)) {
      try { fs.rmSync(dest, { force: true }); } catch { /* ignore */ }
      throw new Error(`Update-Download unvollständig (${got}/${info.size} Bytes)`);
    }
  }
  return { file: dest, mode };
}

function quotePs(value) {
  return String(value).replace(/'/g, "''");
}

function spawnHiddenPowerShell(script) {
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  // Hinweis: Ein direkt detached gestartetes powershell.exe beendet sich unter Windows
  // teils sofort wieder (ohne das Skript auszuführen). Der Umweg über "cmd /c start"
  // startet den Helfer zuverlässig im Hintergrund.
  const line = `start "" /min powershell -NoProfile -NonInteractive -WindowStyle Hidden -EncodedCommand ${encoded}`;
  const comspec = process.env.ComSpec || 'cmd.exe';
  const child = spawn(comspec, ['/d', '/s', '/c', line], { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true });
  child.unref();
}

/**
 * Tauscht nach dem Beenden des Launchers das Update aus und startet neu.
 * - installed: Lagon-Setup.exe still (/S --force-run) installieren und danach starten
 * - portable: Lagon.exe durch Lagon.exe.new ersetzen und neu starten
 */
function applyUpdateOnExit(currentExePath, newFile, restart = true, options = {}) {
  if (process.platform !== 'win32') return false;
  const mode = options.mode || (isPortableRuntime() ? 'portable' : 'installed');
  const pid = Number(options.pid || process.pid);
  try {
    if (mode === 'installed') {
      const logFile = path.join(os.tmpdir(), 'LagonUpdate', 'update.log');
      const script = [
        "$ErrorActionPreference='SilentlyContinue'",
        `$pidToWait=${pid}; $new='${quotePs(newFile)}'; $exe='${quotePs(currentExePath)}'; $log='${quotePs(logFile)}'`,
        'New-Item -ItemType Directory -Force -Path (Split-Path -Parent $log) | Out-Null',
        "Set-Content -LiteralPath $log -Value 'Update-Helfer gestartet.'",
        'for($i=0;$i -lt 240;$i++){ if(-not (Get-Process -Id $pidToWait -ErrorAction SilentlyContinue)){ break }; Start-Sleep -Milliseconds 250 }',
        'Start-Sleep -Milliseconds 500',
        "Add-Content -LiteralPath $log -Value 'Installiere Update...'",
        '$p = Start-Process -FilePath $new -ArgumentList "/S" -PassThru',
        'if($p){ $p.WaitForExit(); $code = $p.ExitCode } else { $code = "Start fehlgeschlagen" }',
        'Add-Content -LiteralPath $log -Value ("Setup beendet: " + $code)',
        'Start-Sleep -Milliseconds 800',
        'Remove-Item -LiteralPath $new -Force -ErrorAction SilentlyContinue',
        restart ? 'if(Test-Path -LiteralPath $exe){ Start-Process -FilePath $exe; Add-Content -LiteralPath $log -Value "Lagon Client neu gestartet." }' : ''
      ].filter(Boolean).join('; ');
      spawnHiddenPowerShell(script);
      return true;
    }
    const script = [
      "$ErrorActionPreference='SilentlyContinue'",
      'Start-Sleep -Milliseconds 900',
      `$new='${quotePs(newFile)}'; $cur='${quotePs(currentExePath)}'`,
      'for($i=0;$i -lt 60;$i++){ try { Move-Item -LiteralPath $new -Destination $cur -Force -ErrorAction Stop; break } catch { Start-Sleep -Milliseconds 500 } }',
      restart ? 'Start-Process -FilePath $cur' : ''
    ].filter(Boolean).join('; ');
    spawnHiddenPowerShell(script);
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  resolveRepo,
  isPortableRuntime,
  launcherExePath,
  canSelfUpdate,
  pickReleaseAsset,
  isNewer,
  checkForUpdate,
  downloadUpdate,
  applyUpdateOnExit
};
