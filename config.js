'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/** सानो .env लोडर — पहिल्यै सेट गरिएका environment variable लाई ओभरराइट गर्दैन। */
function loadEnvFile(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return;
  }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
    if (!(key in process.env)) process.env[key] = value;
  }
}

function list(value, fallback = []) {
  if (!value) return fallback;
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function loadConfig() {
  loadEnvFile(path.join(__dirname, '.env'));
  const env = process.env;

  const maxPeers = Math.min(Math.max(parseInt(env.MAX_PEERS, 10) || 6, 2), 8);

  return {
    port: parseInt(env.PORT, 10) || 3000,
    host: env.HOST || '0.0.0.0',
    maxPeers,
    ringTimeoutMs: (parseInt(env.RING_TIMEOUT_SECONDS, 10) || 45) * 1000,
    // फ्ल्याट संस्करण: सबै फाइल एउटै फोल्डरमा, त्यसैले ब्राउजरलाई यी फाइल मात्र दिइन्छ
    publicDir: __dirname,
    publicFiles: ["i18n.js", "icons.js", "index.html", "main.js", "manifest.webmanifest", "media.js", "meethub-favicon.png", "meethub-icon-192.png", "meethub-icon-512.png", "meethub-icon-maskable-512.png", "meethub-logo-full.png", "meethub-logo.png", "meethub.css", "peer.js", "recorder.js", "ringtone.js", "ui.js"],
    allowedOrigins: list(env.ALLOWED_ORIGINS),
    tls: env.SSL_KEY && env.SSL_CERT ? { keyFile: env.SSL_KEY, certFile: env.SSL_CERT } : null,
    stunUrls: list(env.STUN_URLS, ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302']),
    turn: {
      urls: list(env.TURN_URLS),
      username: env.TURN_USERNAME || '',
      credential: env.TURN_CREDENTIAL || '',
      secret: env.TURN_SECRET || '', // coturn `use-auth-secret` को लागि
    },
    // Metered.ca (निःशुल्क TURN): API key सर्भरमै रहन्छ, ब्राउजरमा जाँदैन
    metered: {
      domain: (env.METERED_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/.*$/, ''),
      apiKey: env.METERED_API_KEY || '',
    },
  };
}

/** ब्राउजरलाई दिइने ICE सर्भर सूची (STUN + वैकल्पिक TURN) */
function buildIceServers(config, now = Date.now()) {
  const servers = [{ urls: config.stunUrls }];
  const { urls, username, credential, secret } = config.turn;

  if (urls.length && secret) {
    // समय-सीमित अस्थायी क्रेडेन्सियल (coturn REST API शैली)
    const expires = Math.floor(now / 1000) + 24 * 3600;
    const user = `${expires}:call`;
    const pass = crypto.createHmac('sha1', secret).update(user).digest('base64');
    servers.push({ urls, username: user, credential: pass });
  } else if (urls.length && username && credential) {
    servers.push({ urls, username, credential });
  }
  return servers;
}

const METERED_TTL_MS = 30 * 60 * 1000;
let meteredCache = { at: -Infinity, servers: [] };

/**
 * पूरा ICE सूची: STUN + (वैकल्पिक) TURN + (वैकल्पिक) Metered बाट ल्याइएको TURN।
 * Metered असफल भए पनि कल चल्छ (केवल STUN सहित), र नतिजा ३० मिनेट cache हुन्छ।
 */
async function getIceServers(config, { fetchImpl = globalThis.fetch, now = Date.now() } = {}) {
  const servers = buildIceServers(config, now);
  const { domain, apiKey } = config.metered || {};
  if (!domain || !apiKey || !fetchImpl) return servers;

  if (now - meteredCache.at > METERED_TTL_MS) {
    try {
      const url = `https://${domain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(apiKey)}`;
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (Array.isArray(data)) meteredCache = { at: now, servers: data };
    } catch (err) {
      console.error('Metered TURN क्रेडेन्सियल ल्याउन सकिएन:', err.message);
    }
  }
  return servers.concat(meteredCache.servers);
}

function resetMeteredCache() {
  meteredCache = { at: -Infinity, servers: [] };
}

module.exports = { loadConfig, buildIceServers, getIceServers, resetMeteredCache };
