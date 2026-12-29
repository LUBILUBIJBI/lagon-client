'use strict';

/**
 * Verwaltet Metadaten für installierte Mods/Resourcepacks/Shader (versions/<key>/lagon-meta.json):
 *  - welche Datei von wo (Modrinth/CurseForge) in welcher Version stammt
 *  - Update-Prüfung (neueste passende Version)
 *  - Versionswechsel (andere Version herunterladen, alte Datei ersetzen)
 */

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const modsLib = require('./mods');

function metaPath(gameDir, key) {
  return path.join(gameDir, 'versions', key, 'lagon-meta.json');
}

function readMeta(gameDir, key) {
  try {
    const j = JSON.parse(fs.readFileSync(metaPath(gameDir, key), 'utf8'));
    return Array.isArray(j.items) ? j.items : [];
  } catch {
    return [];
  }
}

async function writeMeta(gameDir, key, items) {
  const p = metaPath(gameDir, key);
  await fsp.mkdir(path.dirname(p), { recursive: true });
  await fsp.writeFile(p, JSON.stringify({ items }, null, 2), 'utf8');
}

function itemKey(dir, file) {
  return `${dir}/${file}`;
}

/** Fügt einen Eintrag hinzu oder ersetzt den Eintrag mit gleichem Projekt (auch bei neuem Dateinamen). */
async function upsertItem(gameDir, key, item) {
  const items = readMeta(gameDir, key);
  const entry = { ...item, key: itemKey(item.dir, item.file), updatedAt: new Date().toISOString() };
  const idx = items.findIndex((x) => (entry.projectId && x.source === entry.source && x.projectId === entry.projectId && x.projectType === entry.projectType)
    || x.key === entry.key);
  if (idx >= 0) items[idx] = { ...items[idx], ...entry };
  else items.push(entry);
  await writeMeta(gameDir, key, items);
  return entry;
}

/** Entfernt den Metadaten-Eintrag, wenn eine Datei gelöscht wurde. */
async function removeItemByFile(gameDir, key, dir, file) {
  const items = readMeta(gameDir, key);
  const base = String(file || '').replace(/\.disabled$/i, '');
  const next = items.filter((x) => !(x.dir === dir && (x.file === file || x.file === base)));
  if (next.length !== items.length) await writeMeta(gameDir, key, next);
}

function dirFor(gameDir, key, info, dir) {
  const instDir = path.join(gameDir, 'versions', key);
  if (dir === 'mods') return info && info.isolation ? path.join(instDir, 'game', 'mods') : path.join(instDir, 'mods');
  return path.join(instDir, 'game', dir);
}

function optionFromVersion(v) {
  return {
    id: v.id,
    label: v.versionNumber || v.name || v.id,
    name: v.name || '',
    versionType: v.versionType || 'release',
    date: v.datePublished || null
  };
}

/** Prüft für alle verwalteten Inhalte einer Instanz, ob es eine neuere passende Version gibt. */
async function checkUpdates({ gameDir, key, info }) {
  const items = readMeta(gameDir, key);
  const mc = info && info.mcVersion;
  const loader = (info && info.loader) || 'fabric';
  const out = [];
  for (const item of items) {
    const res = {
      ...item,
      installedVersionId: item.versionId || null,
      available: false,
      latest: null,
      options: [],
      error: null
    };
    try {
      if (item.source === 'curseforge') {
        const cf = await modsLib.getCurseForgeFiles(item.cfType || 'mc-mods', item.slug, mc, item.projectType || 'mod');
        const opts = cf.files.filter((f) => f.url).map((f) => ({
          id: 'cf:' + f.id,
          label: (f.version || f.name) + ' · ' + f.name,
          name: f.name,
          versionType: f.type || 'release',
          date: f.uploadedAt || null,
          cfFile: { id: f.id, name: f.name, url: f.url, version: f.version || '' }
        }));
        res.options = opts;
        res.latest = opts[0] || null;
        res.installedVersionId = item.versionId || (item.cfFile && item.cfFile.id ? 'cf:' + item.cfFile.id : null);
        res.available = !!(res.latest && res.latest.id !== res.installedVersionId);
      } else if (item.source === 'modrinth' && (item.projectId || item.slug)) {
        const list = await modsLib.getProjectVersions(item.projectId || item.slug, mc, loader, { projectType: item.projectType || 'mod' });
        const opts = list.slice(0, 30).map(optionFromVersion);
        res.options = opts;
        const latestVersion = list.find((v) => v.versionType === 'release') || list[0] || null;
        res.latest = latestVersion ? optionFromVersion(latestVersion) : null;
        res.available = !!(res.latest && res.latest.id !== res.installedVersionId);
      }
    } catch (err) {
      res.error = err && err.message ? err.message : String(err);
    }
    out.push(res);
  }
  return out;
}

/** Wechselt die Version eines verwalteten Inhalts: alte Datei löschen, neue laden, Metadaten aktualisieren. */
async function setVersion({ gameDir, key, info, itemKey: wantedKey, versionId }) {
  const items = readMeta(gameDir, key);
  const idx = items.findIndex((x) => x.key === wantedKey || itemKey(x.dir, x.file) === wantedKey);
  if (idx < 0) throw new Error('Eintrag nicht gefunden.');
  const item = items[idx];
  const dirAbs = dirFor(gameDir, key, info, item.dir);
  // Erst die neue Datei laden, alte Dateien erst nach Erfolg entfernen (kein Datenverlust bei Downloadfehler).
  let result;
  let newVersionId;
  let versionNumber;
  if (item.source === 'curseforge') {
    const fileId = String(versionId).replace(/^cf:/, '');
    result = await modsLib.installCurseForgeFile({
      destDir: dirAbs,
      projectType: item.projectType || 'mod',
      cfType: item.cfType,
      slug: item.slug,
      mcVersion: info.mcVersion,
      fileId
    });
    newVersionId = 'cf:' + result.version.cfFile.id;
    versionNumber = result.version.versionNumber || '';
  } else {
    result = await modsLib.installFromModrinth({
      gameDir,
      key,
      destDir: dirAbs,
      projectId: item.projectId || item.slug,
      versionId,
      mcVersion: info.mcVersion,
      loader: info.loader || 'fabric',
      projectType: item.projectType || 'mod'
    });
    newVersionId = result.version.id;
    versionNumber = result.version.versionNumber || result.version.name || '';
  }
  for (const oldName of [item.file, item.file + '.disabled']) {
    if (!oldName || oldName === result.file) continue;
    try { await fsp.rm(path.join(dirAbs, oldName), { force: true }); } catch { /* egal */ }
  }
  const updated = {
    ...item,
    file: result.file,
    key: itemKey(item.dir, result.file),
    versionId: newVersionId,
    versionNumber,
    updatedAt: new Date().toISOString()
  };
  items[idx] = updated;
  await writeMeta(gameDir, key, items);
  return { item: updated, file: result.file, bytes: result.bytes, versionNumber };
}

module.exports = { readMeta, writeMeta, upsertItem, removeItemByFile, itemKey, dirFor, checkUpdates, setVersion };
