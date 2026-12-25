'use strict';

/**
 * Mod-Verwaltung: Modrinth-Suche, Installation, Entfernen und Auflisten von Mods
 * pro Instance (versions/<key>/mods). Unterstützt Fabric-Mods (.jar, Rezeptor auch
 * Quilt) und Shader-/Ressourcenpakete bleiben außen vor.
 */

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const AdmZip = require('adm-zip');
const { fetchJson, fileExists } = require('./util');

const MODRINTH_API = 'https://api.modrinth.com/v2';
const UA = 'LagonClient/0.1.0 (Electron launcher; mod manager)';

function modrinthHeaders(extra = {}) {
  return { 'User-Agent': UA, ...extra };
}

// ---------------------------------------------------------------------------
// JAR-Metadaten (fabric.mod.json)
// ---------------------------------------------------------------------------
function readJarInfo(file) {
  const info = { id: null, name: null, version: null, description: null, environment: null, loader: 'fabric', hasModJson: false };
  try {
    const zip = new AdmZip(file);
    const entry = zip.getEntry('fabric.mod.json');
    if (entry) {
      let raw = entry.getData().toString('utf8');
      // fabric.mod.json toleriert Kommentare/Steuerzeichen – grob bereinigen
      raw = raw.replace(/^\uFEFF/, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      let json = null;
      try { json = JSON.parse(raw); } catch {
        try {
          // manche Mods nutzen lockere JSON-Syntax (abschließende Kommas, unquoted keys)
          const candidate = raw.replace(/,\s*([}\]])/g, '$1');
          json = JSON.parse(candidate);
        } catch { json = null; }
      }
      if (json && typeof json === 'object') {
        info.hasModJson = true;
        if (json.id) info.id = String(json.id);
        if (json.name || json.id) info.name = String(json.name || json.id);
        if (json.version) info.version = String(json.version);
        if (json.description) info.description = String(json.description);
        if (json.environment) info.environment = String(json.environment);
        info.loader = 'fabric';
        return info;
      }
    }
  } catch { /* kein gültiges Zip */ }
  return info;
}

function modsDir(dirOrGameDir, key) {
  if (key === undefined) return dirOrGameDir;
  return path.join(dirOrGameDir, 'versions', key, 'mods');
}

// ---------------------------------------------------------------------------
// Lokale Liste: versions/<key>/mods
// ---------------------------------------------------------------------------
async function listLocalMods(gameDir, key) {
  const dir = key === undefined ? gameDir : modsDir(gameDir, key);
  if (!fs.existsSync(dir)) return { dir, installed: [], disabled: [] };
  const installed = [];
  const disabled = [];
  let names = [];
  try { names = await fsp.readdir(dir); } catch { return { dir, installed, disabled }; }
  for (const name of names.sort((a, b) => a.localeCompare(b)) ) {
    if (!/\.jar$/i.test(name) && !/\.jar\.disabled$/i.test(name)) continue;
    const file = path.join(dir, name);
    let st;
    try { st = await fsp.stat(file); } catch { continue; }
    if (!st.isFile()) continue;
    const info = readJarInfo(file);
    const entry = {
      file: name,
      size: st.size,
      mtime: st.mtimeMs,
      id: info.id,
      name: info.name || name.replace(/\.jar(\.disabled)?$/i, ''),
      version: info.version,
      description: info.description,
      environment: info.environment,
      hasModJson: info.hasModJson
    };
    if (/\.disabled$/i.test(name)) disabled.push(entry);
    else installed.push(entry);
  }
  return { dir, installed, disabled };
}

// ---------------------------------------------------------------------------
// Modrinth-Suche
// ---------------------------------------------------------------------------
/**
 * Lädt das Projekt-Icon über den Hauptprozess und liefert es als Data-URL zurück
 * (die Content-Security-Policy der Oberfläche erlaubt nur lokale/Daten-Bilder).
 */
async function fetchIcon(url) {
  if (!url || !/^https:\/\/(cdn\.modrinth\.com|cdn-raw\.modrinth\.com)\//i.test(url)) return null;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    const type = (res.headers.get('content-type') || 'image/png').split(';')[0];
    if (!/^image\//i.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 512 * 1024) return null;
    return `data:${type};base64,` + buf.toString('base64');
  } catch {
    return null;
  }
}

/**
 * Allgemeine Modrinth-Suche für andere Projekttypen (z. B. Modpacks).
 * Liefert Treffer inklusive Icon als Data-URL.
 */
async function searchProjects(projectType, q, { limit = 20, facets = [] } = {}) {
  const params = new URLSearchParams();
  params.set('query', String(q || '').trim());
  params.set('limit', String(limit));
  params.set('index', q && q.trim() ? 'relevance' : 'downloads');
  const f = [['project_type:' + projectType], ...facets];
  params.set('facets', JSON.stringify(f));
  const res = await fetchJson(`${MODRINTH_API}/search?${params.toString()}`, { headers: modrinthHeaders(), timeout: 20000 });
  const hits = ((res && res.hits) || []).slice(0, limit);
  const icons = await Promise.all(hits.map((h) => fetchIcon(h.icon_url || null)));
  return hits.map((h, i) => ({
    projectId: h.project_id,
    slug: h.slug,
    title: h.title || h.slug,
    description: h.description || '',
    author: h.author,
    downloads: h.downloads || 0,
    follows: h.follows || 0,
    categories: h.categories || [],
    iconUrl: icons[i] || null,
    latestVersion: h.latest_version || null,
    dateModified: h.date_modified || null
  }));
}

async function searchModrinth(q, mcVersion) {
  const params = new URLSearchParams();
  params.set('query', String(q || '').trim());
  params.set('limit', '20');
  params.set('index', q && q.trim() ? 'relevance' : 'downloads');
  const facets = [['project_type:mod'], ['categories:fabric']];
  if (mcVersion) facets.push([`versions:${mcVersion}`]);
  params.set('facets', JSON.stringify(facets));
  const url = `${MODRINTH_API}/search?${params.toString()}`;
  const res = await fetchJson(url, { headers: modrinthHeaders(), timeout: 20000 });
  const hits = ((res && res.hits) || []).slice(0, 20);
  const icons = await Promise.all(hits.map((h) => fetchIcon(h.icon_url || null)));
  return hits.map((h, i) => ({
    projectId: h.project_id,
    slug: h.slug,
    title: h.title || h.slug,
    description: h.description || '',
    author: h.author,
    downloads: h.downloads || 0,
    follows: h.follows || 0,
    categories: (h.categories || []).filter((c) => !['fabric', 'quilt', 'neoforge', 'forge'].includes(c)),
    loaders: (h.categories || []).filter((c) => ['fabric', 'quilt', 'forge', 'neoforge'].includes(c)),
    iconUrl: icons[i] || null,
    latestVersion: h.latest_version || null,
    dateModified: h.date_modified || null
  }));
}

async function getProjectVersions(projectId, mcVersion, loader = 'fabric') {
  const params = new URLSearchParams();
  if (mcVersion) params.set('game_versions', JSON.stringify([mcVersion]));
  const loaders = loader === 'quilt' ? ['quilt', 'fabric'] : ['fabric'];
  params.set('loaders', JSON.stringify(loaders));
  const url = `${MODRINTH_API}/project/${encodeURIComponent(projectId)}/version?${params.toString()}`;
  const list = await fetchJson(url, { headers: modrinthHeaders(), timeout: 20000 });
  if (!Array.isArray(list)) return [];
  return list.map((v) => ({
    id: v.id,
    name: v.name || v.version_number || v.id,
    versionNumber: v.version_number || '',
    versionType: v.version_type || 'release',
    datePublished: v.date_published || null,
    downloads: v.downloads || 0,
    gameVersions: v.game_versions || [],
    loaders: v.loaders || [],
    files: (v.files || []).map((f) => ({
      filename: f.filename,
      size: f.size || null,
      primary: !!f.primary,
      sha1: f.hashes && f.hashes.sha1 ? f.hashes.sha1 : null,
      url: f.url
    }))
  }));
}

// ---------------------------------------------------------------------------
// Installation
// ---------------------------------------------------------------------------
function safeFileName(name) {
  return String(name || 'mod.jar').replace(/[\\/:*?"<>|]/g, '_').replace(/^\.+/, '').slice(0, 180) || 'mod.jar';
}

/**
 * Lädt die passende Datei einer Modrinth-Version herunter und legt sie in den
 * Mods-Ordner der Instance. Vorhandene Dateien mit gleichem Namen werden ersetzt.
 */
async function installFromModrinth({ gameDir, key, destDir = null, projectId, versionId = null, mcVersion, loader = 'fabric' }) {
  const versions = await getProjectVersions(projectId, mcVersion, loader);
  if (!versions.length) throw new Error('Keine passende Version für diese Minecraft-Version gefunden.');
  let chosen = versionId ? versions.find((v) => v.id === versionId) : null;
  if (!chosen) {
    chosen = versions.find((v) => v.versionType === 'release') || versions[0];
  }
  const file = chosen.files.find((f) => f.primary) || chosen.files[0];
  if (!file || !file.url) throw new Error('Version hat keine Download-Datei.');
  const dir = destDir || modsDir(gameDir, key);
  await fsp.mkdir(dir, { recursive: true });
  const filename = /\.jar$/i.test(file.filename) ? file.filename : `${file.filename || chosen.id}.jar`;
  const dest = path.join(dir, safeFileName(filename));
  const buf = await downloadBuffer(file.url, modrinthHeaders());
  if (file.sha1) {
    const crypto = require('crypto');
    const actual = crypto.createHash('sha1').update(buf).digest('hex');
    if (actual !== file.sha1) throw new Error('SHA1-Prüfsumme stimmt nicht – Download beschädigt.');
  }
  const info = { hasModJson: false };
  try {
    const probe = new AdmZip(buf);
    info.hasModJson = !!probe.getEntry('fabric.mod.json');
  } catch { throw new Error('Die heruntergeladene Datei ist kein gültiges Mod-JAR.'); }
  if (!info.hasModJson) throw new Error('Diese Datei enthält keine fabric.mod.json – ist das eine Fabric-Mod?');
  await fsp.writeFile(dest, buf);
  return { file: path.basename(dest), bytes: buf.length, version: chosen, projectId };
}

async function downloadBuffer(url, headers = {}, attempts = 4) {
  let lastError;
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(180000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      lastError = err;
      await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
  }
  throw lastError;
}

/**
 * Installiert eine lokale .jar-Datei: prüft, ob sie eine Fabric-mod ist und kopiert
 * sie in den Mods-Ordner der Instance.
 */
async function installLocalJar({ gameDir, key, destDir = null, sourcePath }) {
  const st = await fileExists(sourcePath);
  if (!st) throw new Error('Die Datei wurde nicht gefunden.');
  if (st.size > 150 * 1024 * 1024) throw new Error('Die Datei ist zu groß für eine Mod (max. 150 MB).');
  const buf = await fsp.readFile(sourcePath);
  try {
    const probe = new AdmZip(buf);
    if (!probe.getEntry('fabric.mod.json')) {
      throw new Error('Keine Fabric-Mod: fabric.mod.json fehlt in der Datei.');
    }
  } catch (err) {
    if (err && /fabric\.mod\.json/.test(err.message)) throw err;
    throw new Error('Die Datei ist keine gültige JAR-Datei.');
  }
  const dir = destDir || modsDir(gameDir, key);
  await fsp.mkdir(dir, { recursive: true });
  let base = safeFileName(path.basename(sourcePath));
  if (!/\.jar$/i.test(base)) base += '.jar';
  const dest = path.join(dir, base);
  if (path.resolve(dest) === path.resolve(sourcePath)) return { file: base, bytes: buf.length, skipped: true };
  await fsp.writeFile(dest, buf);
  return { file: base, bytes: buf.length, skipped: false };
}

async function removeLocalMod({ gameDir, key, destDir = null, file }) {
  const dir = destDir || modsDir(gameDir, key);
  const target = path.resolve(dir, path.basename(String(file || '')));
  if (!target.startsWith(path.resolve(dir) + path.sep)) throw new Error('Ungültiger Dateiname.');
  await fsp.rm(target, { force: true });
  return true;
}

async function toggleLocalMod({ gameDir, key, destDir = null, file }) {
  const dir = destDir || modsDir(gameDir, key);
  const name = path.basename(String(file || ''));
  const from = path.join(dir, name);
  if (!(await fileExists(from))) throw new Error('Mod nicht gefunden.');
  let to;
  if (/\.jar\.disabled$/i.test(name)) to = path.join(dir, name.replace(/\.disabled$/i, ''));
  else if (/\.jar$/i.test(name)) to = path.join(dir, name + '.disabled');
  else throw new Error('Ungültige Mod-Datei.');
  if (fs.existsSync(to)) await fsp.rm(to, { force: true });
  await fsp.rename(from, to);
  return { file: path.basename(to) };
}

/** Öffnet die Modrinth-Projektseite (nur für Anzeige/Link im Renderer). */
function projectUrl(slugOrId) {
  return 'https://modrinth.com/mod/' + encodeURIComponent(String(slugOrId || ''));
}

module.exports = {
  fetchIcon,
  searchProjects,
  projectUrl,
  listLocalMods,
  searchModrinth,
  getProjectVersions,
  installFromModrinth,
  installLocalJar,
  removeLocalMod,
  toggleLocalMod,
  readJarInfo,
  modsDir
};
