'use strict';

/**
 * Modpacks: Modrinth-Modpacks (.mrpack) installieren als isolierte Lagon-Instanz.
 *
 * Ablauf:
 *   1. passende Modpack-Version für eine installierbare Minecraft-Version (+ Fabric) finden
 *   2. .mrpack laden, modrinth.index.json lesen
 *   3. Vanilla/Fabric-Basis in den Spielordner installieren (gemeinsame Bibliotheken/Assets)
 *   4. Instanz versions/<slug> anlegen (instance.json mit Modpack-Metadaten, Isolation)
 *   5. Dateien aus `files` (Mods, Overrides …) + `overrides` + `client-overrides` nach
 *      versions/<slug>/game kopieren
 */

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const AdmZip = require('adm-zip');
const mojang = require('./mojang');
const modsLib = require('./mods');
const { installInstance } = require('./installer');
const { fetchJson, fetchBuffer } = require('./util');

const MODRINTH_API = 'https://api.modrinth.com/v2';
const UA = 'LagonClient/0.2.0 (Electron launcher; modpacks)';

function headers(extra = {}) {
  return { 'User-Agent': UA, ...extra };
}

function slugify(name) {
  return String(name || 'modpack').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'modpack';
}

/** Sucht Modpacks (Modrinth-Projekttyp `modpack`). */
async function searchModrinth(query) {
  return modsLib.searchProjects('modpack', query, { limit: 20 });
}

async function getProject(projectIdOrSlug) {
  return fetchJson(`${MODRINTH_API}/project/${encodeURIComponent(projectIdOrSlug)}`, { headers: headers(), timeout: 20000 });
}

async function getVersions(projectIdOrSlug) {
  return fetchJson(`${MODRINTH_API}/project/${encodeURIComponent(projectIdOrSlug)}/version`, { headers: headers(), timeout: 20000 });
}

function versionFile(version) {
  const files = version.files || [];
  return files.find((f) => f.primary) || files.find((f) => /\.mrpack$/i.test(f.filename || '')) || files[0];
}

/**
 * Liefert die beste Modpack-Version für einen Spielordner:
 * - braucht eine der Modpack-Versionen, für die Vanilla + Fabric installierbar sind
 * - bevorzugt neueste stabile (release), dann beta, dann alpha
 * - nimmt die gleiche Version, wenn das Modpack schon installiert ist (Update-Pfad)
 */
async function pickVersion(projectIdOrSlug, gameDir, { preferredMc = null, onlyMc = null } = {}) {
  const [manifest, versions] = await Promise.all([mojang.getManifest(), getVersions(projectIdOrSlug)]);
  const manifestIds = new Set(manifest.versions.map((v) => v.id));
  const runtimeReady = (mcVersion) => {
    // Nur Spielversionen, f?r die bereits eine Java-Runtime im Spielordner liegt (schneller Start)
    if (/^1\.[78]\./.test(mcVersion)) return fs.existsSync(path.join(gameDir, 'runtime', 'jre-legacy', 'bin', 'javaw.exe'));
    if (mcVersion.startsWith('1.21.1')) return fs.existsSync(path.join(gameDir, 'runtime', 'java-runtime-delta', 'bin', 'javaw.exe'));
    if (mcVersion.startsWith('1.20.1')) return fs.existsSync(path.join(gameDir, 'runtime', 'java-runtime-gamma', 'bin', 'javaw.exe'));
    if (/^26\./.test(mcVersion)) return fs.existsSync(path.join(gameDir, 'runtime', 'java-runtime-epsilon', 'bin', 'javaw.exe'));
    return true;
  };
  const candidates = [];
  for (const v of versions) {
    if (!Array.isArray(v.files) || !v.files.length) continue;
    if (!/\.mrpack$/i.test(versionFile(v).filename || '')) continue;
    const loaders = (v.loaders || []).map((l) => String(l).toLowerCase());
    if (!loaders.includes('fabric')) continue;
    const mcs = (v.game_versions || []).filter((g) => manifestIds.has(g));
    if (!mcs.length) continue;
    for (const mc of mcs) candidates.push({ version: v, mcVersion: mc });
  }
  if (!candidates.length) throw new Error('Für dieses Modpack gibt es keine passende Fabric-Version.');
  const typeRank = { release: 0, beta: 1, alpha: 2 };
  const score = (c) => {
    const m = /^(\d+)\.(\d+)(?:\.(\d+))?/.exec(c.mcVersion);
    const mcNum = m ? Number(m[1]) * 1000000 + Number(m[2]) * 1000 + (m[3] ? Number(m[3]) : 0) : 0;
    const dt = Date.parse(c.version.date_published || 0) || 0;
    return {
      mcNum,
      type: typeRank[c.version.version_type] ?? 3,
      dt,
      is26: /^26\./.test(c.mcVersion) ? 1 : 0
    };
  };
  const filtered = onlyMc ? candidates.filter((c) => c.mcVersion === onlyMc) : candidates;
  if (!filtered.length) throw new Error('Für dieses Modpack gibt es keine passende Fabric-Version.');
  // Sortierung: stabiler Typ zuerst (release vor beta vor alpha), dann neueste MC-Version,
  // dann neuestes Datum. So landet man nicht auf einer Alpha, nur weil sie für 26.4.1 existiert.
  const byMcThenType = (a, b) => {
    const sa = score(a), sb = score(b);
    if (sa.mcNum !== sb.mcNum) return sb.mcNum - sa.mcNum;
    if (sa.type !== sb.type) return sa.type - sb.type;
    if (sa.is26 !== sb.is26) return sb.is26 - sa.is26;
    return sb.dt - sa.dt;
  };
  filtered.sort((a, b) => {
    const sa = score(a), sb = score(b);
    if (sa.type !== sb.type) return sa.type - sb.type;
    return byMcThenType(a, b);
  });
  // Wenn eine Version bereits im Spielordner installiert werden kann (Runtime schon da), bevorzuge die mit vorhandenen Runtimes
  const ready = filtered.filter((c) => runtimeReady(c.mcVersion));
  let pick = null;
  if (preferredMc) pick = filtered.find((c) => c.mcVersion === preferredMc) || null;
  if (!pick && ready.length) {
    // unter den startbereiten die beste nach Typ/Version wählen
    const sortedReady = [...ready].sort((a, b) => {
      const sa = score(a), sb = score(b);
      if (sa.type !== sb.type) return sa.type - sb.type;
      return byMcThenType(a, b);
    });
    pick = sortedReady[0];
  }
  if (!pick) pick = filtered[0];
  return { entry: pick, candidates: filtered };
}

function safeRel(relPath) {
  const clean = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!clean || clean.split('/').some((seg) => seg === '..' || seg === '')) return null;
  return clean;
}

function inside(root, relPath) {
  const dest = path.resolve(root, relPath);
  return dest.startsWith(path.resolve(root) + path.sep) ? dest : null;
}

async function extractOverrides(zip, prefix, destRoot, written = null) {
  const start = prefix.replace(/\/+$/, '') + '/';
  let count = 0;
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue;
    const name = entry.entryName.replace(/\\/g, '/');
    if (!name.startsWith(start)) continue;
    const rel = safeRel(name.slice(start.length));
    if (!rel) continue;
    const dest = inside(destRoot, rel);
    if (!dest) continue;
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.writeFile(dest, entry.getData());
    if (written) written.push(rel);
    count += 1;
  }
  return count;
}

async function downloadBuffer(url, attempts = 4) {
  let lastError;
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(url, { headers: headers(), signal: AbortSignal.timeout(180000), redirect: 'follow' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      lastError = err;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, 700 * (i + 1)));
    }
  }
  throw lastError;
}

/**
 * Installiert ein Modrinth-Modpack als neue Instanz `versions/<slug>`.
 * – Basis: installInstance(vanilla + fabric) in den gemeinsamen gameDir (gleicher Cache wie normale Versionen)
 * – Instanzdateien: versions/<slug>/game (Isolation), versions/<slug>/mods (gleiche Ablage wie Mods-Seite)
 */
async function installModpack({ gameDir, project, emit = () => {}, progress = () => {} }) {
  const startedAt = Date.now();
  const projectId = project.projectId || project.slug;
  if (!projectId) throw new Error('Kein Modpack angegeben.');
  emit({ phase: 'prepare', label: 'Modpack', detail: 'Projekt wird geladen…', current: 0, total: 1 });
  let proj;
  try {
    proj = await getProject(projectId);
  } catch (err) {
    throw new Error('Modpack konnte nicht geladen werden: ' + (err && err.message ? err.message : err));
  }
  if (!proj || proj.project_type !== 'modpack') throw new Error('Dieses Projekt ist kein Modpack.');
  const name = proj.title || proj.slug || project.slug || projectId;
  const slug = slugify(proj.slug || project.slug || name);
  emit({ phase: 'search', label: 'Modpack', detail: 'Passende Version wird gesucht…', current: 0, total: 1 });
  const { entry } = await pickVersion(proj.id, gameDir, { preferredMc: project.pickMc || null });
  let mcVersion = entry.mcVersion;
  const ver = entry.version;
  const file = versionFile(ver);
  if (!file || !file.url) throw new Error('Modpack-Version hat keine Datei.');

  // 1) .mrpack laden + Index lesen
  emit({ phase: 'pack', label: 'Modpack', detail: `${name} ${ver.version_number || ''}`.trim(), current: 0, total: 1 });
  const packBuf = await downloadBuffer(file.url);
  let zip;
  try { zip = new AdmZip(packBuf); } catch { throw new Error('Das Modpack-Archiv ist beschädigt.'); }
  const indexEntry = zip.getEntry('modrinth.index.json');
  if (!indexEntry) throw new Error('modrinth.index.json fehlt im Modpack.');
  let index;
  try { index = JSON.parse(indexEntry.getData().toString('utf8')); } catch { throw new Error('modrinth.index.json ist ungültig.'); }
  const deps = index.dependencies || {};
  const indexMc = typeof deps.minecraft === 'string' ? deps.minecraft.trim() : '';
  if (indexMc && indexMc !== mcVersion && mojang.supportsFabric(indexMc)) {
    // modrinth.index.json ist massgeblich fuer die tatsaechliche Spielversion
    mcVersion = indexMc;
  }
  const loaderVersion = deps['fabric-loader'] || null;

  // 2) Basis: Vanilla + Fabric in den gemeinsamen Cache (Installation ist idempotent)
  const baseKey = `${mcVersion}`;
  const baseInstalled = fs.existsSync(path.join(gameDir, 'versions', baseKey, 'instance.json'));
  if (!baseInstalled) {
    await installInstance({ gameDir, mcVersion, fabric: false, emit: (p) => emit({ ...p, label: p.label || 'Basis' }) });
  }
  const fabricInstalled = fs.existsSync(path.join(gameDir, 'versions', `${mcVersion}-fabric`, 'instance.json'));
  if (!fabricInstalled) {
    await installInstance({ gameDir, mcVersion, fabric: true, emit: (p) => emit({ ...p, label: p.label || 'Fabric' }) });
  }
  const baseInstance = JSON.parse(fs.readFileSync(path.join(gameDir, 'versions', `${mcVersion}-fabric`, 'instance.json'), 'utf8'));
  let loaderVersionFinal = baseInstance.loaderVersion || null;
  let fabricLibraries = baseInstance.fabricLibraries || [];
  if (loaderVersion && String(loaderVersion) !== String(loaderVersionFinal)) {
    const profile = await mojang.getFabricProfile(mcVersion, loaderVersion);
    loaderVersionFinal = profile.loaderVersion;
    fabricLibraries = profile.libraries.map((lib) => lib.path);
    for (const lib of profile.libraries) {
      const dest = path.join(gameDir, 'libraries', lib.path);
      if (fs.existsSync(dest)) continue;
      const buf = await downloadBuffer(lib.url);
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      await fsp.writeFile(dest, buf);
    }
  }
  const vanillaJson = await mojang.getVersionJson(mcVersion);
  const javaComponent = (vanillaJson.javaVersion && vanillaJson.javaVersion.component) || baseInstance.javaComponent || null;

  // 3) Dateien aus dem Index (Mods etc.) nach versions/<slug>/game
  const key = slug;
  const instanceDir = path.join(gameDir, 'versions', key);
  const gameFilesDir = path.join(instanceDir, 'game');
  const modsDir = path.join(instanceDir, 'mods');
  await fsp.mkdir(gameFilesDir, { recursive: true });
  await fsp.mkdir(modsDir, { recursive: true });
  await fsp.mkdir(path.join(instanceDir, 'natives'), { recursive: true });

  const files = Array.isArray(index.files) ? index.files : [];
  const clientFiles = files.filter((f) => Array.isArray(f.env) ? false : true)
    .filter((f) => !(f.env && f.env.client === 'unsupported'))
    .map((f) => ({ ...f, rel: safeRel(f.path) }))
    .filter((f) => f.rel && Array.isArray(f.downloads) && f.downloads.length);
  const downloadList = clientFiles;
  const total = downloadList.length;
  let done = 0;
  emit({ phase: 'mods', label: 'Mods', detail: `${total} Dateien`, current: 0, total });
  const pool = 6;
  let next = 0;
  let failed = null;
  const worker = async () => {
    while (!failed) {
      const i = next; next += 1;
      if (i >= total) return;
      const f = downloadList[i];
      try {
        const dest = inside(gameFilesDir, f.rel);
        if (!dest) throw new Error('Ungültiger Pfad im Modpack: ' + f.path);
        let ok = false;
        if (fs.existsSync(dest)) {
          if (f.hashes && f.hashes.sha1) {
            let sha1 = '';
            try { sha1 = await sha1File(dest); ok = sha1 === f.hashes.sha1; } catch { ok = false; }
          } else if (f.fileSize) {
            ok = fs.statSync(dest).size === f.fileSize;
          }
        }
        if (!ok) {
          const buf = await downloadBuffer(f.downloads[0]);
          if (f.hashes && f.hashes.sha1) {
            const crypto = require('crypto');
            const actual = crypto.createHash('sha1').update(buf).digest('hex');
            if (actual !== f.hashes.sha1) throw new Error(`SHA1 stimmt nicht für ${f.path}`);
          }
          await fsp.mkdir(path.dirname(dest), { recursive: true });
          await fsp.writeFile(dest, buf);
        }
        done += 1;
        emit({ phase: 'mods', label: 'Mods', detail: `${done} / ${total} Dateien`, current: done, total });
      } catch (err) {
        failed = failed || err;
        return;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(pool, Math.max(1, total)) }, () => worker()));
  if (failed) throw new Error('Mod-Download fehlgeschlagen: ' + (failed && failed.message ? failed.message : failed));

  // 4) Overrides: erst server-overrides (falls vorhanden), dann overrides, dann client-overrides
  emit({ phase: 'prepare', label: 'Modpack', detail: 'Overrides werden entpackt…', current: 0, total: 1 });
  const overrideFiles = [];
  await extractOverrides(zip, 'overrides', gameFilesDir, overrideFiles);
  await extractOverrides(zip, 'client-overrides', gameFilesDir, overrideFiles);

  // Update-Pfad: erst NACH erfolgreichem Download/Entpacken alte, nicht mehr enthaltene Dateien entfernen.
  // So bleibt die alte Modpack-Version bei einem fehlgeschlagenen Download intakt.
  try {
    const newPaths = new Set([...downloadList.map((f) => f.rel), ...overrideFiles]);
    const prevInstance = path.join(instanceDir, 'instance.json');
    let prevPack = null;
    try { prevPack = JSON.parse(fs.readFileSync(prevInstance, 'utf8')).modpack || null; } catch { prevPack = null; }
    if (prevPack) {
      if (Array.isArray(prevPack.mods)) {
        for (const m of prevPack.mods) {
          const rel = safeRel(m && m.file);
          if (!rel || newPaths.has(rel)) continue;
          const dest = inside(gameFilesDir, rel);
          if (dest) { try { await fsp.rm(dest, { force: true }); } catch { /* ignore */ } }
        }
      }
      if (Array.isArray(prevPack.overrideFiles)) {
        for (const f of prevPack.overrideFiles) {
          const rel = safeRel(f);
          if (!rel || newPaths.has(rel)) continue;
          const dest = inside(gameFilesDir, rel);
          if (dest) { try { await fsp.rm(dest, { force: true }); } catch { /* ignore */ } }
        }
      }
    }
    const prevModsDir = path.join(gameFilesDir, 'mods');
    if (fs.existsSync(prevModsDir)) {
      for (const name of await fsp.readdir(prevModsDir)) {
        if (/\.jar(\.disabled)?$/i.test(name) && !newPaths.has('mods/' + name)) {
          try { await fsp.rm(path.join(prevModsDir, name), { force: true }); } catch { /* ignore */ }
        }
      }
    }
  } catch { /* Aufraeumen ist best effort */ }

  // Mods aus dem Pack zusätzlich in den Mods-Ordner der Instanz verlinken/kopieren (gleiche Ablage wie Mods-Seite)
  // -> die Mods liegen schon unter game/mods; der Launcher nimmt für Modpacks game/mods als Mod-Ordner.
  // 5) Instanz-Metadaten
  const mods = downloadList.filter((f) => /\.jar$/i.test(f.rel)).map((f) => ({ file: f.rel, projectId: f.projectId || null, versionId: f.versionId || null }));
  const instanceInfo = {
    id: key,
    mcVersion,
    fabric: true,
    loaderVersion: loaderVersionFinal,
    fabricLibraries: fabricLibraries,
    mainClass: baseInstance.mainClass || null,
    intermediaryVersion: baseInstance.intermediaryVersion || null,
    javaComponent: baseInstance.javaComponent || javaComponent,
    installedAt: new Date().toISOString(),
    isolation: true,
    lagonMods: true,
    modpack: {
      projectId: proj.id || projectId,
      versionId: ver.id || null,
      name,
      slug,
      title: proj.title || name,
      iconUrl: null,
      versionNumber: ver.version_number || null,
      mods,
      overrideFiles,
      files: total,
      installedAt: new Date().toISOString()
    }
  };
  await fsp.writeFile(path.join(instanceDir, 'instance.json'), JSON.stringify(instanceInfo, null, 2), 'utf8');
  emit({ phase: 'done', label: 'Fertig', detail: `${name} ist installiert`, current: 1, total: 1, done: true });
  return { key, mcVersion, loaderVersion: instanceInfo.loaderVersion, isolation: true, lagonMods: true, mods, modpack: instanceInfo.modpack, seconds: Math.round((Date.now() - startedAt) / 1000) };
}

async function sha1File(file) {
  const crypto = require('crypto');
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha1');
    const s = fs.createReadStream(file);
    s.on('error', reject);
    s.on('data', (c) => h.update(c));
    s.on('end', () => resolve(h.digest('hex')));
  });
}

/** Durchsucht Modrinth-Inhalte für den eigenen Modpack-Baukasten (Mods, Resourcepacks, Shader). */
async function searchContent(projectType, query, mcVersion, opts = {}) {
  const type = ['mod', 'resourcepack', 'shader'].includes(projectType) ? projectType : 'mod';
  const limit = Math.max(1, Math.min(50, Number(opts.limit) || 24));
  const offset = Math.max(0, Number(opts.offset) || 0);
  return modsLib.searchModrinth(String(query || ''), mcVersion || null, { projectType: type, limit, offset });
}

function safeName(name) {
  return String(name || 'file').replace(/[\\/:*?"<>|]/g, '_').replace(/^\.+/, '').slice(0, 180) || 'file';
}

/**
 * Erstellt ein eigenes Modpack: Name + Minecraft-Version (Fabric) + ausgewählte Inhalte
 * (Mods, Resourcepacks, Shader von Modrinth oder CurseForge) → isolierte Instanz versions/<slug>.
 */
async function createCustomModpack({ gameDir, name, mcVersion, items = [], includeFabricApi = true, includeLagonMods = true, gift = null, emit = () => {} }) {
  const startedAt = Date.now();
  const title = String(name || '').trim();
  const mc = String(mcVersion || '').trim();
  if (!title) throw new Error('Bitte gib einen Namen für das Modpack ein.');
  if (!mc) throw new Error('Bitte wähle eine Minecraft-Version.');
  if (!mojang.supportsFabric(mc)) throw new Error(`Fabric ist für ${mc} nicht verfügbar.`);
  const base = slugify(title);
  let slug = base;
  let n = 2;
  while (fs.existsSync(path.join(gameDir, 'versions', slug))) { slug = `${base}-${n}`; n += 1; }

  emit({ phase: 'search', label: 'Modpack', detail: `Basis ${mc} + Fabric wird vorbereitet…`, current: 0, total: 1 });
  if (!fs.existsSync(path.join(gameDir, 'versions', mc, 'instance.json'))) {
    await installInstance({ gameDir, mcVersion: mc, fabric: false, emit: (p) => emit({ ...p, label: p.label || 'Basis' }) });
  }
  const fabricKey = `${mc}-fabric`;
  if (!fs.existsSync(path.join(gameDir, 'versions', fabricKey, 'instance.json'))) {
    await installInstance({ gameDir, mcVersion: mc, fabric: true, emit: (p) => emit({ ...p, label: p.label || 'Fabric' }) });
  }
  const baseInstance = JSON.parse(fs.readFileSync(path.join(gameDir, 'versions', fabricKey, 'instance.json'), 'utf8'));

  const instanceDir = path.join(gameDir, 'versions', slug);
  try {
  const gameFilesDir = path.join(instanceDir, 'game');
  const dirs = {
    mod: path.join(gameFilesDir, 'mods'),
    resourcepack: path.join(gameFilesDir, 'resourcepacks'),
    shader: path.join(gameFilesDir, 'shaderpacks')
  };
  await fsp.mkdir(dirs.mod, { recursive: true });
  await fsp.mkdir(dirs.resourcepack, { recursive: true });
  await fsp.mkdir(dirs.shader, { recursive: true });
  await fsp.mkdir(path.join(instanceDir, 'mods'), { recursive: true });
  await fsp.mkdir(path.join(instanceDir, 'natives'), { recursive: true });

  const work = (Array.isArray(items) ? items : [])
    .filter((it) => it && (it.projectId || it.slug))
    .map((it) => ({
      source: it.source === 'curseforge' ? 'curseforge' : 'modrinth',
      projectId: it.projectId || null,
      slug: it.slug || null,
      title: it.title || it.slug || it.projectId,
      projectType: ['mod', 'resourcepack', 'shader'].includes(it.projectType) ? it.projectType : 'mod',
      cfType: it.cfType || null,
      cfFile: it.cfFile || null,
      cfUrl: it.cfUrl || null
    }));
  const hasMods = work.some((w) => w.projectType === 'mod');
  if (includeFabricApi && hasMods && !work.some((w) => w.projectId === 'P7dR8mSH' || w.slug === 'fabric-api')) {
    work.unshift({ source: 'modrinth', projectId: 'P7dR8mSH', slug: 'fabric-api', title: 'Fabric API', projectType: 'mod', cfType: null, cfFile: null, cfUrl: null });
  }
  const total = work.length;
  const installedList = [];
  const metaItems = [];
  let done = 0;
  emit({ phase: 'mods', label: 'Inhalte', detail: `${total} Dateien`, current: 0, total });
  for (const item of work) {
    try {
      const dirName = item.projectType === 'resourcepack' ? 'resourcepacks' : item.projectType === 'shader' ? 'shaderpacks' : 'mods';
      let file = null;
      let versionLabel = '';
      let versionId = null;
      let cfFile = null;
      if (item.source === 'curseforge') {
        let cf = item.cfFile;
        if (!cf || !cf.url) {
          const resolved = await modsLib.resolveCurseForge(item.cfUrl || `${item.cfType || 'mc-mods'}/${item.slug}`, mc, item.projectType);
          cf = resolved.cfFile;
          if (!item.title || item.title === item.slug) item.title = resolved.title;
        }
        if (!cf || !cf.url) throw new Error('CurseForge-Datei nicht gefunden.');
        const buf = await downloadBuffer(cf.url);
        const ext = item.projectType === 'mod' ? '.jar' : '.zip';
        const fname = new RegExp(`\\${ext}$`, 'i').test(cf.name || '') ? cf.name : `${cf.name || cf.id}${ext}`;
        const dir = dirs[item.projectType] || dirs.mod;
        await fsp.mkdir(dir, { recursive: true });
        await fsp.writeFile(path.join(dir, safeName(fname)), buf);
        file = safeName(fname);
        versionLabel = cf.version || '';
        versionId = 'cf:' + cf.id;
        cfFile = cf;
      } else {
        const res = await modsLib.installFromModrinth({
          gameDir, key: slug, destDir: dirs[item.projectType] || dirs.mod,
          projectId: item.projectId || item.slug, mcVersion: mc, projectType: item.projectType
        });
        file = res.file;
        versionLabel = (res.version && (res.version.versionNumber || res.version.name)) || '';
        versionId = res.version && res.version.id ? res.version.id : null;
      }
      installedList.push({ file, projectId: item.projectId, title: item.title, projectType: item.projectType, source: item.source, version: versionLabel });
      metaItems.push({
        key: `${dirName}/${file}`, dir: dirName, file,
        source: item.source, projectId: item.projectId || null, slug: item.slug || null,
        title: item.title, projectType: item.projectType,
        versionId, versionNumber: versionLabel,
        cfType: item.cfType || null, cfFile,
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      throw new Error(`„${item.title}“: ${err && err.message ? err.message : err}`);
    }
    done += 1;
    emit({ phase: 'mods', label: 'Inhalte', detail: `${done} / ${total} Dateien`, current: done, total });
  }
  await fsp.writeFile(path.join(instanceDir, 'lagon-meta.json'), JSON.stringify({ items: metaItems }, null, 2), 'utf8');

  const instanceInfo = {
    id: slug,
    mcVersion: mc,
    fabric: true,
    loaderVersion: baseInstance.loaderVersion || null,
    fabricLibraries: baseInstance.fabricLibraries || [],
    mainClass: baseInstance.mainClass || null,
    intermediaryVersion: baseInstance.intermediaryVersion || null,
    javaComponent: baseInstance.javaComponent || null,
    installedAt: new Date().toISOString(),
    isolation: true,
    lagonMods: !!includeLagonMods,
    modpack: {
      projectId: null,
      custom: true,
      name: title,
      slug,
      title,
      iconUrl: null,
      versionNumber: '1.0.0',
      mods: installedList,
      files: installedList.length,
      gift: gift || null,
      installedAt: new Date().toISOString()
    }
  };
  await fsp.writeFile(path.join(instanceDir, 'instance.json'), JSON.stringify(instanceInfo, null, 2), 'utf8');
  emit({ phase: 'done', label: 'Fertig', detail: `${title} ist fertig`, current: 1, total: 1, done: true });
  return {
    key: slug,
    name: title,
    mcVersion: mc,
    loaderVersion: instanceInfo.loaderVersion,
    isolation: true,
    lagonMods: !!includeLagonMods,
    mods: installedList,
    modpack: instanceInfo.modpack,
    seconds: Math.round((Date.now() - startedAt) / 1000)
  };
  } catch (err) {
    try { await fsp.rm(instanceDir, { recursive: true, force: true }); } catch { /* ignore */ }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Geschenk-Modpacks fuer Create-Spieler (Minecraft 1.20.1, Fabric)
// ---------------------------------------------------------------------------
function giftMod(projectId, slug, title) {
  return { source: 'modrinth', projectId, slug, title, projectType: 'mod' };
}

const GIFT_PACKS = [
  {
    id: 'create-complete',
    name: 'Create Complete',
    mcVersion: '1.20.1',
    items: [
      giftMod('Xbc0uyRg', 'create-fabric', 'Create Fabric'),
      giftMod('kU1G12Nn', 'createaddition', 'Create Crafts & Additions'),
      giftMod('ZzjhlDgM', 'create-steam-n-rails', "Create: Steam 'n' Rails"),
      giftMod('UT2M39wf', 'copycats', 'Create: Copycats+'),
      giftMod('GWp4jCJj', 'create-big-cannons', 'Create Big Cannons'),
      giftMod('sMvUb4Rb', 'create-deco', 'Create Deco'),
      giftMod('GmjmRQ0A', 'slice-and-dice', 'Create Slice & Dice'),
      giftMod('JWGBpFUP', 'create-enchantment-industry', 'Create: Enchantment Industry'),
      giftMod('dzb1a5WV', 'create-dragons-plus', 'Create: Dragons Plus'),
      giftMod('FTeXqI9v', 'create-new-age', 'Create: New Age'),
      giftMod('r4Knci2k', 'interiors', 'Create: Interiors'),
      giftMod('UbFnAd4l', 'create-jetpack', 'Create Jetpack'),
      giftMod('ResbpANg', 'create-ore-excavation', 'Create Ore Excavation'),
      giftMod('L1RT5SJc', 'create-goggles', 'Create Goggles'),
      giftMod('15fFZ3f4', 'create-framed', 'Create: Framed'),
      giftMod('aq9qUUQG', 'create-stuff-additions', "Create Stuff 'N Additions"),
      giftMod('z611fdf7', 'createnuclear', 'Create Nuclear'),
      giftMod('E9MuZ1zB', 'create-power-loader-fabric', 'Create: Power Loader (Fabric)'),
      giftMod('6e2SlzR4', 'create-garnished', 'Create: Garnished'),
      giftMod('WPE5gRs9', 'create-confectionery', 'Create Confectionery'),
      giftMod('RYJzdkDr', 'create-threaded-trains', 'Create: Threaded Trains'),
      giftMod('Jdbbtt0i', 'numismatics', 'Create: Numismatics'),
      giftMod('KUInlTFo', 'create-alloyed', 'Alloyed'),
      giftMod('TlQAWQCY', 'create-cyber-goggles', 'Create: Cyber Goggles'),
      giftMod('43gwKokf', 'create-entity-control', 'Create: EntityControl'),
      giftMod('gOPAFzp0', 'create-contraption-terminals', 'Create Contraption Terminals'),
      giftMod('Dq3STxps', 'create-railways-navigator', 'Create Railways Navigator'),
      giftMod('WROfLLvn', 'create-trading-floor', 'Create: Trading floor'),
      giftMod('E6867niZ', 'rechiseled-create', 'Rechiseled: Create'),
      // Bibliotheken / Abhaengigkeiten
      giftMod('P7dR8mSH', 'fabric-api', 'Fabric API'),
      giftMod('Ha28R6CL', 'fabric-language-kotlin', 'Fabric Language Kotlin'),
      giftMod('lhGA9TYQ', 'architectury-api', 'Architectury API'),
      giftMod('sbIsGaOV', 'dragonlib', 'DragonLib'),
      giftMod('XZNI4Cpy', 'toms-storage', "Tom's Simple Storage Mod"),
      giftMod('B0g2vT6l', 'rechiseled', 'Rechiseled'),
      giftMod('p19vrgc2', 'fusion-connected-textures', 'Fusion (Connected Textures)'),
      giftMod('LN9BxssP', 'supermartijn642s-config-lib', "SuperMartijn642's Config Lib"),
      giftMod('rOUBggPv', 'supermartijn642s-core-lib', "SuperMartijn642's Core Lib")
    ]
  },
  {
    id: 'create-pure',
    name: 'Create Pure',
    mcVersion: '1.20.1',
    items: [
      giftMod('Xbc0uyRg', 'create-fabric', 'Create Fabric'),
      giftMod('P7dR8mSH', 'fabric-api', 'Fabric API')
    ]
  }
];

function getGiftPack(id) {
  return GIFT_PACKS.find((g) => g.id === id) || null;
}

module.exports = { searchModrinth, searchContent, pickVersion, installModpack, createCustomModpack, slugify, GIFT_PACKS, getGiftPack };
