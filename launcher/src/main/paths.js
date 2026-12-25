'use strict';

const path = require('path');
const os = require('os');

function appDataDir() {
  if (process.platform === 'win32') {
    return process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  }
  return path.join(os.homedir(), '.config');
}

function defaultGameDir() {
  return path.join(appDataDir(), '.lagon');
}

function defaultMinecraftDir() {
  return path.join(appDataDir(), '.minecraft');
}

/** Resolve the configured game directory (default: %APPDATA%\.lagon). */
function resolveGameDir(config) {
  const raw = config && typeof config.gameDir === 'string' ? config.gameDir.trim() : '';
  if (!raw) return defaultGameDir();
  if (raw === '.minecraft') return defaultMinecraftDir();
  if (raw === '.lagon') return defaultGameDir();
  return path.resolve(raw);
}

function instanceKey(mcVersion, fabric) {
  return fabric ? `${mcVersion}-fabric` : mcVersion;
}

module.exports = { appDataDir, defaultGameDir, defaultMinecraftDir, resolveGameDir, instanceKey };
