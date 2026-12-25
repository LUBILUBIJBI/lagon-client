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
async function fetchImageData(url) {
  if (!url || !/^https:\/\//i.test(url)) return null;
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

async function fetchIcon(url) {
  if (!url || !/^https:\/\/(cdn\.modrinth\.com|cdn-raw\.modrinth\.com)\//i.test(url)) return null;
  return fetchImageData(url);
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

async function searchModrinth(q, mcVersion, opts = {}) {
  const limit = Math.max(1, Math.min(50, Number(opts.limit) || 40));
  const offset = Math.max(0, Number(opts.offset) || 0);
  const projectType = ['mod', 'resourcepack', 'shader', 'modpack'].includes(opts.projectType) ? opts.projectType : 'mod';
  const params = new URLSearchParams();
  params.set('query', String(q || '').trim());
  params.set('limit', String(limit));
  params.set('offset', String(offset));
  params.set('index', q && q.trim() ? 'relevance' : 'downloads');
  const facets = [['project_type:' + projectType]];
  if (projectType === 'mod') facets.push(['categories:fabric']);
  if (mcVersion) facets.push([`versions:${mcVersion}`]);
  params.set('facets', JSON.stringify(facets));
  const url = `${MODRINTH_API}/search?${params.toString()}`;
  const res = await fetchJson(url, { headers: modrinthHeaders(), timeout: 20000 });
  const hits = ((res && res.hits) || []).slice(0, limit);
  const icons = await Promise.all(hits.map((h) => fetchIcon(h.icon_url || null)));
  return hits.map((h, i) => ({
    source: 'modrinth',
    projectType: h.project_type || projectType,
    projectId: h.project_id,
    slug: h.slug,
    title: h.title || h.slug,
    description: h.description || '',
    author: h.author,
    downloads: h.downloads || 0,
    follows: h.follows || 0,
    categories: (h.categories || []).filter((c) => !['fabric', 'quilt', 'neoforge', 'forge', 'datapack'].includes(c)),
    loaders: (h.categories || []).filter((c) => ['fabric', 'quilt', 'forge', 'neoforge'].includes(c)),
    iconUrl: icons[i] || null,
    latestVersion: h.latest_version || null,
    dateModified: h.date_modified || null,
    versionNumber: null
  }));
}

async function getProjectVersions(projectId, mcVersion, loader = 'fabric', opts = {}) {
  const projectType = opts.projectType || 'mod';
  const params = new URLSearchParams();
  if (mcVersion) params.set('game_versions', JSON.stringify([mcVersion]));
  if (projectType === 'mod') {
    const loaders = loader === 'quilt' ? ['quilt', 'fabric'] : ['fabric'];
    params.set('loaders', JSON.stringify(loaders));
  }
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
async function installFromModrinth({ gameDir, key, destDir = null, projectId, versionId = null, mcVersion, loader = 'fabric', projectType = 'mod' }) {
  const versions = await getProjectVersions(projectId, mcVersion, loader, { projectType });
  if (!versions.length) throw new Error('Keine passende Version für diese Minecraft-Version gefunden.');
  let chosen = versionId ? versions.find((v) => v.id === versionId) : null;
  if (!chosen) {
    chosen = versions.find((v) => v.versionType === 'release') || versions[0];
  }
  const file = chosen.files.find((f) => f.primary) || chosen.files[0];
  if (!file || !file.url) throw new Error('Version hat keine Download-Datei.');
  const dir = destDir || modsDir(gameDir, key);
  await fsp.mkdir(dir, { recursive: true });
  const ext = projectType === 'mod' ? '.jar' : '.zip';
  const filename = new RegExp(`\\${ext}$`, 'i').test(file.filename || '') ? file.filename : `${file.filename || chosen.id}${ext}`;
  const dest = path.join(dir, safeFileName(filename));
  const buf = await downloadBuffer(file.url, modrinthHeaders());
  if (file.sha1) {
    const crypto = require('crypto');
    const actual = crypto.createHash('sha1').update(buf).digest('hex');
    if (actual !== file.sha1) throw new Error('SHA1-Prüfsumme stimmt nicht – Download beschädigt.');
  }
  if (projectType === 'mod') {
    const info = { hasModJson: false };
    try {
      const probe = new AdmZip(buf);
      info.hasModJson = !!probe.getEntry('fabric.mod.json');
    } catch { throw new Error('Die heruntergeladene Datei ist kein gültiges Mod-JAR.'); }
    if (!info.hasModJson) throw new Error('Diese Datei enthält keine fabric.mod.json – ist das eine Fabric-Mod?');
  }
  await fsp.writeFile(dest, buf);
  return { file: path.basename(dest), bytes: buf.length, version: chosen, projectId, title: chosen.name || file.filename };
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

/** CurseForge-Projekt-URL oder Slug in Typ + Slug zerlegen. */
function parseCurseForgeInput(input) {
  const s = String(input || '').trim();
  if (!s) return null;
  let type = 'mc-mods';
  let slug = null;
  const m = /curseforge\.com\/minecraft\/(mc-mods|texture-packs|shaders)\/([a-z0-9-_.]+)/i.exec(s);
  if (m) {
    type = m[1].toLowerCase();
    slug = m[2];
  } else {
    const m2 = /(mc-mods|texture-packs|shaders)[/:]([a-z0-9-_.]+)/i.exec(s);
    if (m2) { type = m2[1].toLowerCase(); slug = m2[2]; }
    else if (/^[a-z0-9-_.]+$/i.test(s)) slug = s;
  }
  if (!slug) return null;
  const projectType = type === 'texture-packs' ? 'resourcepack' : type === 'shaders' ? 'shader' : 'mod';
  return { type, slug, projectType };
}

function cfCdnUrl(file) {
  if (!file || !file.id || !file.name) return null;
  const id = String(file.id);
  if (id.length < 4) return null;
  return `https://mediafilez.forgecdn.net/files/${id.slice(0, id.length - 3)}/${id.slice(-3)}/${encodeURIComponent(file.name)}`;
}

/** Löst ein CurseForge-Projekt (per URL oder Slug) über cfwidget auf und wählt die passende Datei. */
async function resolveCurseForge(input, mcVersion, wantedType = null) {
  const parsed = parseCurseForgeInput(input);
  if (!parsed) throw new Error('Bitte eine gültige CurseForge-URL einfügen, z. B. https://www.curseforge.com/minecraft/mc-mods/sodium');
  let type = parsed.type;
  const projectType = wantedType || parsed.projectType;
  if (projectType === 'resourcepack') type = 'texture-packs';
  else if (projectType === 'shader') type = 'shaders';
  else type = 'mc-mods';
  const url = `https://api.cfwidget.com/minecraft/${type}/${encodeURIComponent(parsed.slug)}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) {
    if (res.status === 404) throw new Error('CurseForge-Projekt nicht gefunden.');
    throw new Error(`CurseForge HTTP ${res.status}`);
  }
  const j = await res.json();
  const files = Array.isArray(j.files) ? j.files : [];
  const candidates = files.filter((f) => {
    const vers = (f.versions || []).map(String);
    if (mcVersion && !vers.includes(String(mcVersion))) return false;
    if (projectType === 'mod') {
      if (!vers.includes('Fabric')) return false;
      if (vers.includes('NeoForge') || vers.includes('Forge')) return false;
    }
    return true;
  });
  if (!candidates.length) {
    throw new Error(`Keine passende Datei für Minecraft ${mcVersion || ''}${projectType === 'mod' ? ' (Fabric)' : ''} gefunden.`);
  }
  const rank = { release: 0, beta: 1, alpha: 2 };
  candidates.sort((a, b) => ((rank[a.type] ?? 3) - (rank[b.type] ?? 3))
    || String(b.uploaded_at || '').localeCompare(String(a.uploaded_at || ''))
    || ((b.id || 0) - (a.id || 0)));
  const file = candidates[0];
  const fileUrl = cfCdnUrl(file);
  if (!fileUrl) throw new Error('CurseForge-Datei konnte nicht ermittelt werden.');
  const icon = j.thumbnail ? await fetchImageData(j.thumbnail) : null;
  return {
    source: 'curseforge',
    projectId: 'cf:' + (j.id || parsed.slug),
    slug: parsed.slug,
    title: j.title || parsed.slug,
    description: j.summary || '',
    author: (j.members && j.members[0] && (j.members[0].username || j.members[0].name)) || '',
    downloads: j.downloads || 0,
    follows: 0,
    categories: (j.categories || []).map((c) => (c && c.name) || c).filter(Boolean).slice(0, 4),
    iconUrl: icon,
    projectType,
    cfType: type,
    versionNumber: file.version || '',
    latestVersion: null,
    dateModified: file.uploaded_at || null,
    cfFile: { id: String(file.id), name: file.name, url: fileUrl, version: file.version || '' }
  };
}

async function fetchCfwidget(type, slug) {
  const url = `https://api.cfwidget.com/minecraft/${type}/${encodeURIComponent(slug)}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) {
    if (res.status === 404) throw new Error('CurseForge-Projekt nicht gefunden.');
    throw new Error(`CurseForge HTTP ${res.status}`);
  }
  return res.json();
}

function cfTypes(projectType, cfType) {
  if (projectType === 'resourcepack') return 'texture-packs';
  if (projectType === 'shader') return 'shaders';
  return cfType || 'mc-mods';
}

function filterAndSortCfFiles(files, mcVersion, projectType) {
  const list = (Array.isArray(files) ? files : []).filter((f) => {
    const vers = (f.versions || []).map(String);
    if (mcVersion && !vers.includes(String(mcVersion))) return false;
    if (projectType === 'mod') {
      if (!vers.includes('Fabric')) return false;
      if (vers.includes('NeoForge') || vers.includes('Forge')) return false;
    }
    return true;
  });
  const rank = { release: 0, beta: 1, alpha: 2 };
  list.sort((a, b) => ((rank[a.type] ?? 3) - (rank[b.type] ?? 3))
    || String(b.uploaded_at || '').localeCompare(String(a.uploaded_at || ''))
    || ((b.id || 0) - (a.id || 0)));
  return list;
}

/** Liefert alle passenden CurseForge-Dateien (für Update-Check + Versionswechsler). */
async function getCurseForgeFiles(cfType, slug, mcVersion, projectType = 'mod') {
  const type = cfTypes(projectType, cfType);
  const j = await fetchCfwidget(type, slug);
  const files = filterAndSortCfFiles(j.files || [], mcVersion, projectType);
  return {
    title: j.title || slug,
    files: files.map((f) => ({
      id: String(f.id),
      name: f.name,
      url: cfCdnUrl(f),
      version: f.version || '',
      type: f.type || 'release',
      uploadedAt: f.uploaded_at || null
    }))
  };
}

/** Lädt eine bestimmte CurseForge-Datei (per ID) in den Zielordner. */
async function installCurseForgeFile({ destDir, projectType = 'mod', cfType = null, slug, mcVersion, fileId }) {
  const type = cfTypes(projectType, cfType);
  const j = await fetchCfwidget(type, slug);
  const f = (j.files || []).find((x) => String(x.id) === String(fileId));
  if (!f) throw new Error('CurseForge-Datei nicht gefunden.');
  const vers = (f.versions || []).map(String);
  if (mcVersion && !vers.includes(String(mcVersion))) throw new Error(`Diese Datei passt nicht zu Minecraft ${mcVersion}.`);
  if (projectType === 'mod' && !vers.includes('Fabric')) throw new Error('Diese Datei ist keine Fabric-Mod.');
  const url = cfCdnUrl(f);
  if (!url) throw new Error('CurseForge-Download konnte nicht ermittelt werden.');
  const buf = await downloadBuffer(url);
  await fsp.mkdir(destDir, { recursive: true });
  const ext = projectType === 'mod' ? '.jar' : '.zip';
  const fname = new RegExp(`\\${ext}$`, 'i').test(f.name || '') ? f.name : `${f.name || f.id}${ext}`;
  const fileName = safeFileName(fname);
  await fsp.writeFile(path.join(destDir, fileName), buf);
  return {
    file: fileName,
    bytes: buf.length,
    version: { versionNumber: f.version || '', cfFile: { id: String(f.id), name: f.name, url, version: f.version || '' } }
  };
}

/** Öffnet die Modrinth-Projektseite (nur für Anzeige/Link im Renderer). */
function projectUrl(slugOrId) {
  return 'https://modrinth.com/mod/' + encodeURIComponent(String(slugOrId || ''));
}

module.exports = {
  fetchIcon,
  fetchImageData,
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
  modsDir,
  parseCurseForgeInput,
  resolveCurseForge,
  getCurseForgeFiles,
  installCurseForgeFile
};
