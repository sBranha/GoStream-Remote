'use strict';
/*
 * Booth-computer side of GoStream Remote. Plain Node, no dependencies, so it can be tested
 * without Electron.
 *  - talks to the GoStream switcher (one shared TCP connection) and the PTZ cameras
 *  - serves the control screen to this computer, other computers and phones
 *  - keeps shared settings (saved layouts, cameras, source names) in one file, so every
 *    screen sees the same ones
 *
 * HTTP API (POSTs need the header X-GSR: 1, plus X-PIN when a PIN is set):
 *   GET  /api/info    -> { app, name, version, pinRequired }
 *   GET  /api/check   -> 200 if the PIN is right
 *   GET  /api/events  -> Server-Sent Events: status, found, scan, store, gsp
 *   POST /api/cmd     -> { type: 'gsp' | 'connect' | 'disconnect' | 'scan' | 'visca' | 'camhttp' | 'store'
 *                           | 'layoutSave' | 'layoutImport' | 'layoutDelete' | 'layoutsOpen', ... }
 *                           | 'recScan' | 'recQueue' | 'recCancel' | 'recRetry' | 'recClear' | 'recSettings'
 *                           | 'recPickFolder' | 'recOpenFolder', ... }
 *   GET  /api/state   -> { connected, switcher, program, preview, recording, streaming } (simple tally, e.g. for Companion)
 *  Saved Multi Source layouts are files in the layouts folder; their list is shared as store key gsr-mspresets.
 *  Recording Manager (event 'rec'): FTP runs here on the booth computer only; FTP passwords never leave it.
 */
const http = require('http');
const https = require('https');
const os = require('os');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Switcher } = require('./switcher');
const finder = require('./finder');
const cameras = require('./cameras');
const { createCamVideo } = require('./camvideo');
const { createPersons, packPeople } = require('./persons');
const gsp = require('./gsp');
const { createLayouts } = require('./layouts');
const { createRecordings } = require('./recordings');
const { createPeople } = require('./people');
const { createGraphics } = require('./graphics');
const gfxzip = require('./gfxzip');
const { createStills } = require('./stills');
const { createStillTransfer } = require('./stilltransfer');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.txt': 'text/plain; charset=utf-8',
};
const STORE_KEY = /^[a-zA-Z0-9_.:-]{1,80}$/;

// US state abbreviations, so "Albertville AL" works as well as "Albertville, Alabama"
const US_STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', DC: 'District of Columbia' };

// Open-Meteo's search only matches the town's own name, so "Albertville Alabama" finds nothing.
// Search the town part, then keep the results whose state / county / country matches the rest.
async function geocode(fetch, q) {
  const get = async (name, count) => {
    const j = JSON.parse(await fetch('https://geocoding-api.open-meteo.com/v1/search?count=' + count + '&name=' + encodeURIComponent(name)));
    return j.results || [];
  };
  const out = (list) => list.slice(0, 8).map((r) => ({ name: [r.name, r.admin1, r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude }));
  const first = await get(q, 8);
  if (first.length) return out(first);
  const words = q.replace(/,/g, ' , ').split(/\s+/).filter(Boolean);
  const comma = words.indexOf(',');
  const splits = [];
  if (comma > 0) splits.push([words.slice(0, comma).join(' '), words.slice(comma + 1).filter((w) => w !== ',').join(' ')]);
  const plain = words.filter((w) => w !== ',');
  for (let k = plain.length - 1; k >= 1 && splits.length < 3; k--) splits.push([plain.slice(0, k).join(' '), plain.slice(k).join(' ')]);
  for (const [town, rest] of splits) {
    if (!town || !rest) continue;
    let hint = rest.toLowerCase().replace(/\./g, '');
    if (US_STATES[hint.toUpperCase()]) hint = US_STATES[hint.toUpperCase()].toLowerCase();
    if (hint === 'usa' || hint === 'us' || hint === 'united states of america') hint = 'united states';
    const list = await get(town, 50);
    const hit = list.filter((r) => [r.admin1, r.admin2, r.admin3, r.country, r.country_code].some((v) => v && String(v).toLowerCase().startsWith(hint)));
    if (hit.length) return out(hit);
  }
  return [];
}

function createHost(opts) {
  const uiDir = path.resolve(opts.uiDir);
  const switcher = opts.switcher || new Switcher();
  const find = opts.find || finder.findSwitchers;
  const clients = new Set();
  let camVideo = null; // live camera video readers (Follow a person)
  let persons = null; // the person finder (Follow a person, 1.8.22)
  const failedPins = new Map();
  let found = [];
  let scanning = false;
  let store = {};

  // ---------- shared settings file ----------
  function loadStore() {
    if (!opts.storeFile) return;
    try {
      store = JSON.parse(fs.readFileSync(opts.storeFile, 'utf8')) || {};
    } catch (e) {
      store = {};
    }
  }
  let saveTimer = null;
  function saveStore() {
    if (!opts.storeFile) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        fs.mkdirSync(path.dirname(opts.storeFile), { recursive: true });
        fs.writeFileSync(opts.storeFile, JSON.stringify(store, null, 1));
      } catch (e) {
        console.error('Could not save shared settings', e);
      }
    }, 300);
  }
  loadStore();

  // ---------- Multi Source layouts folder ----------
  let layouts = null;
  function publishLayouts(list) {
    store['gsr-mspresets'] = list;
    store['gsr-layoutsdir'] = opts.layoutsDir;
    broadcast('store', { key: 'gsr-mspresets', value: list });
    broadcast('store', { key: 'gsr-layoutsdir', value: opts.layoutsDir });
  }
  if (opts.layoutsDir) {
    layouts = createLayouts({
      dir: opts.layoutsDir,
      onChange: publishLayouts,
      // first run with a folder: move the layouts saved before into it, one file each
      migrate: () =>
        (Array.isArray(store['gsr-mspresets']) ? store['gsr-mspresets'] : [])
          .filter((p) => p && p.name && Array.isArray(p.wins) && !p.file)
          .map((p) => ({
            name: p.name,
            text: JSON.stringify(
              {
                app: 'gostream-remote',
                type: 'multisource-layouts',
                version: 1,
                yAxis: 'down',
                layouts: [
                  {
                    name: p.name,
                    windows: p.wins.map((w) => ({
                      enabled: !!w.on,
                      source: srcIdOfIndex(w.src),
                      size: w.size, x: w.x, y: -w.y || 0,
                      cropLeft: (w.crop || {}).l || 0, cropRight: (w.crop || {}).r || 0, cropTop: (w.crop || {}).t || 0, cropBottom: (w.crop || {}).b || 0,
                      cornerRadius: w.radius || 0, borderWidth: w.bw || 0, borderHue: w.bh || 0, borderSaturation: w.bs || 0, borderBrightness: w.bb === undefined ? 100 : w.bb,
                    })),
                  },
                ],
              },
              null,
              2
            ),
          })),
    });
  }
  function srcIdOfIndex(i) {
    const m = switcher.snapshot().find((x) => x.id === 'multiSourceWindowSourceList');
    const ids = m && Array.isArray(m.value) ? m.value.filter((x) => typeof x === 'number') : [];
    return ids[i] !== undefined ? ids[i] : i;
  }

  // ---------- events to every screen ----------
  function broadcast(event, data) {
    const msg = 'event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n';
    clients.forEach((res) => {
      // A screen that stopped reading (e.g. a phone that went to sleep) must not fill this computer's memory:
      // drop it when too much is waiting; it reconnects by itself when it wakes up.
      if (res.writableLength > 2 * 1024 * 1024) {
        clients.delete(res);
        res.destroy();
        return;
      }
      res.write(msg);
    });
  }
  switcher.on('message', (m) => {
    broadcast('gsp', m);
    // graphics that follow the switcher: hide on fade to black, a name when a camera goes live
    if (graphics && m && Array.isArray(m.value)) {
      if (m.id === 'ftbStatus') graphics.switcherEvent({ type: 'ftb', on: Number(m.value[0]) !== 0 });
      if (m.id === 'pgmIndex') graphics.switcherEvent({ type: 'program', input: Number(m.value[0]) });
    }
  });
  switcher.on('status', (s) => {
    broadcast('status', s);
    if (opts.onStatus) opts.onStatus(s);
    if (s.connected && s.ip) {
      store.lastSwitcher = { ip: s.ip, port: s.port, name: s.name };
      saveStore();
    }
  });

  // ---------- recordings on the switcher's SD card / SSD (FTP, read-only) ----------
  function cached(id) {
    return switcher.snapshot().filter((m) => m.id === id);
  }
  /** Is the switcher at this address recording or streaming right now? (only known when we're connected to it) */
  function switcherBusy(ip) {
    const st = switcher.status();
    if (!st.connected || st.ip !== ip) return { unknown: true };
    const rec = cached('recordStatus').some((m) => Array.isArray(m.value) && Number(m.value[0]) > 0);
    if (rec) return { busy: true, why: 'The switcher is recording.' };
    const live = cached('liveStreamOutputStatus').some((m) => Array.isArray(m.value) && [1, 2].includes(Number(m.value[1])));
    if (live) return { busy: true, why: 'The switcher is streaming live.' };
    return { busy: false };
  }
  const recordings = opts.recSettingsFile
    ? createRecordings({ settingsFile: opts.recSettingsFile, defaultDest: opts.downloadsDir || '', broadcast: (e, d) => broadcast(e, d), switcherBusy, makeClient: opts.makeFtpClient })
    : null;

  // Stills: add pictures to the switcher's picture folder (FTP, new files only)
  // Stills kept inside the switcher: read and stored over the control connection (as OSEE's software does)
  const stillX = createStillTransfer({ switcher });
  const stills = recordings ? createStills({ login: () => recordings.login(), makeClient: opts.makeStillsClient }) : null;

  // Graphics (lower thirds, clock, countdowns, logos, full-screen pages) for the switcher's web page input.
  // Screens get 'gfx' events with the rest; the graphics page itself listens on /api/gfx-events (no PIN: it only shows).
  const gfxClients = new Map(); // response -> which page ('main' | 'second')
  /** A web page or feed over HTTPS (Google Sheet as CSV, weather): text, at most 2 MB, 10 s */
  function fetchText(u, depth = 0) {
    return new Promise((resolve, reject) => {
      if (!/^https:\/\//.test(u)) return reject(new Error('https only'));
      const r = https.get(u, { timeout: 10000, headers: { 'User-Agent': 'GoStream-Remote' } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && depth < 4) {
          res.resume();
          return resolve(fetchText(new URL(res.headers.location, u).toString(), depth + 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error('HTTP ' + res.statusCode));
        }
        let size = 0;
        const parts = [];
        res.on('data', (c) => {
          size += c.length;
          if (size > 2 * 1024 * 1024) return r.destroy();
          parts.push(c);
        });
        res.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
      });
      r.on('timeout', () => r.destroy(new Error('timeout')));
      r.on('error', reject);
    });
  }
  let gfxReportAt = 0;
  const gfxCount = () => {
    const c = { main: 0, second: 0 };
    gfxClients.forEach((out) => (c[out] = (c[out] || 0) + 1));
    return c;
  };
  const graphics = opts.graphicsFile
    ? createGraphics({
        file: opts.graphicsFile,
        dir: opts.graphicsDir,
        fetchText: opts.gfxFetch === undefined ? fetchText : opts.gfxFetch,
        clients: gfxCount,
        broadcast: (e, d) => {
          broadcast(e, d);
          if (!gfxClients.size) return;
          // graphics pages need no PIN, so they only get what they draw (no file paths, comments, shows…)
          const msg = 'event: gfx\ndata: ' + JSON.stringify(graphics.renderView()) + '\n\n';
          gfxClients.forEach((out, r) => {
            if (r.writableLength > 2 * 1024 * 1024) {
              gfxClients.delete(r);
              r.destroy();
            } else r.write(msg);
          });
        },
      })
    : null;
  // People: each person's own preset, with PINs only the admin sets (event 'people')
  const people = opts.peopleFile ? createPeople({ file: opts.peopleFile, broadcast: (e, d) => broadcast(e, d) }) : null;

  /** Simple state for tally lights and other tools (Companion, scripts). */
  function simpleState() {
    const st = switcher.status();
    const one = (id) => {
      const m = cached(id)[0];
      return m && Array.isArray(m.value) ? m.value[0] : null;
    };
    return {
      connected: st.connected,
      switcher: { ip: st.ip, name: st.name },
      program: one('pgmIndex'),
      preview: one('pvwIndex'),
      recording: cached('recordStatus').some((m) => Array.isArray(m.value) && Number(m.value[0]) > 0),
      streaming: cached('liveStreamOutputStatus').some((m) => Array.isArray(m.value) && [1, 2].includes(Number(m.value[1]))),
    };
  }

  async function scan() {
    if (scanning) return;
    scanning = true;
    broadcast('scan', { scanning: true });
    try {
      found = await find(
        (list) => {
          found = list;
          broadcast('found', found);
        },
        { onProgress: (done, total) => broadcast('scan', { scanning: true, done, total }) }
      );
      broadcast('found', found);
    } catch (e) {
      console.error('Switcher search failed', e);
    }
    scanning = false;
    broadcast('scan', { scanning: false });
  }

  // ---------- multiview video ----------
  // The booth computer's own window reads the USB capture device (the switcher's multiview HDMI output)
  // and posts JPEG frames here; phones and other computers watch them as a motion-JPEG stream.
  const videoClients = new Set();
  let lastFrame = null;
  let lastFrameAt = 0;
  let videoLive = false;
  let producer = null; // { src, at } the window currently sending frames
  // Program only (the PGM box cut out of the full-size capture by the booth window), for view-only screens
  const pgmClients = new Set();
  let pgmFrame = null;
  let pgmFrameAt = 0;
  // Its sound: the switcher's program audio from the capture device, 24 kHz mono 16-bit PCM, passed straight through
  const pgmAudioClients = new Set();
  let pgmAudioAt = 0;
  const isLoopback = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '');
  const videoStatus = () => ({ live: videoLive, viewers: videoClients.size });
  function videoChanged() {
    broadcast('video', videoStatus());
  }
  function writeFrame(res, buf) {
    // Skip frames for slow viewers instead of letting memory build up
    if (res.writableLength > 1024 * 1024) return;
    res.write('--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ' + buf.length + '\r\n\r\n');
    res.write(buf);
    res.write('\r\n');
  }
  function pushFrame(buf) {
    lastFrame = buf;
    lastFrameAt = Date.now();
    if (!videoLive) {
      videoLive = true;
      videoChanged();
    }
    videoClients.forEach((res) => writeFrame(res, buf));
  }
  const videoWatch = setInterval(() => {
    if (videoLive && Date.now() - lastFrameAt > 4000) {
      videoLive = false;
      lastFrame = null;
      videoChanged();
    }
  }, 1000);
  if (videoWatch.unref) videoWatch.unref();

  // ---------- http ----------
  function isLocal(req) {
    const ip = req.socket.remoteAddress || '';
    return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  }
  function pinOk(req, url) {
    const pin = opts.getPin ? String(opts.getPin() || '') : '';
    if (!pin) return true;
    const ip = req.socket.remoteAddress || '';
    if (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1') return true; // the booth computer itself
    const f = failedPins.get(ip);
    if (f && f.until > Date.now()) return false;
    const given = String(req.headers['x-pin'] || url.searchParams.get('pin') || '');
    if (given === pin) {
      failedPins.delete(ip);
      return true;
    }
    const count = (f ? f.count : 0) + 1;
    failedPins.set(ip, { count, until: count >= 5 ? Date.now() + 30000 : 0 });
    return false;
  }

  function send(res, status, body, type) {
    res.writeHead(status, {
      'Content-Type': type || 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  }

  function serveFile(res, rel) {
    const file = path.resolve(uiDir, '.' + path.sep + rel);
    if (!file.startsWith(uiDir + path.sep)) return send(res, 404, { error: 'not found' });
    const type = TYPES[path.extname(file).toLowerCase()];
    if (!type) return send(res, 404, { error: 'not found' });
    if (/\.(ttf|otf)$/i.test(file))
      return fs.readFile(file, (err, data) => {
        if (err) return send(res, 404, { error: 'not found' });
        res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'public, max-age=604800' });
        res.end(data);
      });
    fs.readFile(file, (err, data) => (err ? send(res, 404, { error: 'not found' }) : send(res, 200, data, type)));
  }

  async function runCommand(cmd, local, who) {
    if (/^rec[A-Z]/.test(cmd.type)) return recCommand(cmd, local);
    if (cmd.type === 'stillsLocate') {
      if (!stills) return { ok: false, error: 'Pictures can only be added from the booth computer.' };
      const ip = String(cmd.ip || switcher.status().ip || '').trim();
      if (!/^[a-zA-Z0-9.\-:]{1,100}$/.test(ip)) return { ok: false, error: 'Connect to a switcher first.' };
      try {
        return await stills.locate(ip);
      } catch (e) {
        return { ok: false, error: e.message || String(e) };
      }
    }
    if (cmd.type === 'gfx') {
      if (!graphics) return { ok: false, error: 'Graphics are kept on the booth computer.' };
      if (cmd.op === 'geocode') {
        // a town name -> places to pick from (Open-Meteo, no key)
        const q = String(cmd.q || '').trim().slice(0, 80);
        if (!q) return { ok: false, error: 'Type a town or city.' };
        try {
          return { ok: true, places: await geocode(opts.gfxFetch || fetchText, q) };
        } catch (e) {
          return { ok: false, error: 'Could not look that up (is this computer on the internet?).' };
        }
      }
      // the ProPresenter computer's address is seen and changed only on the booth computer, like the other addresses
      if ((cmd.op === 'ppGet' || cmd.op === 'ppSet') && !local) return { ok: false, error: 'Set up ProPresenter on the booth computer itself.' };
      if (cmd.op === 'missing') return { ok: true, ids: graphics.missing() };
      if (cmd.op === 'pickLocal') {
        // only the booth computer's own screen can browse its files
        if (!local || !opts.pickFiles) return { ok: false, error: 'Browse for files on the booth computer itself, or upload the file here.' };
        const paths = await opts.pickFiles(String(cmd.kind || ''));
        const added = paths.map((fp) => graphics.addLink(fp));
        const bad = added.find((a) => !a.ok);
        return { ok: added.some((a) => a.ok) || !paths.length, files: added.filter((a) => a.ok), error: bad && !added.some((a) => a.ok) ? bad.error : undefined, canceled: !paths.length };
      }
      if (cmd.op === 'autoNamesReset') {
        graphics.resetAutoNames();
        return { ok: true };
      }
      return graphics.command(cmd);
    }
    if (cmd.type === 'people') return people ? people.command(cmd, who || 'local') : { ok: false, error: 'Presets are kept on the booth computer.' };
    switch (cmd.type) {
      case 'gsp': {
        if (typeof cmd.id !== 'string' || !/^[A-Za-z0-9_]{1,60}$/.test(cmd.id)) return { ok: false, error: 'bad id' };
        const t = cmd.t === 'get' ? 'get' : 'set';
        if (cmd.value !== undefined && !Array.isArray(cmd.value)) return { ok: false, error: 'bad value' };
        return { ok: switcher.send(cmd.id, t, cmd.value) };
      }
      case 'connect': {
        const ip = String(cmd.ip || '').trim();
        if (!/^[a-zA-Z0-9.\-]{1,100}$/.test(ip)) return { ok: false, error: 'That address does not look right.' };
        switcher.connect(ip, Number(cmd.port) || gsp.DEFAULT_PORT, String(cmd.name || '').slice(0, 60));
        return { ok: true };
      }
      case 'disconnect':
        switcher.disconnect();
        if (store.lastSwitcher) {
          delete store.lastSwitcher;
          saveStore();
        }
        return { ok: true };
      case 'scan':
        scan();
        return { ok: true };
      case 'visca': {
        const err = cameras.sendVisca(String(cmd.ip || ''), cmd.port, cmd.proto === 'tcp' ? 'tcp' : 'udp', cmd.bytes);
        return err ? { ok: false, error: err } : { ok: true };
      }
      case 'viscaReplies':
        return { ok: true, replies: cameras.viscaReplies(cmd.ip, cmd.since) };
      case 'camhttp':
        return cameras.cameraHttp(String(cmd.ip || ''), String(cmd.path || ''));
      case 'store': {
        if (!STORE_KEY.test(String(cmd.key || ''))) return { ok: false, error: 'bad key' };
        if (cmd.value === null || cmd.value === undefined) delete store[cmd.key];
        else store[cmd.key] = cmd.value;
        saveStore();
        broadcast('store', { key: cmd.key, value: cmd.value === undefined ? null : cmd.value });
        return { ok: true };
      }
      case 'layoutSave':
      case 'layoutImport':
      case 'layoutDelete':
      case 'layoutsOpen': {
        if (!layouts) return { ok: false, error: 'no layouts folder' };
        try {
          if (cmd.type === 'layoutSave') return { ok: true, file: layouts.saveLayout(String(cmd.name || '').slice(0, 60), String(cmd.text || '')) };
          if (cmd.type === 'layoutImport') return { ok: true, ...layouts.importFile(String(cmd.fileName || 'Layout').slice(0, 120), String(cmd.text || '')) };
          if (cmd.type === 'layoutDelete') {
            layouts.deleteFile(String(cmd.file || ''));
            return { ok: true };
          }
          if (opts.openFolder) opts.openFolder(layouts.dir);
          return { ok: !!opts.openFolder };
        } catch (e) {
          return { ok: false, error: e.message };
        }
      }
      default:
        return { ok: false, error: 'unknown command' };
    }
  }

  async function recCommand(cmd, local) {
    if (!recordings) return { ok: false, error: 'Recordings are only available on the booth computer.' };
    switch (cmd.type) {
      case 'recScan': {
        const ip = String(cmd.ip || switcher.status().ip || '').trim();
        if (!ip) return { ok: false, error: 'Connect to a switcher first, or type its address.' };
        if (!/^[a-zA-Z0-9.\-:]{1,100}$/.test(ip)) return { ok: false, error: 'That address does not look right.' };
        recordings.scan(ip);
        return { ok: true, ip };
      }
      case 'recQueue':
        return recordings.queue({ ip: cmd.ip, files: cmd.files, dirs: cmd.dirs, confirmIdle: !!cmd.confirmIdle, switcherName: cmd.switcherName || switcher.status().name });
      case 'recBrowse': {
        const ip = String(cmd.ip || switcher.status().ip || '').trim();
        if (!ip) return { ok: false, error: 'Connect to a switcher first, or type its address.' };
        return recordings.browse(ip, cmd.dir || '/');
      }
      case 'recCancel':
        return recordings.cancel(cmd.id);
      case 'recRetry':
        return recordings.retry(cmd.id, !!cmd.confirmIdle);
      case 'recClear':
        return recordings.clearFinished();
      case 'recState':
        return { ok: true, state: recordings.state() };
      case 'recSettings': {
        // The download folder and FTP login are booth-computer settings
        if (!local && (cmd.dest !== undefined || cmd.user !== undefined || cmd.pass !== undefined || cmd.port !== undefined)) return { ok: false, error: 'Change this on the booth computer.' };
        return recordings.setSettings(cmd);
      }
      case 'recPickFolder': {
        if (!local || !opts.pickFolder) return { ok: false, error: 'Pick the folder on the booth computer.' };
        const dir = await opts.pickFolder(recordings.dest);
        if (!dir) return { ok: false };
        return recordings.setSettings({ dest: dir });
      }
      case 'recOpenFolder': {
        if (!local || !opts.openFolder) return { ok: false, error: 'Open the folder on the booth computer.' };
        if (!recordings.dest) return { ok: false, error: 'No download folder yet.' };
        fs.mkdirSync(recordings.dest, { recursive: true });
        opts.openFolder(recordings.dest);
        return { ok: true };
      }
      default:
        return { ok: false, error: 'unknown command' };
    }
  }

  const server = http.createServer((req, res) => {
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch (e) {
      return send(res, 400, { error: 'bad request' });
    }
    const p = url.pathname;

    if (req.method === 'GET' && p === '/api/info') {
      return send(res, 200, {
        app: 'gostream-remote',
        name: opts.getName ? opts.getName() : 'GoStream Remote',
        version: opts.version || '',
        pinRequired: !!(opts.getPin && opts.getPin()),
        // The booth computer's own addresses go only to the booth computer itself (1.8.26), never to
        // phones on the Wi-Fi: they don't need them, and nobody who joins the Wi-Fi can read them.
        addresses: isLocal(req) && opts.getAddresses ? opts.getAddresses() : [],
        port: server.address() ? server.address().port : 0,
      });
    }
    if (req.method === 'GET' && p === '/api/state') {
      if (!pinOk(req, url)) return send(res, 401, { error: 'wrong PIN' });
      return send(res, 200, simpleState());
    }
    if (req.method === 'GET' && p === '/api/check') {
      return pinOk(req, url) ? send(res, 200, { ok: true }) : send(res, 401, { error: 'wrong PIN' });
    }
    if (req.method === 'GET' && p === '/api/events') {
      if (!pinOk(req, url)) return send(res, 401, { error: 'wrong PIN' });
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write('retry: 2000\n\n');
      res.write('event: store\ndata: ' + JSON.stringify({ all: store }) + '\n\n');
      res.write('event: found\ndata: ' + JSON.stringify(found) + '\n\n');
      res.write('event: scan\ndata: ' + JSON.stringify({ scanning }) + '\n\n');
      res.write('event: status\ndata: ' + JSON.stringify(switcher.status()) + '\n\n');
      res.write('event: video\ndata: ' + JSON.stringify(videoStatus()) + '\n\n');
      if (recordings) res.write('event: rec\ndata: ' + JSON.stringify(recordings.state()) + '\n\n');
      if (people) res.write('event: people\ndata: ' + JSON.stringify(people.view()) + '\n\n');
      if (graphics) res.write('event: gfx\ndata: ' + JSON.stringify(graphics.view()) + '\n\n');
      switcher.snapshot().forEach((m) => res.write('event: gsp\ndata: ' + JSON.stringify(m) + '\n\n'));
      clients.add(res);
      const ping = setInterval(() => res.write(': ping\n\n'), 15000);
      req.on('close', () => {
        clearInterval(ping);
        clients.delete(res);
      });
      return;
    }
    if (req.method === 'GET' && p === '/api/video') {
      if (!pinOk(req, url)) return send(res, 401, { error: 'wrong PIN' });
      res.writeHead(200, {
        'Content-Type': 'multipart/x-mixed-replace; boundary=frame',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
        'X-Content-Type-Options': 'nosniff',
      });
      videoClients.add(res);
      if (lastFrame && Date.now() - lastFrameAt < 4000) writeFrame(res, lastFrame);
      videoChanged();
      req.on('close', () => {
        videoClients.delete(res);
        videoChanged();
      });
      return;
    }
    // View-only Program picture (no controls), e.g. for the officer's phone on the church Wi-Fi
    if (req.method === 'GET' && p === '/api/program.mjpg') {
      res.writeHead(200, {
        'Content-Type': 'multipart/x-mixed-replace; boundary=frame',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
        'X-Content-Type-Options': 'nosniff',
      });
      pgmClients.add(res);
      if (pgmFrame && Date.now() - pgmFrameAt < 4000) writeFrame(res, pgmFrame);
      videoChanged();
      req.on('close', () => {
        pgmClients.delete(res);
        videoChanged();
      });
      return;
    }
    if (req.method === 'GET' && p === '/api/program-audio') {
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Audio-Format': 's16le;rate=24000;channels=1' });
      pgmAudioClients.add(res);
      req.on('close', () => pgmAudioClients.delete(res));
      return;
    }
    if (req.method === 'POST' && p === '/api/pgm-audio') {
      // Only the booth computer's own window sends the sound
      if (!isLoopback(req) || req.headers['x-gsr'] !== '1') return send(res, 403, { error: 'forbidden' });
      const parts = [];
      let size = 0;
      req.on('data', (c) => {
        size += c.length;
        if (size > 512 * 1024) return req.destroy();
        parts.push(c);
      });
      req.on('end', () => {
        const buf = Buffer.concat(parts);
        if (buf.length >= 2 && buf.length % 2 === 0) {
          pgmAudioAt = Date.now();
          // a listener that can't keep up skips sound rather than building up delay
          pgmAudioClients.forEach((r) => {
            if (r.writableLength < 96 * 1024) r.write(buf);
          });
        }
        send(res, 200, { ok: true, pgmListeners: pgmAudioClients.size });
      });
      return;
    }
    if (req.method === 'GET' && p === '/api/program-state') {
      return send(res, 200, { live: !!pgmFrame && Date.now() - pgmFrameAt < 4000, sound: Date.now() - pgmAudioAt < 4000, switcher: switcher.status().connected });
    }
    if (req.method === 'POST' && p === '/api/frame') {
      // Only the booth computer's own window may send video
      if (!isLoopback(req) || req.headers['x-gsr'] !== '1') return send(res, 403, { error: 'forbidden' });
      const parts = [];
      let size = 0;
      req.on('data', (c) => {
        size += c.length;
        if (size > 3 * 1024 * 1024) return req.destroy();
        parts.push(c);
      });
      req.on('end', () => {
        const buf = Buffer.concat(parts);
        // One sender at a time: if Chrome and the app both capture on this computer, the first one keeps sending
        const src = String(req.headers['x-gsr-src'] || 'default').slice(0, 40);
        // An empty post means "I stopped sending" (e.g. the Multiview was popped out to its own window)
        if (!buf.length) {
          if (producer && producer.src === src) producer = null;
          return send(res, 200, { ok: true, released: true });
        }
        if (String(req.headers['x-gsr-kind'] || '') === 'pgm') {
          if (producer && producer.src !== src && Date.now() - producer.at < 3000) return send(res, 200, { ok: false, other: true });
          if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
            pgmFrame = buf;
            pgmFrameAt = Date.now();
            pgmClients.forEach((r) => writeFrame(r, buf));
          }
          return send(res, 200, { ok: true, viewers: videoClients.size, pgmViewers: pgmClients.size, pgmListeners: pgmAudioClients.size });
        }
        if (producer && producer.src !== src && Date.now() - producer.at < 3000) return send(res, 200, { ok: false, other: true, viewers: videoClients.size, pgmViewers: pgmClients.size, pgmListeners: pgmAudioClients.size });
        if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
          producer = { src, at: Date.now() };
          pushFrame(buf);
        }
        send(res, 200, { ok: true, viewers: videoClients.size, pgmViewers: pgmClients.size, pgmListeners: pgmAudioClients.size });
      });
      return;
    }
    if (req.method === 'GET' && p === '/api/camsnap') {
      // A still picture from a PTZ camera, for following a person (local cameras only)
      if (!pinOk(req, url)) return send(res, 401, { error: 'wrong PIN' });
      const q = (k) => String(url.searchParams.get(k) || '');
      // people=1: also find the people in the picture (the booth's person finder) and answer with both, as JSON
      const withPeople = q('people') === '1';
      const answer = (r, headers) => {
        if (!withPeople) {
          res.writeHead(200, Object.assign({ 'Content-Type': 'image/jpeg', 'Content-Length': r.buf.length, 'Cache-Control': 'no-store' }, headers));
          return res.end(r.buf);
        }
        persons = persons || (opts.persons || createPersons());
        const key = q('ip') + '|' + (q('src') || 'snap');
        // hint=x,y,w,h (0..1): where the person being followed is, for a closer look there (1.8.24)
        const hv = q('hint').split(',').map(Number);
        const hint = hv.length === 4 && hv.every((v) => Number.isFinite(v) && v >= 0 && v <= 1) ? { x: hv[0], y: hv[1], w: hv[2], h: hv[3] } : null;
        persons.find(key, r.buf, r.seq || 0, r.at || Date.now(), hint).then((found) => {
          const body = { ok: true, seq: r.seq || 0, jpg: r.buf.toString('base64'), people: null };
          if (found && found.ok) Object.assign(body, packPeople(found), { ok: true });
          else body.peopleError = (found && found.error) || 'the person finder did not answer';
          res.writeHead(200, Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, headers));
          res.end(JSON.stringify(body));
        });
      };
      if (q('src') === 'rtsp') {
        // the camera's live video (RTSP), newest frame
        camVideo = camVideo || (opts.camVideo || createCamVideo());
        camVideo.frame(q('ip'), q('rport'), q('rpath'), 6000, q('ruser'), q('rpass')).then((r) => {
          if (!r.ok) return send(res, 502, { error: r.error });
          answer(r, { 'X-Frame': String(r.seq) });
        });
        return;
      }
      cameras.cameraSnapshotAuto(q('ip'), q('path') || '/snapshot.jpg', q('user'), q('pass')).then((r) => {
        if (!r.ok) return send(res, 502, { error: r.error });
        answer(r, { 'X-Snap-Path': r.path });
      });
      return;
    }
    if (req.method === 'GET' && p === '/api/stillimg') {
      if (!pinOk(req, url)) return send(res, 401, { error: 'wrong PIN' });
      const ip = String(url.searchParams.get('ip') || switcher.status().ip || '');
      const name = String(url.searchParams.get('name') || '');
      const slot = url.searchParams.get('slot');
      const dir = String(url.searchParams.get('dir') || '');
      // From the switcher's own memory first; from its SD/USB storage (FTP) if a folder is given and that fails
      const get = async () => {
        if (slot !== null && slot !== '' && ip === switcher.status().ip) {
          const b = await stillX.fetch(+slot, name).catch(() => null);
          if (b) return b;
        }
        return dir && stills ? stills.picture(ip, dir, name) : null;
      };
      get().then((buf) => {
        if (!buf) return send(res, 404, { error: 'not found' });
        const type = /\.png$/i.test(name) ? 'image/png' : /\.bmp$/i.test(name) ? 'image/bmp' : 'image/jpeg';
        res.writeHead(200, { 'Content-Type': type, 'Content-Length': buf.length, 'Cache-Control': 'private, max-age=600' });
        res.end(buf);
      });
      return;
    }
    if (req.method === 'POST' && p === '/api/still') {
      if (req.headers['x-gsr'] !== '1') return send(res, 403, { error: 'forbidden' });
      if (!pinOk(req, url)) return send(res, 401, { error: 'wrong PIN' });
      const parts = [];
      let size = 0;
      req.on('data', (c) => {
        size += c.length;
        if (size > 12 * 1024 * 1024) return req.destroy();
        parts.push(c);
      });
      req.on('end', async () => {
        const ip = String(url.searchParams.get('ip') || switcher.status().ip || '');
        const slot = url.searchParams.get('slot');
        if (slot !== null && slot !== '') {
          // Into the switcher's own still memory (replaces what that still slot held)
          if (ip !== switcher.status().ip) return send(res, 200, { ok: false, error: 'Not connected to that switcher.' });
          return send(res, 200, await stillX.upload(+slot, String(url.searchParams.get('name') || 'picture.png'), Buffer.concat(parts)).catch((e) => ({ ok: false, error: e.message })));
        }
        if (!stills) return send(res, 200, { ok: false, error: 'Pictures can only be added from the booth computer.' });
        send(res, 200, await stills.upload(ip, String(url.searchParams.get('dir') || ''), String(url.searchParams.get('name') || ''), Buffer.concat(parts)).catch((e) => ({ ok: false, error: e.message })));
      });
      return;
    }
    // ---------- graphics page (for the switcher's web page input) ----------
    if (req.method === 'GET' && p === '/api/gfx-events') {
      if (!graphics) return send(res, 404, { error: 'not here' });
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write('retry: 2000\n\n');
      res.write('event: ver\ndata: ' + JSON.stringify(String(opts.version || '')) + '\n\n');
      res.write('event: gfx\ndata: ' + JSON.stringify(graphics.renderView()) + '\n\n');
      // count only real graphics pages (not the app's own previews), so the app can show "connected"
      const out = url.searchParams.get('out') === '2' ? 'second' : 'main';
      const counted = url.searchParams.get('watch') !== '1';
      if (counted) gfxClients.set(res, out);
      else gfxClients.set(res, 'watch');
      if (counted) graphics.notify();
      const ping = setInterval(() => res.write(': ping\n\n'), 15000);
      req.on('close', () => {
        clearInterval(ping);
        gfxClients.delete(res);
        if (counted) graphics.notify();
      });
      return;
    }
    if (req.method === 'GET' && p.startsWith('/api/gfx-file/')) {
      // pictures, videos and fonts for the graphics page; videos are sent in pieces (Range) so they can loop
      const f = graphics && graphics.fileOf(decodeURIComponent(p.slice('/api/gfx-file/'.length)));
      if (!f) return send(res, 404, { error: 'not found' });
      const head = { 'Content-Type': f.type, 'Accept-Ranges': 'bytes', 'Cache-Control': f.linked ? 'no-cache' : 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' };
      const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
      if (m && f.size) {
        let start = m[1] === '' ? Math.max(0, f.size - Number(m[2])) : Number(m[1]);
        let end = m[1] !== '' && m[2] !== '' ? Number(m[2]) : f.size - 1;
        end = Math.min(end, f.size - 1);
        if (start > end || start >= f.size) {
          res.writeHead(416, { 'Content-Range': 'bytes */' + f.size });
          return res.end();
        }
        res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${f.size}`, 'Content-Length': end - start + 1 });
        return fs.createReadStream(f.path, { start, end }).on('error', () => res.destroy()).pipe(res);
      }
      res.writeHead(200, { ...head, 'Content-Length': f.size });
      return fs.createReadStream(f.path).on('error', () => res.destroy()).pipe(res);
    }
    if (req.method === 'POST' && p === '/api/gfx-file') {
      // an upload from any screen: written to a temporary file as it arrives (videos up to 1 GB)
      if (req.headers['x-gsr'] !== '1') return send(res, 403, { error: 'forbidden' });
      if (!pinOk(req, url)) return send(res, 401, { error: 'wrong PIN' });
      if (!graphics || !opts.graphicsDir) return send(res, 200, { ok: false, error: 'Graphics are kept on the booth computer.' });
      const tmp = path.join(opts.graphicsDir, '.up-' + crypto.randomBytes(6).toString('hex'));
      const hash = crypto.createHash('sha256');
      const ws = fs.createWriteStream(tmp);
      let size = 0;
      let failed = false;
      req.on('data', (c) => {
        size += c.length;
        if (size > 1024 * 1024 * 1024) {
          failed = true;
          req.destroy();
          ws.destroy();
          fs.rm(tmp, { force: true }, () => {});
          return;
        }
        hash.update(c);
        ws.write(c);
      });
      req.on('end', () => {
        if (failed) return;
        ws.end(() => {
          try {
            if (size < 12) {
              fs.rmSync(tmp, { force: true });
              return send(res, 200, { ok: false, error: 'That file is empty.' });
            }
            send(res, 200, graphics.addFileFrom(String(url.searchParams.get('name') || ''), tmp, hash.digest('hex'), size));
          } catch (e) {
            fs.rm(tmp, { force: true }, () => {});
            send(res, 200, { ok: false, error: e.message });
          }
        });
      });
      req.on('error', () => fs.rm(tmp, { force: true }, () => {}));
      return;
    }
    if (req.method === 'GET' && p === '/api/gfx-export') {
      // a ZIP: graphics.json plus the pictures, videos and fonts they use, sent as it is read (no big copy in memory)
      if (!pinOk(req, url)) return send(res, 401, { error: 'wrong PIN' });
      if (!graphics) return send(res, 404, { error: 'not here' });
      res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="GoStream-Remote-graphics.gsrgfx"', 'Cache-Control': 'no-store' });
      const entries = [{ name: 'graphics.json', data: Buffer.from(JSON.stringify(graphics.exportPackage())) }, ...graphics.filesUsed().map((f) => ({ name: 'files/' + f.id, path: f.path }))];
      gfxzip.writeZip(res, entries).then(() => res.end(), () => res.destroy());
      return;
    }
    if (req.method === 'POST' && p === '/api/gfx-import') {
      // a graphics package: the ZIP made by Export (or the older single JSON file), written to disk as it arrives
      if (req.headers['x-gsr'] !== '1') return send(res, 403, { error: 'forbidden' });
      if (!pinOk(req, url)) return send(res, 401, { error: 'wrong PIN' });
      if (!graphics || !opts.graphicsDir) return send(res, 200, { ok: false, error: 'Graphics are kept on the booth computer.' });
      const tmp = path.join(opts.graphicsDir, '.imp-' + crypto.randomBytes(6).toString('hex'));
      const ws = fs.createWriteStream(tmp);
      let size = 0;
      let failed = false;
      const done = (r) => {
        fs.rm(tmp, { force: true }, () => {});
        send(res, 200, r);
      };
      req.on('data', (c) => {
        size += c.length;
        if (size > 4 * 1024 * 1024 * 1024) {
          failed = true;
          req.destroy();
          ws.destroy();
          fs.rm(tmp, { force: true }, () => {});
          return;
        }
        ws.write(c);
      });
      req.on('end', () => {
        if (failed) return;
        ws.end(async () => {
          const bad = { ok: false, error: 'That is not a GoStream Remote graphics file.' };
          try {
            const head = Buffer.alloc(2);
            const fd = fs.openSync(tmp, 'r');
            fs.readSync(fd, head, 0, 2, 0);
            fs.closeSync(fd);
            const mode = url.searchParams.get('mode') === 'replace' ? 'replace' : 'add';
            if (head.toString('latin1') !== 'PK') {
              // an export from 1.8.0 (one JSON file)
              if (size > 400 * 1024 * 1024) return done({ ok: false, error: 'That file is too big to read.' });
              return done(graphics.importPackage(JSON.parse(fs.readFileSync(tmp, 'utf8')), mode));
            }
            const list = gfxzip.listZip(tmp);
            const meta = list.find((e) => e.name === 'graphics.json');
            if (!meta || meta.size > 50 * 1024 * 1024) return done(bad);
            const mj = tmp + '.json';
            await gfxzip.extract(tmp, meta, mj, 50 * 1024 * 1024);
            const pkg = JSON.parse(fs.readFileSync(mj, 'utf8'));
            fs.rmSync(mj, { force: true });
            const names = new Map((pkg.fileNames || []).map((f) => [f.id, f.name]));
            const problems = [];
            for (const e of list) {
              const m = /^files\/([a-f0-9]{16}\.\w{2,5})$/.exec(e.name);
              if (!m) continue;
              const part = tmp + '.' + list.indexOf(e);
              try {
                await gfxzip.extract(tmp, e, part);
                const hash = crypto.createHash('sha256');
                for await (const c of fs.createReadStream(part)) hash.update(c);
                const r = graphics.addFileFrom(names.get(m[1]) || m[1], part, hash.digest('hex'), fs.statSync(part).size);
                if (!r.ok) problems.push((names.get(m[1]) || m[1]) + ': ' + r.error);
              } catch (err) {
                fs.rm(part, { force: true }, () => {});
                problems.push((names.get(m[1]) || m[1]) + ': could not be read');
              }
            }
            const r = graphics.importPackage({ ...pkg, files: {} }, mode);
            if (problems.length) r.problems = problems;
            done(r);
          } catch (e) {
            done(bad);
          }
        });
      });
      req.on('error', () => fs.rm(tmp, { force: true }, () => {}));
      return;
    }
    if (req.method === 'POST' && p === '/api/gfx-report') {
      // a graphics page could not draw something: tell the people at the booth (no PIN: pages don't have one)
      if (req.headers['x-gsr'] !== '1') return send(res, 403, { error: 'forbidden' });
      if (!graphics) return send(res, 404, { error: 'not here' });
      const t = Date.now();
      if (t - gfxReportAt < 1000) return send(res, 429, { error: 'slow down' });
      gfxReportAt = t;
      let body = '';
      req.on('data', (c) => {
        body += c;
        if (body.length > 2000) req.destroy();
      });
      req.on('end', () => {
        try {
          const j = JSON.parse(body);
          graphics.report((url.searchParams.get('out') === '2' ? 'Second graphics page: ' : 'Graphics page: ') + String(j.msg || ''));
        } catch (e) {}
        send(res, 200, { ok: true });
      });
      return;
    }
    if (req.method === 'POST' && p === '/api/cmd') {
      if (req.headers['x-gsr'] !== '1') return send(res, 403, { error: 'forbidden' });
      if (!pinOk(req, url)) return send(res, 401, { error: 'wrong PIN' });
      let body = '';
      let tooBig = false;
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 1024 * 1024) {
          tooBig = true;
          req.destroy();
        }
      });
      req.on('end', async () => {
        if (tooBig) return;
        let cmd;
        try {
          cmd = JSON.parse(body);
        } catch (e) {
          return send(res, 400, { error: 'bad json' });
        }
        if (!cmd || typeof cmd.type !== 'string') return send(res, 400, { error: 'bad command' });
        send(res, 200, await runCommand(cmd, isLoopback(req), req.socket.remoteAddress || ''));
      });
      return;
    }
    if (req.method === 'GET') {
      if (p === '/' || p === '/index.html') return serveFile(res, 'index.html');
      if (p === '/program' || p === '/program/') return serveFile(res, 'program.html');
      if (p === '/graphics' || p === '/graphics/') return serveFile(res, 'graphics.html');
      if (p === '/quick' || p === '/quick/') return serveFile(res, 'quick.html');
      if (p === '/host' || p === '/host/') return serveFile(res, 'hostview.html');
      if (/^\/fonts\/[A-Za-z0-9_-]+\.(ttf|otf|txt)$/.test(p)) return serveFile(res, p.slice(1));
      const name = p.replace(/^\/+/, '');
      if (/^[a-z0-9_-]+\.(js|css|svg|png|ico|json|webmanifest)$/i.test(name)) return serveFile(res, name);
    }
    send(res, 404, { error: 'not found' });
  });

  return {
    switcher,
    listen(port, host) {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host || '0.0.0.0', () => {
          server.removeListener('error', reject);
          // Reconnect to the switcher used last time, and look for switchers in the background
          if (opts.autoConnect !== false && store.lastSwitcher && store.lastSwitcher.ip) {
            switcher.connect(store.lastSwitcher.ip, store.lastSwitcher.port, store.lastSwitcher.name);
          }
          if (opts.autoScan !== false) scan();
          if (layouts) layouts.start();
          resolve(server.address().port);
        });
      });
    },
    clientCount: () => clients.size,
    graphics,
    videoStatus,
    close() {
      clearInterval(videoWatch);
      if (graphics) graphics.stop();
      if (recordings) recordings.stop();
      if (camVideo) camVideo.stopAll();
      if (persons) persons.stop();
      videoClients.forEach((res) => res.end());
      videoClients.clear();
      clients.forEach((res) => res.end());
      clients.clear();
      switcher.disconnect(true);
      cameras.closeAll();
      if (layouts) layouts.stop();
      return new Promise((r) => server.close(() => r()));
    },
  };
}

module.exports = { createHost };
