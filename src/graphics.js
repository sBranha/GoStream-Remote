'use strict';
/*
 * Graphics: lower thirds, text, clock, countdowns, images/logos and full-screen pages, drawn as layers on one
 * 1920×1080 web page that the switcher's web page (browser) input shows. The booth computer keeps the layers
 * (graphics.json + an images folder) and tells every open graphics page about changes at once.
 *
 * Layer: { id, name, kind, on, x, y, w, h, anim, style{...}, text{line1,line2}, image, fit, clock{...}, cd{...} }
 *   kind: lower | text | clock | countdown | image | full
 * Commands (cmd.type 'gfx', cmd.op): add, update, duplicate, remove, show, hide, toggle, hideAll, order, cd, page,
 *   imageRemove, fontRemove. Images/fonts arrive as raw bytes (addFile).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const KINDS = ['lower', 'text', 'clock', 'countdown', 'image', 'full'];
const ANIMS = ['fade', 'slide-left', 'slide-right', 'slide-up', 'wipe', 'none'];
const FONTS = ['Inter, Segoe UI, Roboto, Arial, sans-serif', 'Arial, Helvetica, sans-serif', 'Georgia, serif', 'Impact, Haettenschweiler, sans-serif', 'Trebuchet MS, sans-serif', 'Verdana, sans-serif', 'Courier New, monospace'];
const IMG_TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const FONT_TYPES = { ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' };
const W = 1920;
const H = 1080;

const color = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d);
const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
const str = (v, max, d = '') => (typeof v === 'string' ? v.slice(0, max) : d);
const pick = (v, list, d) => (list.includes(v) ? v : d);

function defaults(kind) {
  const base = {
    name: { lower: 'Lower third', text: 'Text', clock: 'Clock', countdown: 'Countdown', image: 'Logo / image', full: 'Full screen' }[kind],
    kind,
    on: false,
    anim: kind === 'lower' ? 'slide-left' : 'fade',
    style: { font: FONTS[0], size: 54, color: '#ffffff', size2: 32, color2: '#fac775', bg: '#0c0f16', bgAlpha: 0.88, accent: '#ef9f27', accentW: 10, radius: 0, pad: 22, align: 'left', bold: true, shadow: false, fill: false, corners: '1111' },
    text: { line1: '', line2: '' },
    image: '',
    bgImage: '',
    bgFit: 'cover',
    bgPlace: 'behind',
    bgSize: 220,
    bgX: 0,
    bgY: -60,
    group: '',
    bgFront: true,
    fit: 'contain',
    clock: { h24: false, seconds: false, date: false },
    cd: { mode: 'down', seconds: 300, running: false, endAt: 0, startAt: 0, left: 300000, label: '', zeroText: '', hideAtZero: false },
  };
  if (kind === 'lower') Object.assign(base, { x: 96, y: 800, w: 1100, h: 160, text: { line1: 'Pastor John Smith', line2: 'Lead pastor' } });
  if (kind === 'text') Object.assign(base, { x: 96, y: 96, w: 900, h: 120, text: { line1: 'Welcome', line2: '' } });
  if (kind === 'clock') Object.assign(base, { x: 1560, y: 48, w: 300, h: 90, style: { ...base.style, size: 48, radius: 10, pad: 16, align: 'center', accentW: 0 } });
  if (kind === 'countdown') Object.assign(base, { x: 1460, y: 48, w: 400, h: 120, text: { line1: '', line2: '' }, style: { ...base.style, size: 64, size2: 26, radius: 10, pad: 16, align: 'center', accentW: 0 }, cd: { ...base.cd, label: 'Service starts in' } });
  if (kind === 'image') Object.assign(base, { x: 1640, y: 40, w: 240, h: 140, style: { ...base.style, bgAlpha: 0, accentW: 0, pad: 0 } });
  if (kind === 'full') Object.assign(base, { x: 0, y: 0, w: W, h: H, anim: 'fade', text: { line1: "We'll be right back", line2: '' }, fit: 'cover', style: { ...base.style, size: 96, size2: 44, bg: '#0c0f16', bgAlpha: 1, align: 'center', accentW: 0, pad: 80, color2: '#d3d1c7' } });
  return base;
}

/** Keep only known fields, in range (anything from a screen goes through here) */
function clean(layer, patch) {
  const L = JSON.parse(JSON.stringify(layer));
  const p = patch || {};
  if ('name' in p) L.name = str(p.name, 60, L.name) || L.name;
  if ('x' in p) L.x = Math.round(num(p.x, -W, 2 * W, L.x));
  if ('y' in p) L.y = Math.round(num(p.y, -H, 2 * H, L.y));
  if ('w' in p) L.w = Math.round(num(p.w, 10, 4 * W, L.w));
  if ('h' in p) L.h = Math.round(num(p.h, 10, 4 * H, L.h));
  if ('anim' in p) L.anim = pick(p.anim, ANIMS, L.anim);
  if ('image' in p) L.image = /^[a-f0-9]{16}\.(png|jpg|webp|gif)$/.test(String(p.image)) || p.image === '' ? String(p.image) : L.image;
  if ('bgImage' in p) L.bgImage = /^[a-f0-9]{16}\.(png|jpg|webp|gif)$/.test(String(p.bgImage)) || p.bgImage === '' ? String(p.bgImage) : L.bgImage || '';
  if ('bgFit' in p) L.bgFit = pick(p.bgFit, ['contain', 'cover', 'fill'], L.bgFit || 'cover');
  if ('bgPlace' in p) L.bgPlace = pick(p.bgPlace, ['behind', 'free', 'left', 'right'], L.bgPlace || 'behind');
  if ('bgSize' in p) L.bgSize = Math.round(num(p.bgSize, 20, 4320, L.bgSize || 220));
  if ('bgX' in p) L.bgX = Math.round(num(p.bgX, -2 * W, 2 * W, L.bgX || 0));
  if ('bgY' in p) L.bgY = Math.round(num(p.bgY, -2 * H, 2 * H, L.bgY || 0));
  if ('bgFront' in p) L.bgFront = !!p.bgFront;
  if ('group' in p) L.group = str(p.group, 40, L.group || '').trim();
  if ('fit' in p) L.fit = pick(p.fit, ['contain', 'cover', 'fill'], L.fit);
  const s = p.style || {};
  const S = L.style;
  if ('font' in s) S.font = typeof s.font === 'string' && /^[\w ,.'"-]{1,120}$/.test(s.font) ? s.font : S.font;
  if ('size' in s) S.size = Math.round(num(s.size, 8, 400, S.size));
  if ('size2' in s) S.size2 = Math.round(num(s.size2, 8, 300, S.size2));
  if ('color' in s) S.color = color(s.color, S.color);
  if ('color2' in s) S.color2 = color(s.color2, S.color2);
  if ('bg' in s) S.bg = color(s.bg, S.bg);
  if ('bgAlpha' in s) S.bgAlpha = Math.round(num(s.bgAlpha, 0, 1, S.bgAlpha) * 100) / 100;
  if ('accent' in s) S.accent = color(s.accent, S.accent);
  if ('accentW' in s) S.accentW = Math.round(num(s.accentW, 0, 80, S.accentW));
  if ('radius' in s) S.radius = Math.round(num(s.radius, 0, 200, S.radius));
  if ('pad' in s) S.pad = Math.round(num(s.pad, 0, 300, S.pad));
  if ('align' in s) S.align = pick(s.align, ['left', 'center', 'right'], S.align);
  if ('bold' in s) S.bold = !!s.bold;
  if ('shadow' in s) S.shadow = !!s.shadow;
  if ('fill' in s) S.fill = !!s.fill;
  if ('corners' in s) S.corners = /^[01]{4}$/.test(String(s.corners)) ? String(s.corners) : S.corners || '1111';
  const t = p.text || {};
  if ('line1' in t) L.text.line1 = str(t.line1, 300);
  if ('line2' in t) L.text.line2 = str(t.line2, 300);
  const c = p.clock || {};
  ['h24', 'seconds', 'date'].forEach((k) => {
    if (k in c) L.clock[k] = !!c[k];
  });
  const d = p.cd || {};
  if ('mode' in d) L.cd.mode = pick(d.mode, ['down', 'up'], L.cd.mode);
  if ('label' in d) L.cd.label = str(d.label, 120);
  if ('zeroText' in d) L.cd.zeroText = str(d.zeroText, 120);
  if ('hideAtZero' in d) L.cd.hideAtZero = !!d.hideAtZero;
  return L;
}

function createGraphics({ file, dir, broadcast = () => {}, now = Date.now } = {}) {
  let data = { page: { bg: 'green', key: '#00b140' }, layers: [], images: [], fonts: [] };
  try {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (j && Array.isArray(j.layers)) data = { ...data, ...j };
  } catch (e) {}
  if (dir) fs.mkdirSync(dir, { recursive: true });
  let saveTimer = null;
  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        const tmp = file + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
        fs.renameSync(tmp, file);
      } catch (e) {}
    }, 300);
    if (saveTimer.unref) saveTimer.unref();
  };
  const view = () => ({ ...data, now: now(), tz: -new Date().getTimezoneOffset(), fontsList: FONTS });
  const changed = () => {
    save();
    broadcast('gfx', view());
  };
  const find = (id) => data.layers.find((l) => l.id === id);
  const newId = () => crypto.randomBytes(5).toString('hex');

  // countdown arithmetic, all in the booth computer's clock (screens correct for their own clock with "now")
  function cdLeft(L) {
    const c = L.cd;
    if (c.mode === 'up') return c.running ? now() - c.startAt : c.left;
    return c.running ? Math.max(0, c.endAt - now()) : c.left;
  }
  // a countdown that hides itself at zero
  setInterval(() => {
    let hit = false;
    data.layers.forEach((L) => {
      if (L.kind === 'countdown' && L.cd.mode === 'down' && L.cd.running && L.cd.endAt <= now()) {
        L.cd.running = false;
        L.cd.left = 0;
        if (L.cd.hideAtZero && L.on) L.on = false;
        hit = true;
      }
    });
    if (hit) changed();
  }, 250).unref?.();

  function command(cmd) {
    const op = cmd.op;
    if (op === 'state') return { ok: true, state: view() };
    if (op === 'add') {
      const kind = pick(cmd.kind, KINDS, null);
      if (!kind) return { ok: false, error: 'Unknown kind of graphic.' };
      if (data.layers.length >= 200) return { ok: false, error: 'That is a lot of graphics: remove some first.' };
      const L = { id: newId(), ...defaults(kind) };
      const n = data.layers.filter((x) => x.kind === kind).length;
      if (n) L.name += ' ' + (n + 1);
      data.layers.push(L);
      changed();
      return { ok: true, id: L.id };
    }
    const L = cmd.id ? find(String(cmd.id)) : null;
    switch (op) {
      case 'update': {
        if (!L) return { ok: false, error: 'Not found.' };
        Object.assign(L, clean(L, cmd.patch));
        changed();
        return { ok: true };
      }
      case 'duplicate': {
        if (!L) return { ok: false, error: 'Not found.' };
        const C = { ...JSON.parse(JSON.stringify(L)), id: newId(), on: false, name: (L.name + ' copy').slice(0, 60) };
        data.layers.splice(data.layers.indexOf(L) + 1, 0, C);
        changed();
        return { ok: true, id: C.id };
      }
      case 'remove':
        if (!L) return { ok: false, error: 'Not found.' };
        data.layers.splice(data.layers.indexOf(L), 1);
        changed();
        return { ok: true };
      case 'show':
      case 'hide':
      case 'toggle':
        if (!L) return { ok: false, error: 'Not found.' };
        L.on = op === 'show' ? true : op === 'hide' ? false : !L.on;
        // starting a countdown when it comes on, if it was set but not running
        if (L.on && L.kind === 'countdown' && !L.cd.running && cmd.start) command({ op: 'cd', id: L.id, action: 'start' });
        changed();
        return { ok: true, on: L.on };
      case 'group': {
        // show / hide every graphic in a group at once
        const name = str(cmd.group, 40).trim();
        const list = data.layers.filter((x) => (x.group || '') === name && name);
        if (!list.length) return { ok: false, error: 'No graphics in that group.' };
        const on = cmd.on === undefined ? !list.every((x) => x.on) : !!cmd.on;
        list.forEach((x) => {
          x.on = on;
          if (on && x.kind === 'countdown' && !x.cd.running && cmd.start) command({ op: 'cd', id: x.id, action: 'start' });
        });
        changed();
        return { ok: true, on };
      }
      case 'hideAll':
        data.layers.forEach((x) => (x.on = false));
        changed();
        return { ok: true };
      case 'order': {
        if (!Array.isArray(cmd.ids)) return { ok: false, error: 'bad order' };
        const byId = new Map(data.layers.map((x) => [x.id, x]));
        const out = cmd.ids.map((id) => byId.get(id)).filter(Boolean);
        data.layers.forEach((x) => {
          if (!out.includes(x)) out.push(x);
        });
        data.layers = out;
        changed();
        return { ok: true };
      }
      case 'cd': {
        if (!L || L.kind !== 'countdown') return { ok: false, error: 'Not a countdown.' };
        const c = L.cd;
        const a = cmd.action;
        if (a === 'set') {
          c.seconds = Math.round(num(cmd.seconds, 0, 24 * 3600 * 7, c.seconds));
          c.running = false;
          c.left = c.mode === 'up' ? 0 : c.seconds * 1000;
        } else if (a === 'start') {
          if (!c.running) {
            if (c.mode === 'up') c.startAt = now() - c.left;
            else {
              if (c.left <= 0) c.left = c.seconds * 1000;
              c.endAt = now() + c.left;
            }
            c.running = true;
          }
        } else if (a === 'pause') {
          if (c.running) {
            c.left = cdLeft(L);
            c.running = false;
          }
        } else if (a === 'reset') {
          c.running = false;
          c.left = c.mode === 'up' ? 0 : c.seconds * 1000;
        } else if (a === 'add') {
          const ms = Math.round(num(cmd.seconds, -3600, 3600, 0)) * 1000;
          if (c.mode === 'up') {
            if (c.running) c.startAt -= ms;
            else c.left = Math.max(0, c.left + ms);
          } else if (c.running) c.endAt = Math.max(now(), c.endAt + ms);
          else c.left = Math.max(0, c.left + ms);
        } else return { ok: false, error: 'bad action' };
        changed();
        return { ok: true };
      }
      case 'page': {
        const p = cmd.page || {};
        if ('bg' in p) data.page.bg = pick(p.bg, ['green', 'blue', 'black', 'transparent', 'custom'], data.page.bg);
        if ('key' in p) data.page.key = color(p.key, data.page.key);
        changed();
        return { ok: true };
      }
      case 'imageRemove':
      case 'fontRemove': {
        const list = op === 'imageRemove' ? data.images : data.fonts;
        const i = list.findIndex((x) => x.id === cmd.id);
        if (i < 0) return { ok: false, error: 'Not found.' };
        const [gone] = list.splice(i, 1);
        try {
          if (dir) fs.unlinkSync(path.join(dir, gone.id));
        } catch (e) {}
        if (op === 'imageRemove') data.layers.forEach((x) => { if (x.image === gone.id) x.image = ''; if (x.bgImage === gone.id) x.bgImage = ''; });
        changed();
        return { ok: true };
      }
      default:
        return { ok: false, error: 'Unknown graphics command.' };
    }
  }

  /** An uploaded image (PNG, JPEG, WebP, GIF) or font (TTF, OTF, WOFF, WOFF2): checked by its first bytes */
  function addFile(name, buf) {
    if (!dir) return { ok: false, error: 'Pictures are kept on the booth computer.' };
    if (!buf || buf.length < 12) return { ok: false, error: 'That file is empty.' };
    if (buf.length > 20 * 1024 * 1024) return { ok: false, error: 'That file is too big (20 MB at most).' };
    const h = buf.subarray(0, 12);
    const ext =
      h.readUInt32BE(0) === 0x89504e47 ? 'png'
      : h[0] === 0xff && h[1] === 0xd8 ? 'jpg'
      : h.toString('ascii', 0, 4) === 'RIFF' && h.toString('ascii', 8, 12) === 'WEBP' ? 'webp'
      : h.toString('ascii', 0, 3) === 'GIF' ? 'gif'
      : h.readUInt32BE(0) === 0x00010000 || h.toString('ascii', 0, 4) === 'true' ? 'ttf'
      : h.toString('ascii', 0, 4) === 'OTTO' ? 'otf'
      : h.toString('ascii', 0, 4) === 'wOFF' ? 'woff'
      : h.toString('ascii', 0, 4) === 'wOF2' ? 'woff2'
      : null;
    if (!ext) return { ok: false, error: 'Use a PNG, JPEG, WebP or GIF picture, or a TTF, OTF or WOFF font.' };
    const id = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16) + '.' + ext;
    const isFont = !!FONT_TYPES[ext];
    const list = isFont ? data.fonts : data.images;
    const label = String(name || id).replace(/[^\w .()-]+/g, '_').slice(0, 60);
    if (!list.some((x) => x.id === id)) {
      fs.writeFileSync(path.join(dir, id), buf);
      const family = isFont ? 'gfx-' + id.slice(0, 8) : undefined;
      list.push(isFont ? { id, name: label, family } : { id, name: label, size: buf.length });
      changed();
    }
    return { ok: true, id, kind: isFont ? 'font' : 'image' };
  }

  /** The bytes of an image or font for the graphics page */
  function fileOf(id) {
    if (!dir || !/^[a-f0-9]{16}\.(png|jpg|webp|gif|ttf|otf|woff2?)$/.test(String(id))) return null;
    const ext = id.split('.').pop();
    try {
      return { buf: fs.readFileSync(path.join(dir, id)), type: IMG_TYPES[ext] || FONT_TYPES[ext] };
    } catch (e) {
      return null;
    }
  }

  return { command, addFile, fileOf, view };
}

module.exports = { createGraphics, defaults, clean, KINDS, FONTS };
