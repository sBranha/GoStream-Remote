'use strict';
/*
 * Multi Source layouts kept as files in one folder on the booth computer
 * (Documents/GoStream Remote/Layouts by default). Every file in the folder shows in the
 * app's top row of layouts; saving or importing writes a file, deleting removes it.
 * Reads GoStream Remote .json layout files and VU GoStream Controller .vumspreset files.
 *
 * Layouts are handed to the screens in the app's own form: Y counted upward and each
 * window's source as the switcher's source id (srcId).
 */
const fs = require('fs');
const path = require('path');

const EXT = /\.(json|vumspreset)$/i;
const MAX_FILES = 300;
const MAX_BYTES = 512 * 1024;

function pick(o, names) {
  if (!o || typeof o !== 'object') return undefined;
  const keys = Object.keys(o);
  for (const n of names) {
    const k = keys.find((x) => x.toLowerCase() === n.toLowerCase());
    if (k !== undefined && o[k] !== null && o[k] !== undefined) return o[k];
  }
  return undefined;
}
const num = (v, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
const clamp = (v, lo, hi, d) => Math.max(lo, Math.min(hi, num(v, d)));

function findWindows(o, depth) {
  if (!o || typeof o !== 'object' || depth > 6) return null;
  if (Array.isArray(o)) {
    if (o.length && o.every((w) => w && typeof w === 'object' && !Array.isArray(w)) && o.some((w) => pick(w, ['scale', 'size']) !== undefined)) return o;
    for (const v of o) {
      const r = findWindows(v, depth + 1);
      if (r) return r;
    }
    return null;
  }
  const direct = pick(o, ['windows', 'wins']);
  if (Array.isArray(direct)) {
    const r = findWindows(direct, depth + 1);
    if (r) return r;
  }
  for (const k of Object.keys(o)) {
    const r = findWindows(o[k], depth + 1);
    if (r) return r;
  }
  return null;
}

/** One window from a file, Y in the file counted downward (as the switcher does). */
function winFrom(w) {
  const g = (n) => pick(w, n);
  const y = num(g(['positionY', 'y', 'yPosition']), 0);
  const src = g(['source', 'srcId', 'videoSource', 'src']);
  return {
    on: !!num(g(['enabled', 'isEnabled', 'on', 'visible', 'enable']), 1),
    srcId: src === undefined ? undefined : num(src, 0),
    size: clamp(g(['scale', 'size']), 15, 100, 50),
    x: clamp(g(['positionX', 'x', 'xPosition']), -32, 32, 0),
    y: clamp(-y || 0, -18, 18, 0),
    crop: {
      l: clamp(g(['cropLeft']), 0, 100, 0),
      r: clamp(g(['cropRight']), 0, 100, 0),
      t: clamp(g(['cropTop']), 0, 100, 0),
      b: clamp(g(['cropBottom']), 0, 100, 0),
    },
    radius: clamp(g(['cornerRadius', 'radius']), 0, 480, 0),
    bw: clamp(g(['borderWidth', 'bw']), 0, 10, 0),
    bh: clamp(g(['borderHue', 'bh']), 0, 359, 0),
    bs: clamp(g(['borderSaturation', 'bs']), 0, 100, 0),
    bb: clamp(g(['borderBrightness', 'bb']), 0, 100, 100),
  };
}
const hiddenWin = () => ({ on: false, srcId: undefined, size: 30, x: 0, y: 0, crop: { l: 0, r: 0, t: 0, b: 0 }, radius: 0, bw: 0, bh: 0, bs: 0, bb: 100 });

/** Parse a layout file. Returns [{name, wins}] (one file can hold several layouts). Throws if it isn't one. */
function parse(text, fileName) {
  let o;
  try {
    o = JSON.parse(String(text).replace(/^﻿/, ''));
  } catch (e) {
    throw new Error('not a layout file');
  }
  const base = String(fileName || 'Layout').replace(EXT, '').slice(0, 40);
  let list;
  if (o && o.app === 'gostream-remote' && Array.isArray(o.layouts)) {
    const up = o.yAxis === 'up';
    list = o.layouts.map((l) => ({
      name: String(l.name || base),
      wins: (Array.isArray(l.windows) ? l.windows : []).slice(0, 4).map((w) => {
        const r = winFrom(w);
        if (up) r.y = -r.y || 0;
        return r;
      }),
    }));
  } else {
    const items = Array.isArray(o) ? o : Array.isArray(pick(o, ['presets', 'items'])) ? pick(o, ['presets', 'items']) : [o];
    list = [];
    items.forEach((p, k) => {
      const wins = findWindows(p, 0);
      if (!wins) return;
      const nm = pick(p, ['name', 'presetName', 'label']);
      list.push({ name: String(nm || (items.length > 1 ? base + ' ' + (k + 1) : base)), wins: wins.slice(0, 4).map(winFrom) });
    });
  }
  list = list.filter((l) => l.wins.length);
  if (!list.length) throw new Error('no Multi Source windows found');
  list.forEach((l) => {
    l.name = l.name.slice(0, 40);
    while (l.wins.length < 4) l.wins.push(hiddenWin());
  });
  return list;
}

/** A file name that is safe on Windows and Mac, keeps the extension, and does not clash with an existing file. */
function safeName(dir, wanted, ext, overwrite) {
  const stem =
    String(wanted || 'Layout')
      .replace(EXT, '')
      .replace(/[^\p{L}\p{N} ._-]+/gu, '')
      .replace(/^[ .]+|[ .]+$/g, '')
      .slice(0, 60) || 'Layout';
  let name = stem + ext;
  if (overwrite) return name;
  for (let k = 2; fs.existsSync(path.join(dir, name)); k++) name = stem + ' ' + k + ext;
  return name;
}

function createLayouts({ dir, onChange, migrate }) {
  let list = [];
  let lastJson = '';
  let watcher = null;
  let timer = null;

  function ensureDir() {
    fs.mkdirSync(dir, { recursive: true });
  }
  function inside(file) {
    const base = path.basename(String(file || ''));
    if (!base || base !== String(file) || !EXT.test(base)) return null;
    return path.join(dir, base);
  }

  function scan() {
    let entries = [];
    try {
      entries = fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isFile() && EXT.test(e.name))
        .slice(0, MAX_FILES)
        .map((e) => {
          const full = path.join(dir, e.name);
          let st;
          try {
            st = fs.statSync(full);
          } catch (x) {
            return null;
          }
          return { name: e.name, full, t: st.birthtimeMs || st.mtimeMs, size: st.size };
        })
        .filter(Boolean)
        .sort((a, b) => a.t - b.t || a.name.localeCompare(b.name));
    } catch (e) {
      entries = [];
    }
    const out = [];
    for (const e of entries) {
      if (e.size > MAX_BYTES) continue;
      try {
        const ls = parse(fs.readFileSync(e.full, 'utf8'), e.name);
        ls.forEach((l, k) => out.push({ name: l.name, wins: l.wins, file: e.name, part: ls.length > 1 ? k : undefined }));
      } catch (x) {
        /* not a layout file: skip it */
      }
    }
    list = out;
    const j = JSON.stringify(list);
    if (j !== lastJson) {
      lastJson = j;
      if (onChange) onChange(list);
    }
    return list;
  }
  const rescanSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(scan, 400);
  };

  function start() {
    try {
      ensureDir();
      if (migrate) {
        const has = fs.readdirSync(dir).some((n) => EXT.test(n));
        const old = !has && migrate();
        if (Array.isArray(old)) old.forEach((l) => l && l.name && saveLayout(l.name, l.text));
      }
    } catch (e) {
      /* folder can't be made; nothing to show */
    }
    scan();
    try {
      watcher = fs.watch(dir, rescanSoon);
      watcher.on('error', () => {});
    } catch (e) {
      watcher = null;
    }
    // some network drives don't report changes: look again now and then
    const poll = setInterval(scan, 15000);
    if (poll.unref) poll.unref();
    stop.poll = poll;
  }
  function stop() {
    clearTimeout(timer);
    if (watcher) watcher.close();
    if (stop.poll) clearInterval(stop.poll);
  }

  /** Save a layout the app made (text = GoStream Remote layout JSON). Same name replaces the old file. */
  function saveLayout(name, text) {
    parse(text, name); // refuses anything that isn't a layout
    ensureDir();
    const file = safeName(dir, name, '.json', true);
    fs.writeFileSync(path.join(dir, file), text);
    rescanSoon();
    return file;
  }
  /** Import a file as-is (VU .vumspreset or our .json). Never replaces an existing file. */
  function importFile(fileName, text) {
    if (Buffer.byteLength(String(text)) > MAX_BYTES) throw new Error('file is too big');
    const ls = parse(text, fileName);
    ensureDir();
    const ext = (/\.vumspreset$/i.test(String(fileName)) ? '.vumspreset' : '.json');
    const file = safeName(dir, fileName, ext, false);
    fs.writeFileSync(path.join(dir, file), String(text));
    rescanSoon();
    return { file, count: ls.length };
  }
  function deleteFile(file) {
    const full = inside(file);
    if (!full) throw new Error('bad file name');
    fs.unlinkSync(full);
    scan();
  }

  return { start, stop, scan, list: () => list, saveLayout, importFile, deleteFile, dir };
}

module.exports = { createLayouts, parse };
