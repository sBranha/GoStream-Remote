'use strict';
/*
 * Pure helpers for update checks (no Electron here, so tests can run them).
 * Every release on GitHub carries the Windows, Mac, Android and Stream Deck files with one
 * version number, so one release updates everything.
 */

const fs = require('fs');
const crypto = require('crypto');

const REPO = 'sBranha/GoStream-Remote';
const LATEST_URL = 'https://api.github.com/repos/' + REPO + '/releases/latest';

/** "v1.4.10" -> [1,4,10]; anything odd -> null */
function parseVersion(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(v || '').trim());
  return m ? [+m[1], +m[2], +m[3]] : null;
}

/** 1 if a is newer than b, -1 if older, 0 if the same (or unreadable) */
function compareVersions(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
  return 0;
}

const PATTERNS = {
  win32: /^GoStream-Remote-Setup-.*\.exe$/i,
  darwin: /^GoStream-Remote-.*\.dmg$/i,
  android: /^GoStream-Remote-Android-.*\.apk$/i,
  streamdeck: /^GoStream-Remote-StreamDeck-.*\.streamDeckPlugin$/i,
};

/** The finished (fully uploaded) file for one platform in a GitHub release, or null. */
function pickAsset(release, platform) {
  const re = PATTERNS[platform];
  if (!re || !release || !Array.isArray(release.assets)) return null;
  const a = release.assets.find((x) => x && re.test(x.name) && (!x.state || x.state === 'uploaded'));
  return a ? { name: a.name, url: a.browser_download_url, size: a.size || 0, sha256: (/^sha256:([0-9a-f]{64})$/i.exec(a.digest || '') || [])[1] || '' } : null;
}

/**
 * Work out what to tell the user. Returns null when there is nothing newer
 * (or the newer release's file for this computer is still being built).
 */
function evaluate(release, current, platform) {
  if (!release || release.draft || release.prerelease) return null;
  const latest = String(release.tag_name || '').replace(/^v/, '');
  if (compareVersions(latest, current) <= 0) return null;
  const asset = pickAsset(release, platform);
  if (!asset) return null;
  return {
    version: latest,
    asset,
    streamdeck: pickAsset(release, 'streamdeck'),
    notes: String(release.body || '').slice(0, 4000),
    page: release.html_url || 'https://github.com/' + REPO + '/releases/latest',
  };
}

/** Is this downloaded file exactly the one GitHub has? A copy can be the right size and still be damaged. */
async function fileIsGood(file, asset) {
  try {
    if (asset.size && fs.statSync(file).size !== asset.size) return false;
    if (!asset.sha256) return true;
    const h = crypto.createHash('sha256');
    for await (const c of fs.createReadStream(file)) h.update(c);
    return h.digest('hex') === asset.sha256.toLowerCase();
  } catch (e) {
    return false;
  }
}

module.exports = { fileIsGood, REPO, LATEST_URL, parseVersion, compareVersions, pickAsset, evaluate };
