'use strict';
/*
 * The person finder for "Follow a person", on the booth computer: one worker thread looks at camera pictures
 * (see persons-worker.js) so the app itself never waits. Pictures queue per camera and only the newest
 * waiting one is looked at, so a slow computer skips pictures instead of falling behind.
 */
const path = require('path');
const { Worker } = require('worker_threads');

function modelsDir() {
  const d = path.join(__dirname, '..', 'models');
  return d.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
}

function createPersons(opts = {}) {
  let worker = null, nextId = 1, failed = '';
  const pending = new Map(); // id -> resolve
  const waiting = new Map(); // camera -> { msg, resolves } (newest picture only)
  const busy = new Set(); // cameras being looked at now
  const cache = new Map(); // camera -> { seq, r } (the same picture asked for twice: same answer)

  function start() {
    if (worker || failed) return;
    try {
      // run from outside the app's archive, next to the runtime and models it loads (see asarUnpack)
      const script = path.join(__dirname, 'persons-worker.js').replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
      worker = new Worker(script, { workerData: { models: opts.models || modelsDir(), threads: opts.threads || 2, cpuOnly: !!opts.cpuOnly } });
    } catch (e) {
      failed = 'the person finder could not start (' + e.message + ')';
      return;
    }
    worker.on('message', (m) => {
      const done = pending.get(m.id);
      pending.delete(m.id);
      if (done) done(m.r);
    });
    const fail = (why) => {
      worker = null;
      for (const done of pending.values()) done({ ok: false, error: why });
      pending.clear();
      busy.clear();
    };
    worker.on('error', (e) => fail('person finder stopped: ' + e.message));
    worker.on('exit', (c) => fail('person finder stopped (' + c + ')'));
  }
  function run(msg) {
    start();
    if (!worker) return Promise.resolve({ ok: false, error: failed || 'the person finder is not running' });
    const id = nextId++;
    return new Promise((resolve) => {
      pending.set(id, resolve);
      worker.postMessage(Object.assign({ id }, msg));
    });
  }
  function pump(key) {
    if (busy.has(key)) return;
    const w = waiting.get(key);
    if (!w) return;
    waiting.delete(key);
    busy.add(key);
    run(w.msg).then((r) => {
      busy.delete(key);
      if (r && r.ok && w.msg.seq) cache.set(key, { seq: w.msg.seq, r });
      w.resolves.forEach((f) => f(r));
      pump(key);
    });
  }
  /**
   * People in one camera picture (a JPEG). key: which camera; seq: the picture's number (same number = same picture);
   * at: when the picture was taken (ms). Resolves { ok, W, H, people: [{ x, y, w, h, score, print?, colours? }], cam }.
   */
  function find(key, jpegBuf, seq, at, hint) {
    const c = cache.get(key);
    if (seq && c && c.seq === seq) return Promise.resolve(c.r);
    return new Promise((resolve) => {
      const w = waiting.get(key);
      if (w) {
        // a newer picture replaces the one still waiting; whoever waited on the old one gets the new answer
        w.msg = { key, jpeg: jpegBuf, seq, at, hint };
        w.resolves.push(resolve);
      } else waiting.set(key, { msg: { key, jpeg: jpegBuf, seq, at, hint }, resolves: [resolve] });
      pump(key);
    });
  }
  function stop() {
    if (worker) worker.terminate();
    worker = null;
  }
  return { find, stop };
}

/** The answer for a screen: boxes as shares of the picture, fingerprints packed small (8-bit, base64) */
function packPeople(r) {
  if (!r || !r.ok) return r;
  const W = r.W, H = r.H;
  return {
    ok: true,
    W, H, ms: r.ms, provider: r.provider, cam: r.cam,
    people: r.people.map((p) => {
      const o = { x: +(p.x / W).toFixed(4), y: +(p.y / H).toFixed(4), w: +(p.w / W).toFixed(4), h: +(p.h / H).toFixed(4), s: +p.score.toFixed(2) };
      if (p.print) {
        // the fingerprint has no negative values (it comes after a ReLU) and length 1: scale to 0..255
        let mx = 0;
        for (const v of p.print) if (v > mx) mx = v;
        const b = Buffer.alloc(p.print.length);
        for (let i = 0; i < p.print.length; i++) b[i] = Math.round((p.print[i] / (mx || 1)) * 255);
        o.f = b.toString('base64');
        o.fm = +mx.toFixed(5);
      }
      if (p.colours) o.c = Buffer.from(p.colours.map((v) => Math.round(v * 255))).toString('base64');
      return o;
    }),
  };
}

module.exports = { createPersons, packPeople, modelsDir };
