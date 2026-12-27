'use strict';

const fs = require('fs');
const path = require('path');

// Öffentliche Client-ID der Lagon-Azure-App (kein Geheimnis, darf im Client stecken).
const DEFAULT_CLIENT_ID = '1562b541-5de5-48df-9023-726c8e2d6c85';

const DEFAULTS = {
  language: null,            // 'de' | 'en' | 'zh' | 'es' | 'fr' | 'pt' | 'ru' | 'ja' | 'ko'  (null = first start, ask)
  profile: null,             // { type: 'offline', name: '...' } | { type: 'microsoft', ... }
  gameDir: null,             // null = %APPDATA%\.lagon
  memory: { auto: true, mb: null },
  showConsole: true,          // Konsolen-Fenster beim Spielstart automatisch anzeigen
  visualQuality: 'max',       // 'off' | 'low' | 'medium' | 'high' | 'max' -- Launcher-Effekte
  socialServerUrl: '',        // '' = eingebetteter lokaler Lagon-Social-Server; sonst http(s)://...
  playedVersions: {},         // { mcVersion: ISO-Datum } -- fuer Gift-Freischaltung (1.20 gespielt?)
  lagonAccount: null,         // { token, username } -- Lagon Account fuer Chat & Freunde (nicht Minecraft)
  versions: [],
  installed: {},             // instanceKey -> { id, mcVersion, fabric, loaderVersion, installedAt }
  selectedVersion: null,     // instanceKey
  clientId: DEFAULT_CLIENT_ID, // Azure application (client) ID for Microsoft login (vorbelegt)
  // Premium kommt spaeter: alle Nutzer von vor dem Premium-Update erhalten 1 Jahr Premium gratis.
  premium: {
    founder: true,
    founderSince: null,
    freePremiumUntil: null
  },
  character: {               // Skin & Cape (Charakter-Seite)
    model: 'classic',        // 'classic' | 'slim'
    skin: null,              // data:image/png;base64,... (64x64)
    skinSource: 'default',   // 'default' | 'custom' | 'official'
    cape: null               // data:image/png;base64,... (64x32)
  }
};

class Store {
  constructor(file) {
    this.file = file;
    this.data = JSON.parse(JSON.stringify(DEFAULTS));
    this.load();
    if (!this.data.premium) this.data.premium = { ...DEFAULTS.premium };
    if (this.data.premium.founder === undefined) this.data.premium.founder = true;
    if (!this.data.premium.founderSince) {
      this.data.premium.founderSince = new Date().toISOString();
      try { this.save(); } catch { /* egal */ }
    }
  }

  load() {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      const parsed = JSON.parse(raw);
      this.data = { ...JSON.parse(JSON.stringify(DEFAULTS)), ...parsed };
      this.data.memory = { ...DEFAULTS.memory, ...(parsed.memory && typeof parsed.memory === 'object' ? parsed.memory : {}) };
      this.data.installed = parsed.installed && typeof parsed.installed === 'object' ? parsed.installed : {};
      this.data.character = { ...DEFAULTS.character, ...(parsed.character && typeof parsed.character === 'object' ? parsed.character : {}) };
      this.data.premium = { ...DEFAULTS.premium, ...(parsed.premium && typeof parsed.premium === 'object' ? parsed.premium : {}) };
      this.data.lagonMods = { ...(DEFAULTS.lagonMods || {}), ...(parsed.lagonMods && typeof parsed.lagonMods === 'object' ? parsed.lagonMods : {}) };
      this.data.playedVersions = parsed.playedVersions && typeof parsed.playedVersions === 'object' && !Array.isArray(parsed.playedVersions) ? parsed.playedVersions : {};
      if (!this.data.clientId) this.data.clientId = DEFAULT_CLIENT_ID;
    } catch {
      // first start or broken file -> defaults
    }
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2), 'utf8');
  }

  set(patch) {
    if (patch && typeof patch === 'object') {
      for (const [key, value] of Object.entries(patch)) {
        if (key === 'memory' && value && typeof value === 'object') {
          this.data.memory = { ...this.data.memory, ...value };
        } else if ((key === 'character' || key === 'lagonMods') && value && typeof value === 'object' && !Array.isArray(value)) {
          this.data[key] = { ...this.data[key], ...value };
        } else {
          this.data[key] = value;
        }
      }
      this.save();
    }
    return this.data;
  }
}

module.exports = { Store, DEFAULTS, DEFAULT_CLIENT_ID };
