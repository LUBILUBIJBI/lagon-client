'use strict';

const { fetchBuffer, sleep } = require('./util');

const DEVICE_CODE_URL = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode';
const TOKEN_URL = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token';
const SCOPE = 'XboxLive.signin offline_access';
const XBL_URL = 'https://user.auth.xboxlive.com/user/authenticate';
const XSTS_URL = 'https://xsts.auth.xboxlive.com/xsts/authorize';
const MC_LOGIN_URL = 'https://api.minecraftservices.com/authentication/login_with_xbox';
const MC_PROFILE_URL = 'https://api.minecraftservices.com/minecraft/profile';

function form(data) {
  return new URLSearchParams(data).toString();
}

function jsonHeaders(extra = {}) {
  return { 'Content-Type': 'application/json', Accept: 'application/json', ...extra };
}

function oauthError(res, fallback) {
  const data = res && res.data ? res.data : {};
  if (data.error === 'invalid_client') {
    return new Error('Die Microsoft Client-ID ist ungültig oder „Allow public client flows“ ist in der Azure-App nicht aktiviert.');
  }
  if (data.error === 'invalid_grant') {
    return new Error('Die Microsoft-Sitzung ist abgelaufen. Bitte melde dich neu an.');
  }
  const detail = data.error_description ? String(data.error_description).split('\r\n')[0] : '';
  return new Error(detail || data.error || fallback);
}

function xstsError(code) {
  const messages = {
    2148916233: 'Dieses Microsoft-Konto hat kein Xbox-Profil. Bitte lege zuerst unter xbox.com ein Profil an.',
    2148916235: 'Xbox Live ist in deiner Region nicht verfügbar.',
    2148916236: 'Dieses Konto benötigt eine erwachsene Bestätigung (Xbox).',
    2148916237: 'Dieses Konto benötigt eine erwachsene Bestätigung (Xbox).',
    2148916238: 'Dieses Konto ist ein Kinderkonto und muss einer Microsoft-Familie hinzugefügt werden.'
  };
  return new Error(messages[code] || `Xbox-Live-Anmeldung fehlgeschlagen (Fehler ${code || 'unbekannt'}).`);
}

async function startDeviceCode(clientId) {
  if (!clientId) {
    throw new Error('Bitte trage zuerst in den Einstellungen deine Microsoft Client-ID ein.');
  }
  const res = await fetchBuffer(DEVICE_CODE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: form({ client_id: clientId, scope: SCOPE })
  });
  if (!res.ok || !res.data || !res.data.device_code) throw oauthError(res, 'Microsoft-Anmeldung konnte nicht gestartet werden.');
  return res.data;
}

async function completeMicrosoftLogin(tokenData, clientId) {
  const msAccess = tokenData.access_token;
  const msRefresh = tokenData.refresh_token;
  if (!msAccess) throw new Error('Microsoft hat kein Zugriffstoken geliefert.');

  const xblRes = await fetchBuffer(XBL_URL, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      Properties: { AuthMethod: 'RPS', SiteName: 'user.auth.xboxlive.com', RpsTicket: `d=${msAccess}` },
      RelyingParty: 'http://auth.xboxlive.com',
      TokenType: 'JWT'
    })
  });
  if (!xblRes.ok || !xblRes.data || !xblRes.data.Token) throw new Error('Xbox-Live-Anmeldung fehlgeschlagen.');
  const xblToken = xblRes.data.Token;

  const xstsRes = await fetchBuffer(XSTS_URL, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      Properties: { SandboxId: 'RETAIL', UserTokens: [xblToken] },
      RelyingParty: 'rp://api.minecraftservices.com/',
      TokenType: 'JWT'
    })
  });
  if (!xstsRes.ok || !xstsRes.data || !xstsRes.data.Token) {
    const xerr = xstsRes.data && xstsRes.data.XErr;
    throw xstsError(xerr);
  }
  const xsts = xstsRes.data;
  const uhs = (xsts.DisplayClaims && xsts.DisplayClaims.xui && xsts.DisplayClaims.xui[0] && xsts.DisplayClaims.xui[0].uhs)
    || (xblRes.data.DisplayClaims && xblRes.data.DisplayClaims.xui && xblRes.data.DisplayClaims.xui[0] && xblRes.data.DisplayClaims.xui[0].uhs);
  if (!uhs) throw new Error('Xbox-Live-Konto konnte nicht ermittelt werden.');

  const mcRes = await fetchBuffer(MC_LOGIN_URL, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ identityToken: `XBL3.0 x=${uhs};${xsts.Token}` })
  });
  if (!mcRes.ok || !mcRes.data || !mcRes.data.access_token) {
    const detail = mcRes.data && (mcRes.data.errorMessage || mcRes.data.error)
      ? ` (${mcRes.data.errorMessage || mcRes.data.error})`
      : '';
    if (mcRes.status === 403 || /invalid app registration/i.test(mcRes.text || '')) {
      throw new Error('Die Azure-App (Client-ID) ist noch nicht für die Minecraft-API freigegeben. Bitte stelle mit deiner Client-ID unter https://aka.ms/mce-reviewappid einen Freigabe-Antrag bei Mojang und warte auf die Bestätigung – danach funktioniert der Login für alle.');
    }
    if (mcRes.status === 401 || mcRes.status === 400) {
      throw new Error(`Minecraft-Login abgelehnt (HTTP ${mcRes.status}${detail}). Prüfe, ob das Microsoft-Konto Minecraft: Java Edition besitzt.`);
    }
    throw new Error(`Minecraft-Anmeldung fehlgeschlagen (HTTP ${mcRes.status}${detail}).`);
  }
  const mcAccess = mcRes.data.access_token;
  const mcExpiresIn = Number(mcRes.data.expires_in) || 86400;

  const profRes = await fetchBuffer(MC_PROFILE_URL, {
    headers: { Authorization: `Bearer ${mcAccess}`, Accept: 'application/json' }
  });
  if (!profRes.ok || !profRes.data || !profRes.data.id) {
    if (profRes.status === 404) {
      throw new Error('Dieses Microsoft-Konto besitzt keinen Minecraft-Java-Account (Java Edition oder Game Pass erforderlich).');
    }
    throw new Error(`Minecraft-Profil konnte nicht geladen werden (HTTP ${profRes.status}).`);
  }

  return {
    type: 'microsoft',
    name: profRes.data.name,
    uuid: profRes.data.id,
    xuid: uhs,
    clientId,
    accessToken: mcAccess,
    accessExpiresAt: Date.now() + mcExpiresIn * 1000,
    refreshToken: msRefresh || null,
    msAccessExpiresAt: Date.now() + (Number(tokenData.expires_in) || 3600) * 1000,
    addedAt: new Date().toISOString()
  };
}

/**
 * Poll the device-code token endpoint until the user finishes signing in.
 * `isCancelled` lets the renderer cancel the waiting modal.
 */
async function waitForMicrosoftLogin({ clientId, deviceCode, interval = 5, expiresIn = 900, isCancelled = () => false }) {
  const deadline = Date.now() + expiresIn * 1000;
  let waitSeconds = Math.max(1, Number(interval) || 5);
  while (Date.now() < deadline) {
    await sleep(waitSeconds * 1000);
    if (isCancelled()) throw new Error('Anmeldung abgebrochen.');
    const res = await fetchBuffer(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: form({
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        client_id: clientId,
        device_code: deviceCode
      })
    });
    const data = res.data || {};
    if (res.ok && data.access_token) {
      return completeMicrosoftLogin(data, clientId);
    }
    if (data.error === 'authorization_pending') continue;
    if (data.error === 'slow_down') { waitSeconds += 5; continue; }
    if (data.error === 'expired_token') throw new Error('Der Anmeldecode ist abgelaufen. Bitte starte die Anmeldung erneut.');
    if (data.error === 'authorization_declined') throw new Error('Die Anmeldung wurde abgelehnt.');
    throw oauthError(res, 'Microsoft-Anmeldung fehlgeschlagen.');
  }
  throw new Error('Der Anmeldecode ist abgelaufen. Bitte starte die Anmeldung erneut.');
}

async function refreshMicrosoftProfile(profile) {
  if (!profile || profile.type !== 'microsoft') throw new Error('Kein Microsoft-Profil vorhanden.');
  if (!profile.refreshToken) throw new Error('Microsoft-Sitzung abgelaufen. Bitte melde dich neu an.');
  const res = await fetchBuffer(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: form({
      grant_type: 'refresh_token',
      client_id: profile.clientId,
      refresh_token: profile.refreshToken,
      scope: SCOPE
    })
  });
  if (!res.ok || !res.data || !res.data.access_token) throw oauthError(res, 'Microsoft-Sitzung konnte nicht erneuert werden.');
  return completeMicrosoftLogin({
    ...res.data,
    refresh_token: res.data.refresh_token || profile.refreshToken
  }, profile.clientId);
}

async function ensureFreshProfile(profile, force = false) {
  if (!profile || profile.type !== 'microsoft') return profile;
  const stillValid = !force && profile.accessToken && profile.accessExpiresAt && Date.now() < profile.accessExpiresAt - 5 * 60 * 1000;
  if (stillValid) return profile;
  return refreshMicrosoftProfile(profile);
}

module.exports = {
  startDeviceCode,
  waitForMicrosoftLogin,
  refreshMicrosoftProfile,
  ensureFreshProfile
};
