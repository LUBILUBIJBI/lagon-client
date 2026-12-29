#!/usr/bin/env node
'use strict';

/**
 * Eigenstaendiger Lagon Social Server fuer Freunde & Chat.
 *
 * Start:
 *   node server/lagon-social-server.js
 *   HOST=0.0.0.0 PORT=47821 LAGON_SOCIAL_DATA=./data/social.json node server/lagon-social-server.js
 *
 * Danach in Lagon Client unter Einstellungen -> Lagon Social Server
 * die erreichbare URL eintragen (z. B. http://dein-server:47821).
 */

const path = require('path');
const { createSocialServer, DEFAULT_PORT } = require('../launcher/src/main/socialServer');

function argValue(prefix, fallback) {
  const hit = process.argv.find((a) => a.startsWith(prefix + '='));
  return hit ? hit.slice(prefix.length + 1) : fallback;
}

const host = argValue('--host', process.env.HOST || '127.0.0.1');
const port = Number(argValue('--port', process.env.PORT || String(DEFAULT_PORT))) || DEFAULT_PORT;
const dataFile = path.resolve(argValue('--data', process.env.LAGON_SOCIAL_DATA || path.join(process.cwd(), 'lagon-social-data.json')));
const trustProxy = process.argv.includes('--trust-proxy') || process.env.LAGON_TRUST_PROXY === '1';

const server = createSocialServer({ host, port, dataFile, trustProxy });
server.start().then(() => {
  console.log('Lagon Social Server bereit.');
  console.log('Health: ' + server.url + '/api/health');
}).catch((err) => {
  console.error('Server konnte nicht gestartet werden: ' + (err && err.message ? err.message : err));
  process.exit(1);
});

async function shutdown() {
  try { await server.stop(); } catch { /* ignore */ }
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
