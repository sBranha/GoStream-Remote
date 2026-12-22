'use strict';
/*
 * Finds the newest Stage Designer. Its installers are releases tagged stage-designer-v<version> in the public
 * GoStream-Remote repo (GoStream Remote's own releases are tagged v<version>, so the two never mix).
 */
const API = 'https://api.github.com/repos/sBranha/GoStream-Remote/releases?per_page=100';
const FILES = { win32: /^Stage-Designer-Setup-.*\.exe$/, darwin: /^Stage-Designer-.*\.dmg$/ };
function parse(v) { const m = /^(?:stage-designer-)?v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '').trim()); return m ? [+m[1], +m[2], +m[3]] : null; }
function newer(a, b) { const x = parse(a), y = parse(b); if (!x || !y) return false; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; }
/** The newest release with a finished file for this computer, or null when there is nothing newer. */
function pick(releases, current, platform) {
  let best = null;
  (Array.isArray(releases) ? releases : []).forEach((r) => {
    if (!r || r.draft || r.prerelease || !/^stage-designer-v\d/.test(r.tag_name || '')) return;
    const v = r.tag_name.replace('stage-designer-v', ''), re = FILES[platform];
    const a = re && (r.assets || []).find((x) => re.test(x.name) && x.state === 'uploaded');
    if (!a || !newer(v, current) || (best && !newer(v, best.version))) return;
    const sha = /^sha256:([0-9a-f]{64})$/i.exec(a.digest || '');
    best = { version: v, name: a.name, url: a.browser_download_url, size: a.size, sha256: sha ? sha[1].toLowerCase() : '', notes: String(r.body || '').slice(0, 2000) };
  });
  return best;
}
module.exports = { API, parse, newer, pick };
