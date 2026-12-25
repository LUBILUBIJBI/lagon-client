'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { fetchJson, downloadFile, runPool, throttle, fileExists } = require('./util');
const mojang = require('./mojang');

function javaBinary(dir) {
  if (process.platform === 'win32') return path.join(dir, 'bin', 'javaw.exe');
  return path.join(dir, 'bin', 'java');
}

function javaComponentFor(versionJson) {
  if (versionJson && versionJson.javaVersion && versionJson.javaVersion.component) {
    return versionJson.javaVersion.component;
  }
  return 'jre-legacy';
}

/** Download the Mojang Java runtime for a version if it is not there yet. */
async function ensureJava(component, gameDir, emit = () => {}) {
  const dir = path.join(gameDir, 'runtime', component);
  const exe = javaBinary(dir);
  const marker = path.join(dir, '.lagon-java.json');

  if ((await fileExists(exe)) && (await fileExists(marker))) {
    emit({ phase: 'java', label: 'Java', detail: 'bereits vorhanden', current: 1, total: 1, done: true, cached: true });
    return exe;
  }

  const all = await mojang.getJavaRuntimeList();
  const platformKey = mojang.javaPlatformKey();
  const candidates = (all[platformKey] || {})[component];
  if (!candidates || !candidates.length) {
    throw new Error(`Kein Java-Runtime „${component}“ für ${platformKey} verfügbar.`);
  }
  const entry = candidates[0];
  emit({ phase: 'java', label: 'Java', detail: `${entry.version.name} wird geladen…`, current: 0, total: 1 });
  const manifest = await fetchJson(entry.manifest.url);
  const entries = Object.entries(manifest.files || {});
  const files = entries.filter(([, value]) => value.type === 'file' && value.downloads && value.downloads.raw);
  const total = files.length;
  const bytesTotal = files.reduce((sum, [, value]) => sum + (value.downloads.raw.size || 0), 0);

  for (const [rel, value] of entries) {
    if (value.type === 'directory') await fsp.mkdir(path.join(dir, rel), { recursive: true });
  }

  let done = 0;
  let bytes = 0;
  const report = throttle(() => {
    emit({
      phase: 'java',
      label: 'Java',
      detail: `${entry.version.name} (${Math.round(bytes / 1048576)} / ${Math.round(bytesTotal / 1048576)} MB)`,
      current: done,
      total,
      bytes,
      bytesTotal
    });
  }, 120);

  await runPool(files, 12, async ([rel, value]) => {
    const raw = value.downloads.raw;
    const dest = path.join(dir, rel);
    const resolved = path.resolve(dest);
    if (!resolved.startsWith(path.resolve(dir) + path.sep)) throw new Error('Ungültiger Java-Pfad: ' + rel);
    await downloadFile(raw.url, dest, {
      sha1: raw.sha1 || null,
      size: raw.size != null ? raw.size : null,
      onBytes: (n) => { bytes += n; report(); }
    });
    done += 1;
    report();
  });

  await fsp.writeFile(marker, JSON.stringify({
    component,
    version: entry.version.name,
    installedAt: new Date().toISOString()
  }, null, 2), 'utf8');

  if (!(await fileExists(exe))) throw new Error('Java wurde installiert, aber die Startdatei fehlt: ' + exe);
  emit({ phase: 'java', label: 'Java', detail: entry.version.name, current: total, total, bytes, bytesTotal, done: true });
  return exe;
}

module.exports = { ensureJava, javaComponentFor, javaBinary };
