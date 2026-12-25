'use strict';

const fs = require('fs');
const path = require('path');
const { fetchBuffer } = require('./util');

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SKIN_UPLOAD_URL = 'https://api.minecraftservices.com/minecraft/profile/skins';
const SESSION_PROFILE_URL = 'https://sessionserver.mojang.com/session/minecraft/profile/';

function parsePngBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 24 || !buffer.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Die Datei ist keine gültige PNG-Datei.');
  }
  if (buffer.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error('Die PNG-Datei ist beschädigt (IHDR fehlt).');
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  return { width, height };
}

function parsePngDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') throw new Error('Keine Bilddaten angegeben.');
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=\r\n]+)$/.exec(dataUrl.trim());
  if (!match) throw new Error('Nur PNG-Bilder werden unterstützt.');
  const buffer = Buffer.from(match[1].replace(/\s+/g, ''), 'base64');
  const info = parsePngBuffer(buffer);
  return { buffer, ...info };
}

function validateSkin(buffer) {
  const info = parsePngBuffer(buffer);
  if (info.width !== 64 || (info.height !== 64 && info.height !== 32)) {
    throw new Error('Skin muss 64×64 oder 64×32 Pixel groß sein.');
  }
  return info;
}

function validateCape(buffer) {
  const info = parsePngBuffer(buffer);
  if (info.width !== 64 || info.height !== 32) {
    throw new Error('Cape muss 64×32 Pixel groß sein.');
  }
  return info;
}

/** Kopien für die späteren Lagon-Mods im Spielordner ablegen. */
function saveCharacterFiles(gameDir, character) {
  const dir = path.join(gameDir, 'character');
  fs.mkdirSync(dir, { recursive: true });
  const writeIf = (name, dataUrl, validator) => {
    const dest = path.join(dir, name);
    try {
      if (!dataUrl) {
        fs.rmSync(dest, { force: true });
        return;
      }
      const { buffer } = parsePngDataUrl(dataUrl);
      validator(buffer);
      fs.writeFileSync(dest, buffer);
    } catch { /* ungültige Daten nicht schreiben */ }
  };
  writeIf('skin.png', character.skin, validateSkin);
  writeIf('cape.png', character.cape, validateCape);
  try {
    fs.writeFileSync(path.join(dir, 'character.json'), JSON.stringify({
      model: character.model === 'slim' ? 'slim' : 'classic',
      skinSource: character.skinSource || 'default',
      hasSkin: !!character.skin,
      hasCape: !!character.cape
    }, null, 2), 'utf8');
  } catch { /* ignore */ }
}

async function uploadSkinToMinecraft(profile, buffer, model) {
  const form = new FormData();
  form.append('variant', model === 'slim' ? 'slim' : 'classic');
  form.append('file', new Blob([buffer], { type: 'image/png' }), 'skin.png');
  const res = await fetch(SKIN_UPLOAD_URL, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${profile.accessToken}`, Accept: 'application/json' },
    body: form
  });
  let data = null;
  try { data = await res.json(); } catch { /* ignore */ }
  if (res.status === 401) return { ok: false, unauthorized: true, status: 401, error: 'Microsoft-Sitzung ist abgelaufen.' };
  if (!res.ok) {
    const msg = (data && (data.errorMessage || data.error)) || `HTTP ${res.status}`;
    return { ok: false, status: res.status, error: `Minecraft hat den Skin abgelehnt: ${msg}` };
  }
  return { ok: true, status: res.status, data };
}

/**
 * Lädt die offiziellen Texturen (Skin + Cape) eines Microsoft-Profils
 * über den Mojang-Session-Server.
 */
async function fetchOfficialTextures(profile) {
  if (!profile || profile.type !== 'microsoft' || !profile.uuid) {
    throw new Error('Kein Microsoft-Profil vorhanden.');
  }
  const uuid = String(profile.uuid).replace(/-/g, '');
  const res = await fetchBuffer(SESSION_PROFILE_URL + uuid, { headers: { Accept: 'application/json' } });
  if (res.status === 204 || res.status === 404) return { skin: null, cape: null };
  if (!res.ok || !res.data) {
    if (res.status === 429) throw new Error('Mojang begrenzt gerade die Anfragen. Bitte versuche es gleich noch einmal.');
    throw new Error(`Minecraft-Profil konnte nicht geladen werden (HTTP ${res.status}).`);
  }
  const textures = (res.data.textures || {});
  const skinUrl = textures.SKIN && textures.SKIN.url;
  const capeUrl = textures.CAPE && textures.CAPE.url;
  let skin = null;
  let cape = null;
  if (skinUrl) {
    const s = await fetchBuffer(skinUrl);
    if (s.ok && s.buffer) {
      try {
        validateSkin(s.buffer);
        skin = 'data:image/png;base64,' + s.buffer.toString('base64');
      } catch { skin = null; }
    }
  }
  if (capeUrl) {
    const c = await fetchBuffer(capeUrl);
    if (c.ok && c.buffer) {
      try {
        validateCape(c.buffer);
        cape = 'data:image/png;base64,' + c.buffer.toString('base64');
      } catch { cape = null; }
    }
  }
  return { skin, cape };
}

async function browseSkins(size = 12) {
  const res = await fetch('https://api.mineskin.org/get/list/0?size=' + encodeURIComponent(String(size)), {
    headers: { 'User-Agent': 'LagonClient/0.6' }
  });
  if (!res.ok) throw new Error('MineSkin HTTP ' + res.status);
  const json = await res.json();
  const skins = Array.isArray(json.skins) ? json.skins : [];
  const out = [];
  for (const s of skins) {
    try {
      const url = String(s.url || '').replace(/^http:/, 'https:');
      if (!url) continue;
      const img = await fetch(url, { headers: { 'User-Agent': 'LagonClient/0.6' } });
      if (!img.ok) continue;
      const buf = Buffer.from(await img.arrayBuffer());
      validateSkin(buf);
      out.push({
        id: String(s.uuid || s.id || ''),
        name: 'Skin ' + String(s.id || s.uuid || '').slice(-6),
        dataUrl: 'data:image/png;base64,' + buf.toString('base64')
      });
    } catch { /* ung?ltige oder HD-Skin ?berspringen */ }
  }
  return out;
}

module.exports = {
  browseSkins,
  parsePngBuffer,
  parsePngDataUrl,
  validateSkin,
  validateCape,
  saveCharacterFiles,
  uploadSkinToMinecraft,
  fetchOfficialTextures
};
