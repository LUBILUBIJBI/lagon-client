'use strict';

/**
 * Bereitet dist/win-unpacked für electron-builder vor:
 *  - entpackt das offizielle Electron-Release (gleiche Version wie in launcher/)
 *  - benennt die ausführbare Datei in "Lagon.exe" um (angezeigter Name bleibt "Lagon")
 *  - kopiert App, Assets und node_modules (inkl. adm-zip)
 *  - setzt das Lagon-Icon als Ressource in Lagon.exe
 *
 * Danach: cd launcher && npm run build  ->  dist/Lagon.exe
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const LAUNCHER = path.join(ROOT, 'launcher');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(DIST, 'win-unpacked');
const CACHE = path.join(DIST, '.cache');

function log(msg) { console.log('[build] ' + msg); }

function download(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 1024 * 1024) {
    log('Cache: ' + path.basename(dest));
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    log('Download: ' + url);
    const tmp = dest + '.part';
    const file = fs.createWriteStream(tmp);
    const req = https.get(url, { headers: { 'User-Agent': 'lagon-build' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close();
        fs.rmSync(tmp, { force: true });
        res.resume();
        return download(res.headers.location, dest).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        file.close();
        fs.rmSync(tmp, { force: true });
        return reject(new Error('HTTP ' + res.statusCode + ' für ' + url));
      }
      const total = Number(res.headers['content-length']) || 0;
      let got = 0;
      let last = 0;
      res.on('data', (chunk) => {
        got += chunk.length;
        if (Date.now() - last > 4000) {
          last = Date.now();
          log(`  ${(got / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} MB`);
        }
      });
      res.pipe(file);
      file.on('finish', () => file.close(() => { fs.renameSync(tmp, dest); resolve(); }));
    });
    req.on('error', (err) => { file.close(); fs.rmSync(tmp, { force: true }); reject(err); });
    req.setTimeout(120000, () => req.destroy(new Error('Download-Timeout: ' + url)));
  });
}

function copyDir(src, dest, filter) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (filter && !filter(s, entry)) continue;
    if (entry.isDirectory()) copyDir(s, d, filter);
    else if (entry.isFile()) fs.copyFileSync(s, d);
  }
}

async function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(LAUNCHER, 'package.json'), 'utf8'));
  const electronVersion = String((pkg.devDependencies || {}).electron || '').replace(/^[^\d]*/, '');
  if (!electronVersion) throw new Error('Electron-Version in launcher/package.json fehlt.');
  fs.mkdirSync(CACHE, { recursive: true });
  fs.mkdirSync(DIST, { recursive: true });

  const zip = path.join(CACHE, `electron-v${electronVersion}-win32-x64.zip`);
  await download(`https://github.com/electron/electron/releases/download/v${electronVersion}/electron-v${electronVersion}-win32-x64.zip`, zip);

  if (fs.existsSync(OUT)) fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  log('Entpacke Electron…');
  const extractScript = `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${zip.replace(/'/g, "''")}', '${OUT.replace(/'/g, "''")}')`;
  execFileSync('powershell', ['-NoProfile', '-Command', extractScript], { stdio: 'inherit' });

  const oldExe = path.join(OUT, 'electron.exe');
  const newExe = path.join(OUT, 'Lagon.exe');
  if (!fs.existsSync(oldExe)) throw new Error('electron.exe nicht im Archiv gefunden.');
  fs.renameSync(oldExe, newExe);
  for (const junk of ['resources\\default_app.asar']) {
    fs.rmSync(path.join(OUT, junk), { force: true });
  }

  log('Kopiere App…');
  fs.rmSync(path.join(OUT, 'resources', 'app'), { recursive: true, force: true });
  copyDir(path.join(LAUNCHER, 'src'), path.join(OUT, 'resources', 'app', 'src'));
  copyDir(path.join(LAUNCHER, 'assets'), path.join(OUT, 'resources', 'app', 'assets'));
  fs.copyFileSync(path.join(LAUNCHER, 'package.json'), path.join(OUT, 'resources', 'app', 'package.json'));
  // Runtime-Abhängigkeiten (adm-zip + dessen Abhängigkeiten)
  const runtimeDeps = ['adm-zip'];
  for (const dep of runtimeDeps) {
    const src = path.join(LAUNCHER, 'node_modules', dep);
    if (!fs.existsSync(src)) throw new Error(`node_modules/${dep} fehlt – bitte in launcher/ "npm install" ausführen.`);
    copyDir(src, path.join(OUT, 'resources', 'app', 'node_modules', dep));
  }

  log('Fertig: ' + newExe + ' (Icon/Version setzt electron-builder beim Verpacken)');
}

main().catch((err) => { console.error('[build] FEHLER:', err.message); process.exit(1); });
