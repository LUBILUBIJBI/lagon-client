'use strict';

const os = require('os');
const { fetchJson } = require('./util');

const MANIFEST_URL = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const JAVA_ALL_URL = 'https://launchermeta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json';
const FABRIC_LOADER_URL = 'https://meta.fabricmc.net/v2/versions/loader';
const FABRIC_MAVEN = 'https://maven.fabricmc.net/';
const ASSET_BASE = 'https://resources.download.minecraft.net';

let manifestCache = null;
let manifestAt = 0;
let javaAllCache = null;
const versionCache = new Map();

async function getManifest(force = false) {
  if (!force && manifestCache && Date.now() - manifestAt < 10 * 60 * 1000) return manifestCache;
  manifestCache = await fetchJson(MANIFEST_URL);
  manifestAt = Date.now();
  return manifestCache;
}

async function getVersionEntry(id) {
  const manifest = await getManifest();
  const entry = manifest.versions.find((v) => v.id === id);
  if (!entry) throw new Error(`Unbekannte Minecraft-Version: ${id}`);
  return entry;
}

async function getVersionJson(id) {
  if (versionCache.has(id)) return versionCache.get(id);
  const entry = await getVersionEntry(id);
  const json = await fetchJson(entry.url);
  versionCache.set(id, json);
  return json;
}

async function getJavaRuntimeList() {
  if (!javaAllCache) javaAllCache = await fetchJson(JAVA_ALL_URL);
  return javaAllCache;
}

function supportsFabric(mcVersion) {
  const match = /^(\d+)\.(\d+)/.exec(String(mcVersion));
  if (!match) return false;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  if (major > 1) return true;
  return major === 1 && minor >= 14;
}

function javaPlatformKey() {
  const arch = process.arch === 'ia32' ? 'x86' : process.arch;
  if (process.platform === 'win32') return `windows-${arch}`;
  if (process.platform === 'darwin') return `mac-os-${arch}`;
  return `linux-${arch}`;
}

async function getCatalog() {
  const manifest = await getManifest();
  const picks = [
    { channel: '26.x', id: manifest.latest.release, latest: true },
    { channel: '26.4', id: '26.4' },
    { channel: '26.3', id: '26.3' },
    { channel: '1.21.11', id: '1.21.11' },
    // Weitere bekannte Server-Versionen (werden nicht automatisch installiert, nur auf Klick)
    { channel: '1.21.8', id: '1.21.8', autoInstall: false },
    { channel: '1.21.4', id: '1.21.4', autoInstall: false },
    { channel: '1.21.1', id: '1.21.1', autoInstall: false },
    { channel: '1.21', id: '1.21', autoInstall: false },
    { channel: '1.20.4', id: '1.20.4', autoInstall: false },
    { channel: '1.20.x', id: '1.20.1' },
    { channel: '1.19.4', id: '1.19.4', autoInstall: false },
    { channel: '1.16.5', id: '1.16.5', autoInstall: false },
    { channel: '1.12.2', id: '1.12.2', autoInstall: false },
    { channel: '1.8.x', id: '1.8.9' },
    { channel: '1.7.x', id: '1.7.10' }
  ];
  const seen = new Set();
  const result = [];
  for (const pick of picks) {
    if (seen.has(pick.id)) continue;
    const entry = manifest.versions.find((v) => v.id === pick.id);
    if (!entry) continue;
    seen.add(pick.id);
    result.push({
      id: entry.id,
      channel: pick.channel,
      latest: !!pick.latest,
      autoInstall: pick.autoInstall !== false,
      type: entry.type,
      releaseTime: entry.releaseTime,
      fabricSupported: supportsFabric(entry.id)
    });
  }
  return result;
}

function mavenPath(name) {
  const [coords, ext = 'jar'] = String(name).split('@');
  const parts = coords.split(':');
  const [group, artifact, version, classifier] = parts;
  if (!group || !artifact || !version) throw new Error(`Ungültige Maven-Koordinate: ${name}`);
  const file = `${artifact}-${version}${classifier ? '-' + classifier : ''}.${ext}`;
  return `${group.replace(/\./g, '/')}/${artifact}/${version}/${file}`;
}

async function getFabricProfile(mcVersion, wantedLoader = null) {
  const list = await fetchJson(`${FABRIC_LOADER_URL}/${encodeURIComponent(mcVersion)}`);
  if (!Array.isArray(list) || !list.length) throw new Error(`Fabric ist für ${mcVersion} nicht verfügbar.`);
  let entry = null;
  if (wantedLoader) {
    entry = list.find((item) => item.loader && String(item.loader.version) === String(wantedLoader)) || null;
  }
  if (!entry) entry = list.find((item) => item.loader && item.loader.stable !== false) || list[0];
  const meta = entry.launcherMeta || {};
  const libraries = [];
  const listed = [...((meta.libraries && meta.libraries.common) || []), ...((meta.libraries && meta.libraries.client) || [])];
  for (const lib of listed) {
    const rel = mavenPath(lib.name);
    libraries.push({
      name: lib.name,
      path: rel,
      url: (lib.url || FABRIC_MAVEN) + rel,
      sha1: lib.sha1 || null,
      size: lib.size != null ? lib.size : null
    });
  }
  const extras = [
    `net.fabricmc:fabric-loader:${entry.loader.version}`,
    `net.fabricmc:intermediary:${entry.intermediary.version}`
  ];
  for (const name of extras) {
    const rel = mavenPath(name);
    libraries.push({ name, path: rel, url: FABRIC_MAVEN + rel, sha1: null, size: null });
  }
  return {
    mcVersion,
    loaderVersion: entry.loader.version,
    intermediaryVersion: entry.intermediary.version,
    mainClass: (meta.mainClass && meta.mainClass.client) || 'net.fabricmc.loader.impl.launch.knot.KnotClient',
    minJavaVersion: meta.min_java_version || 8,
    libraries
  };
}

function osContext() {
  const osName = process.platform === 'win32' ? 'windows' : (process.platform === 'darwin' ? 'osx' : 'linux');
  const osArch = process.arch === 'ia32' ? 'x86' : process.arch;
  return {
    osName,
    osArch,
    osVersion: os.release(),
    features: {
      is_demo_user: false,
      has_custom_resolution: false,
      has_quick_plays_support: false,
      is_quick_play_singleplayer: false,
      is_quick_play_multiplayer: false,
      is_quick_play_realms: false
    }
  };
}

function ruleMatches(rule, ctx) {
  if (rule.os) {
    if (rule.os.name && rule.os.name !== ctx.osName) return false;
    if (rule.os.arch && rule.os.arch !== ctx.osArch) return false;
    if (rule.os.version) {
      try {
        if (!new RegExp(rule.os.version).test(ctx.osVersion)) return false;
      } catch {
        return false;
      }
    }
  }
  if (rule.features) {
    for (const [key, value] of Object.entries(rule.features)) {
      if (!!ctx.features[key] !== !!value) return false;
    }
  }
  return true;
}

function rulesAllow(rules, ctx) {
  if (!rules || !rules.length) return true;
  let allow = false;
  for (const rule of rules) {
    if (ruleMatches(rule, ctx)) allow = rule.action === 'allow';
  }
  return allow;
}

module.exports = {
  MANIFEST_URL,
  JAVA_ALL_URL,
  FABRIC_LOADER_URL,
  FABRIC_MAVEN,
  ASSET_BASE,
  getManifest,
  getVersionEntry,
  getVersionJson,
  getJavaRuntimeList,
  supportsFabric,
  javaPlatformKey,
  getCatalog,
  mavenPath,
  getFabricProfile,
  osContext,
  rulesAllow
};
