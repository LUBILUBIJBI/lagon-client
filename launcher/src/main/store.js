'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  language: null,            // 'de' | 'en' | 'zh'  (null = first start, ask)
  profile: null,             // { type: 'offline', name: '...' } | { type: 'microsoft', ... }
  gameDir: null,             // null = %APPDATA%\.lagon
  memory: { auto: true, mb: null },
  versions: [],
  installed: {},             // instanceKey -> { id, mcVersion, fabric, loaderVersion, installedAt }
  selectedVersion: null,     // instanceKey
  clientId: null,            // Azure application (client) ID for Microsoft login
  character: {               // Skin & Cape (Charakter-Seite)
    model: 'classic',        // 'classic' | 'slim'
    skin: null,              // data:image/png;base64,... (64x64)
    skinSource: 'default',   // 'default' | 'custom' | 'official'
    cape: null               // data:image/png;base64,... (64x32)
  },
  lagonMods: {               // eingebaute Lagon-Mods (Fabric-Instanzen)
    zoom: true,
    fullbright: true,
    zoomKey: 342,            // GLFW_KEY_LEFT_ALT
    fullbrightKey: 293,      // GLFW_KEY_F8
    fullbrightLevel: 15
  }
};

class Store {
  constructor(file) {
    this.file = file;
    this.data = JSON.parse(JSON.stringify(DEFAULTS));
    this.load();
  }

  load() {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      const parsed = JSON.parse(raw);
      this.data = { ...JSON.parse(JSON.stringify(DEFAULTS)), ...parsed };
      this.data.memory = { ...DEFAULTS.memory, ...(parsed.memory && typeof parsed.memory === 'object' ? parsed.memory : {}) };
      this.data.installed = parsed.installed && typeof parsed.installed === 'object' ? parsed.installed : {};
      this.data.character = { ...DEFAULTS.character, ...(parsed.character && typeof parsed.character === 'object' ? parsed.character : {}) };
      this.data.lagonMods = { ...DEFAULTS.lagonMods, ...(parsed.lagonMods && typeof parsed.lagonMods === 'object' ? parsed.lagonMods : {}) };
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

module.exports = { Store, DEFAULTS };
