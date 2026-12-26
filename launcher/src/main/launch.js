'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const mojang = require('./mojang');
const { offlineUuid, fileExists } = require('./util');
const { javaBinary } = require('./java');

const LAUNCHER_NAME = 'Lagon Client';
const LAUNCHER_VERSION = '0.1.0';

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function resolveMemoryMb(config) {
  const totalMb = Math.round(os.totalmem() / 1048576);
  const mem = (config && config.memory) || {};
  if (mem.auto === false && Number(mem.mb) > 0) {
    return Math.max(512, Math.min(Math.floor(Number(mem.mb)), Math.max(1024, totalMb - 512)));
  }
  let auto = Math.floor((totalMb * 0.5) / 512) * 512;
  auto = Math.min(auto, 32768);
  return Math.max(1024, Math.min(auto, Math.max(1024, totalMb - 1024)));
}

function authForProfile(profile) {
  if (!profile) throw new Error('Bitte melde dich zuerst an.');
  if (profile.type === 'offline') {
    if (!profile.name) throw new Error('Offline-Profil ohne Namen.');
    return {
      name: profile.name,
      uuid: offlineUuid(profile.name),
      accessToken: '0',
      userType: 'legacy',
      xuid: '0',
      clientId: '0'
    };
  }
  if (profile.type === 'microsoft') {
    if (!profile.accessToken) throw new Error('Microsoft-Sitzung ist abgelaufen. Bitte melde dich neu an.');
    return {
      name: profile.name,
      uuid: profile.uuid,
      accessToken: profile.accessToken,
      userType: 'msa',
      xuid: profile.xuid || '0',
      clientId: profile.clientId || '0'
    };
  }
  throw new Error('Unbekanntes Profil.');
}

function substitute(value, vars) {
  return String(value).replace(/\$\{([^}]+)\}/g, (_m, key) => (vars[key] !== undefined ? String(vars[key]) : ''));
}

function flattenArgs(list, ctx) {
  const out = [];
  for (const entry of list || []) {
    if (typeof entry === 'string') {
      out.push(entry);
    } else if (entry && typeof entry === 'object') {
      if (mojang.rulesAllow(entry.rules, ctx)) {
        if (Array.isArray(entry.value)) out.push(...entry.value);
        else if (typeof entry.value === 'string') out.push(entry.value);
      }
    }
  }
  return out;
}

function buildLaunchPlan({ gameDir, config, instance, profile }) {
  if (!instance || !instance.id) throw new Error('Keine Version ausgewählt.');
  const key = instance.id;
  const mcVersion = instance.mcVersion;
  const baseDir = path.join(gameDir, 'versions', mcVersion);
  const instanceDir = path.join(gameDir, 'versions', key);
  const versionFile = path.join(baseDir, `${mcVersion}.json`);
  if (!fs.existsSync(versionFile)) throw new Error(`Version ${mcVersion} ist nicht installiert.`);
  const versionJson = readJson(versionFile);
  let instanceJson;
  try {
    instanceJson = readJson(path.join(instanceDir, 'instance.json'));
  } catch {
    instanceJson = { id: key, mcVersion, fabric: false };
  }

  const auth = authForProfile(profile);
  const ctx = mojang.osContext();
  const libsDir = path.join(gameDir, 'libraries');
  const nativesDir = path.join(instanceDir, 'natives');
  const assetsDir = path.join(gameDir, 'assets');
  // Modpack-Instanzen sind isoliert: eigener Spielordner + eigenes gameDir für Mods/Konfigs
  // Aeltere Modpack-Instanzen haben mainClass/fabricLibraries evtl. nicht gespeichert:
  // dann aus der Fabric-Basisinstanz derselben Minecraft-Version nachlesen.
  if (instanceJson.fabric) {
    const missingFabric = !instanceJson.mainClass || !Array.isArray(instanceJson.fabricLibraries) || !instanceJson.fabricLibraries.length;
    if (missingFabric) {
      try {
        const baseFabric = readJson(path.join(gameDir, 'versions', `${mcVersion}-fabric`, 'instance.json'));
        if (baseFabric) {
          if (!instanceJson.mainClass && baseFabric.mainClass) instanceJson.mainClass = baseFabric.mainClass;
          if ((!Array.isArray(instanceJson.fabricLibraries) || !instanceJson.fabricLibraries.length) && Array.isArray(baseFabric.fabricLibraries)) {
            instanceJson.fabricLibraries = baseFabric.fabricLibraries;
          }
        }
      } catch { /* keine Fabric-Basis vorhanden */ }
    }
  }
  const isolated = !!(instanceJson.isolation || (instanceJson.modpack && instanceJson.modpack.slug));
  const workDir = isolated ? path.join(instanceDir, 'game') : gameDir;
  fs.mkdirSync(workDir, { recursive: true });
  fs.mkdirSync(nativesDir, { recursive: true });
  for (const sub of ['java', 'jna', 'lwjgl', 'netty']) fs.mkdirSync(path.join(nativesDir, sub), { recursive: true });

  const classpath = [];
  const missing = [];
  for (const lib of versionJson.libraries || []) {
    if (!mojang.rulesAllow(lib.rules, ctx)) continue;
    const art = lib.downloads && lib.downloads.artifact;
    if (!art || !art.path) continue;
    const file = path.join(libsDir, art.path);
    if (!fs.existsSync(file)) missing.push(art.path);
    classpath.push(file);
  }
  if (instanceJson.fabric && Array.isArray(instanceJson.fabricLibraries)) {
    for (const rel of instanceJson.fabricLibraries) {
      const file = path.join(libsDir, rel);
      if (!fs.existsSync(file)) missing.push(rel);
      classpath.push(file);
    }
  }
  const clientJar = path.join(baseDir, `${mcVersion}.jar`);
  if (!fs.existsSync(clientJar)) throw new Error(`Die Datei ${mcVersion}.jar fehlt. Bitte Version neu installieren.`);
  classpath.push(clientJar);
  if (missing.length) throw new Error(`Bibliotheken fehlen (${missing.length}). Bitte Version neu installieren.`);

  const assetIndexId = versionJson.assetIndex && versionJson.assetIndex.id ? versionJson.assetIndex.id : '';
  const logFile = versionJson.logging && versionJson.logging.client && versionJson.logging.client.file;
  const logConfig = logFile ? path.join(assetsDir, 'log_configs', logFile.id) : null;

  const vars = {
    auth_player_name: auth.name,
    auth_uuid: auth.uuid,
    auth_access_token: auth.accessToken,
    auth_session: `token:${auth.accessToken}:${auth.uuid}`,
    auth_xuid: auth.xuid,
    clientid: auth.clientId,
    user_type: auth.userType,
    user_properties: '{}',
    version_name: key,
    version_type: versionJson.type || 'release',
    game_directory: workDir,
    assets_root: assetsDir,
    game_assets: path.join(assetsDir, 'virtual', assetIndexId),
    assets_index_name: assetIndexId,
    natives_directory: nativesDir,
    library_directory: libsDir,
    classpath: classpath.join(path.delimiter),
    classpath_separator: path.delimiter,
    launcher_name: LAUNCHER_NAME,
    launcher_version: LAUNCHER_VERSION,
    resolution_width: '854',
    resolution_height: '480'
  };

  const memMb = resolveMemoryMb(config);
  const jvmArgs = [];
  if (versionJson.arguments && Array.isArray(versionJson.arguments.jvm)) {
    jvmArgs.push(...flattenArgs(versionJson.arguments.jvm, ctx));
  } else {
    jvmArgs.push('-Djava.library.path=${natives_directory}', '-cp', '${classpath}');
  }
  if (logConfig && fs.existsSync(logConfig)) {
    const logArg = (versionJson.logging.client.argument || '-Dlog4j.configurationFile=${path}').replace('${path}', logConfig);
    jvmArgs.unshift(logArg);
  }
  jvmArgs.unshift(`-Xms${Math.min(memMb, 1024)}m`, `-Xmx${memMb}m`);
  // G1GC-Tuning: hilft bei Startzeit, Rucklern und FPS (auch in Kombination mit Lagon FPS Boost)
  jvmArgs.unshift(
    '-XX:+UseG1GC',
    '-XX:+ParallelRefProcEnabled',
    '-XX:MaxGCPauseMillis=50',
    '-XX:+UnlockExperimentalVMOptions',
    '-XX:G1NewSizePercent=20',
    '-XX:G1ReservePercent=20',
    '-XX:G1HeapRegionSize=32M'
  );

  let gameArgs = [];
  if (versionJson.arguments && Array.isArray(versionJson.arguments.game)) {
    gameArgs = flattenArgs(versionJson.arguments.game, ctx);
  } else if (versionJson.minecraftArguments) {
    gameArgs = versionJson.minecraftArguments.split(/\s+/).filter(Boolean);
  }

  const mainClass = instanceJson.fabric && instanceJson.mainClass ? instanceJson.mainClass : versionJson.mainClass;

  // Lagon-Mods: liegen als eigenes Mod-Jar außerhalb des normalen mods-Ordners.
  // Einstellungen werden im Spiel (Lagon-Menü, Standard: Rechts-Shift) gesetzt und
  // in config/lagon-mods.properties gespeichert – der Launcher überschreibt nichts.
  // Skin-/Cape-Loader: Pfad zu character/ (skin.png, cape.png) an die Lagon-Mods uebergeben
  if (config && config.characterDir) {
    jvmArgs.unshift('-Dlagon.character.dir=' + config.characterDir);
  }
  if (instanceJson.fabric && !isolated) {
    // Fabric scannt standardmäßig nur <gameDir>/mods (= .lagon/mods). Die Mods der Instanz liegen
    // aber in versions/<key>/mods, deshalb werden Instanz-Modordner + Lagon-Mods per addMods geladen.
    const extraMods = [];
    const instanceModsDir = path.join(gameDir, 'versions', key, 'mods');
    if (fs.existsSync(instanceModsDir)) extraMods.push(instanceModsDir);
    const mcVerStr = String(instanceJson.mcVersion || '');
    const lagonJarName = mcVerStr.startsWith('26.3') ? 'lagon-mods-26.3.jar'
      : mcVerStr.startsWith('26.4') ? 'lagon-mods.jar'
      : mcVerStr.startsWith('1.21.11') ? 'lagon-mods-1.21.11.jar'
      : mcVerStr.startsWith('1.20.1') ? 'lagon-mods-1.20.1.jar'
      : null;
    if (lagonJarName) {
      const lagonModsJar = path.join(gameDir, 'lagon-mods', lagonJarName);
      if (fs.existsSync(lagonModsJar)) extraMods.push(lagonModsJar);
    }
    if (extraMods.length) {
      // Fabric Loader akzeptiert Dateien und Ordner, getrennt durch den System-Pfadtrenner
      jvmArgs.unshift('-Dfabric.addMods=' + extraMods.join(path.delimiter));
    }
  }

  const args = [
    ...jvmArgs.map((a) => substitute(a, vars)),
    mainClass,
    ...gameArgs.map((a) => substitute(a, vars))
  ];

  const javaComponent = (versionJson.javaVersion && versionJson.javaVersion.component) || instanceJson.javaComponent || 'jre-legacy';
  const javaExe = javaBinary(path.join(gameDir, 'runtime', javaComponent));

  return { key, mcVersion, javaExe, javaComponent, memMb, args, nativesDir, classpath };
}

async function launchGame({ gameDir, config, instance, profile, onLog, onExit, shouldCancel = () => false }) {
  if (shouldCancel()) { const err = new Error('Start abgebrochen'); err.cancelled = true; throw err; }
  const plan = buildLaunchPlan({ gameDir, config, instance, profile });
  if (!(await fileExists(plan.javaExe))) {
    throw new Error('Java fehlt. Bitte die Version in „Versionen“ erneut installieren.');
  }
  if (shouldCancel()) { const err = new Error('Start abgebrochen'); err.cancelled = true; throw err; }

  const logsDir = path.join(gameDir, 'logs');
  await fsp.mkdir(logsDir, { recursive: true });
  await fsp.mkdir(gameDir, { recursive: true });
  const logFile = path.join(logsDir, 'lagon-last.log');
  const logStream = fs.createWriteStream(logFile, { flags: 'w' });

  const safeArgs = plan.args.filter((a, i) => {
    const prev = plan.args[i - 1];
    return prev !== '--accessToken' && prev !== '--auth_access_token' && !/^--(accessToken|auth_access_token)=/.test(a);
  });
  logStream.write(`[Lagon] Start ${new Date().toISOString()}\n[Lagon] Java: ${plan.javaExe}\n[Lagon] RAM: ${plan.memMb} MB\n[Lagon] Args: ${safeArgs.join(' ')}\n\n`);

  const child = spawn(plan.javaExe, plan.args, {
    cwd: gameDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: false
  });

  const tail = [];
  const handleChunk = (chunk) => {
    const text = chunk.toString('utf8');
    logStream.write(text);
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      tail.push(line);
      if (tail.length > 120) tail.shift();
      if (onLog) onLog(line);
    }
  };
  child.stdout.on('data', handleChunk);
  child.stderr.on('data', handleChunk);

  let settleRun;
  const exitedEarly = new Promise((resolve) => { settleRun = resolve; });
  child.once('exit', (code, signal) => {
    settleRun();
    logStream.write(`\n[Lagon] Spiel beendet (Code ${code}${signal ? ', Signal ' + signal : ''})\n`);
    logStream.end();
    if (onExit) onExit({ code, signal, tail: tail.slice(-40), logFile });
  });
  // Wenn der Launcher geschlossen wird, während das Spiel läuft, Java mit beenden
  if (!launchGame._registered) {
    launchGame._registered = true;
    process.once('exit', () => { try { if (launchGame._activeChild) launchGame._activeChild.kill(); } catch { /* ignore */ } });
  }
  launchGame._activeChild = child;
  child.once('exit', () => { if (launchGame._activeChild === child) launchGame._activeChild = null; });

  await new Promise((resolve, reject) => {
    const onSpawn = () => {
      child.removeListener('error', onError);
      resolve();
    };
    const onError = (err) => {
      child.removeListener('spawn', onSpawn);
      logStream.write(`\n[Lagon] Startfehler: ${err.message}\n`);
      logStream.end();
      reject(new Error('Spiel konnte nicht gestartet werden: ' + err.message));
    };
    child.once('spawn', onSpawn);
    child.once('error', onError);
  });

  return { pid: child.pid, plan, child, logFile, exitedEarly };
}

module.exports = { LAUNCHER_NAME, LAUNCHER_VERSION, resolveMemoryMb, authForProfile, buildLaunchPlan, launchGame, substitute };
