'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const AdmZip = require('adm-zip');
const { downloadFile, runPool, throttle } = require('./util');
const mojang = require('./mojang');
const { ensureJava, javaComponentFor } = require('./java');
const { instanceKey } = require('./paths');

function emitPhase(emit, phase, label, detail, extra = {}) {
  emit({ phase, label, detail, current: 0, total: 1, ...extra });
}

async function downloadList(items, { concurrency = 12, phase, label, detail, emit, existing = 'auto' }) {
  const total = items.length;
  const bytesTotal = items.reduce((sum, item) => sum + (item.size || 0), 0);
  let done = 0;
  let bytes = 0;
  const report = throttle(() => {
    emit({
      phase,
      label,
      detail: `${detail} – ${done} / ${total}${bytesTotal ? ` (${Math.round(bytes / 1048576)} / ${Math.round(bytesTotal / 1048576)} MB)` : ''}`,
      current: done,
      total,
      bytes,
      bytesTotal
    });
  }, 120);
  report();
  await runPool(items, concurrency, async (item) => {
    await downloadFile(item.url, item.dest, {
      sha1: item.sha1 || null,
      size: item.size != null ? item.size : null,
      existing: item.existing || existing,
      onBytes: (n) => { bytes += n; report(); }
    });
    done += 1;
    report();
  });
  emit({ phase, label, detail: `${detail} – fertig`, current: total, total, bytes, bytesTotal, done: true });
}

function extractNatives(jarPath, targetDir, excludes = []) {
  const zip = new AdmZip(jarPath);
  const root = path.resolve(targetDir);
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue;
    const name = entry.entryName.replace(/\\/g, '/');
    if (excludes.some((prefix) => name.startsWith(prefix))) continue;
    const dest = path.resolve(root, name);
    if (!dest.startsWith(root + path.sep)) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, entry.getData());
  }
}

/**
 * Install a Minecraft version (vanilla or Fabric) into the chosen game directory.
 * Shared libraries/assets/runtimes are reused between instances.
 */
async function installInstance({ gameDir, mcVersion, fabric, emit = () => {} }) {
  const key = instanceKey(mcVersion, fabric);
  const startedAt = Date.now();

  emitPhase(emit, 'prepare', 'Version wird vorbereitet…', mcVersion);

  const versionJson = await mojang.getVersionJson(mcVersion);
  const versionDir = path.join(gameDir, 'versions', mcVersion);
  await fsp.mkdir(versionDir, { recursive: true });
  await fsp.writeFile(path.join(versionDir, `${mcVersion}.json`), JSON.stringify(versionJson, null, 2), 'utf8');

  // 1) Java runtime -----------------------------------------------------------
  const javaComponent = javaComponentFor(versionJson);
  await ensureJava(javaComponent, gameDir, emit);

  // 2) Client jar -------------------------------------------------------------
  const client = versionJson.downloads && versionJson.downloads.client;
  if (!client || !client.url) throw new Error(`Kein Client-Download für ${mcVersion} gefunden.`);
  await downloadList([{
    url: client.url,
    dest: path.join(versionDir, `${mcVersion}.jar`),
    sha1: client.sha1,
    size: client.size
  }], { phase: 'client', label: 'Client', detail: `${mcVersion}.jar`, emit });

  // 3) Collect & download libraries ------------------------------------------
  const ctx = mojang.osContext();
  const libsDir = path.join(gameDir, 'libraries');
  const nativesDir = path.join(gameDir, 'versions', key, 'natives');
  await fsp.mkdir(nativesDir, { recursive: true });

  const files = new Map();
  const nativeJars = [];
  for (const lib of versionJson.libraries || []) {
    if (!mojang.rulesAllow(lib.rules, ctx)) continue;
    const dl = lib.downloads || {};
    if (lib.natives) {
      const rawKey = lib.natives[ctx.osName];
      if (rawKey) {
        const classifier = rawKey.replace('${arch}', process.arch === 'ia32' ? '32' : '64');
        const info = (dl.classifiers || {})[classifier];
        if (info && info.url) {
          const rel = info.path || `${lib.name.replace(/[:.]/g, '/')}/${classifier}.jar`;
          const dest = path.join(libsDir, rel);
          files.set(dest, { url: info.url, sha1: info.sha1 || null, size: info.size != null ? info.size : null });
          nativeJars.push({ dest, excludes: (lib.extract && lib.extract.exclude) || [] });
        }
      }
    }
    const art = dl.artifact;
    if (art && art.url) {
      const dest = path.join(libsDir, art.path);
      files.set(dest, { url: art.url, sha1: art.sha1 || null, size: art.size != null ? art.size : null });
    }
  }
  const libItems = [...files.entries()].map(([dest, info]) => ({ dest, ...info }));
  await downloadList(libItems, { concurrency: 12, phase: 'libraries', label: 'Bibliotheken', detail: `${libItems.length} Dateien`, emit });

  emitPhase(emit, 'natives', 'Natives werden entpackt…', key);
  for (const native of nativeJars) extractNatives(native.dest, nativesDir, native.excludes);
  for (const sub of ['java', 'jna', 'lwjgl', 'netty']) {
    await fsp.mkdir(path.join(nativesDir, sub), { recursive: true });
  }

  // 4) Log config -------------------------------------------------------------
  const logFile = versionJson.logging && versionJson.logging.client && versionJson.logging.client.file;
  if (logFile && logFile.url) {
    await downloadFile(logFile.url, path.join(gameDir, 'assets', 'log_configs', logFile.id), {
      sha1: logFile.sha1 || null,
      size: logFile.size != null ? logFile.size : null
    });
  }

  // 5) Asset index + objects --------------------------------------------------
  const ai = versionJson.assetIndex;
  if (!ai || !ai.url) throw new Error(`Kein Asset-Index für ${mcVersion} gefunden.`);
  const indexDest = path.join(gameDir, 'assets', 'indexes', `${ai.id}.json`);
  await downloadList([{ url: ai.url, dest: indexDest, sha1: ai.sha1, size: ai.size }], {
    phase: 'assets', label: 'Assets', detail: `Index ${ai.id}`, emit
  });
  const index = JSON.parse(await fsp.readFile(indexDest, 'utf8'));
  const assetsRoot = path.join(gameDir, 'assets', 'objects');
  const assetMap = new Map();
  const virtualEntries = [];
  for (const [name, obj] of Object.entries(index.objects || {})) {
    if (!obj || !obj.hash) continue;
    const hash = obj.hash;
    const rel = `${hash.slice(0, 2)}/${hash}`;
    const dest = path.join(assetsRoot, hash.slice(0, 2), hash);
    if (!assetMap.has(dest)) {
      assetMap.set(dest, {
        hash,
        size: obj.size != null ? obj.size : null,
        dest,
        url: `${mojang.ASSET_BASE}/${rel}`
      });
    }
    virtualEntries.push({ name, dest, size: obj.size != null ? obj.size : null });
  }
  const assetItems = [...assetMap.values()];
  await downloadList(assetItems.map((item) => ({ ...item, existing: 'size-only' })), {
    concurrency: 12, phase: 'assets', label: 'Assets', detail: `${assetItems.length} Dateien`, emit
  });

  if (index.virtual) {
    emitPhase(emit, 'virtual', 'Alte Assets werden vorbereitet…', ai.id);
    const virtRoot = path.join(gameDir, 'assets', 'virtual', ai.id);
    for (const item of virtualEntries) {
      const dest = path.resolve(virtRoot, item.name);
      if (!dest.startsWith(path.resolve(virtRoot) + path.sep)) continue;
      let ok = false;
      try {
        const st = fs.statSync(dest);
        ok = item.size == null || st.size === item.size;
      } catch { ok = false; }
      if (ok) continue;
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      await fsp.copyFile(item.dest, dest);
    }
  }

  // 6) Fabric -----------------------------------------------------------------
  const instanceInfo = {
    id: key,
    mcVersion,
    fabric: !!fabric,
    javaComponent,
    installedAt: new Date().toISOString()
  };

  if (fabric) {
    emitPhase(emit, 'fabric', 'Fabric wird eingerichtet…', mcVersion);
    const profile = await mojang.getFabricProfile(mcVersion);
    const fabricItems = profile.libraries.map((lib) => ({
      url: lib.url,
      dest: path.join(libsDir, lib.path),
      sha1: lib.sha1,
      size: lib.size
    }));
    await downloadList(fabricItems, {
      concurrency: 8, phase: 'fabric', label: 'Fabric', detail: `Loader ${profile.loaderVersion}`, emit
    });
    instanceInfo.loaderVersion = profile.loaderVersion;
    instanceInfo.intermediaryVersion = profile.intermediaryVersion;
    instanceInfo.mainClass = profile.mainClass;
    instanceInfo.fabricLibraries = profile.libraries.map((lib) => lib.path);
  }

  const instanceDir = path.join(gameDir, 'versions', key);
  await fsp.mkdir(instanceDir, { recursive: true });
  instanceInfo.installSeconds = Math.round((Date.now() - startedAt) / 1000);
  await fsp.writeFile(path.join(instanceDir, 'instance.json'), JSON.stringify(instanceInfo, null, 2), 'utf8');

  emit({
    phase: 'done',
    label: 'Fertig',
    detail: `${key} ist installiert`,
    current: 1,
    total: 1,
    done: true,
    instance: instanceInfo
  });
  return instanceInfo;
}

module.exports = { installInstance, extractNatives };
