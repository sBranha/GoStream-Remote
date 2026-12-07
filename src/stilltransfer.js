'use strict';
/*
 * Still pictures kept INSIDE the switcher (its 32 still slots), moved over the control connection
 * the same way OSEE's own GoStream software does it:
 *
 *  Read a picture:  get stillData [slot, name]
 *                   <- stillBegin [slot, name, size], raw packets of kind 3 (the PNG bytes), stillEnd
 *  Put a picture:   set stillBegin [slot, name, size], raw packets of kind 3 (30 KB every 20 ms), set stillEnd
 *                   <- stillDataProgress while it is stored
 *
 * One transfer at a time (the switcher sends the bytes with no slot number on them).
 * Pictures that were read are kept in memory (up to about 120 MB) so screens don't ask again.
 */
const CHUNK = 30720;
const GAP_MS = 20;

function createStillTransfer({ switcher, now = Date.now } = {}) {
  const cache = new Map(); // key -> Buffer
  let cacheBytes = 0;
  let chain = Promise.resolve();
  let rx = null; // receive in progress

  const keyOf = (slot, name) => `${switcher.status().ip}|${slot}|${name}`;

  function remember(key, buf) {
    if (cache.has(key)) cacheBytes -= cache.get(key).length;
    cache.set(key, buf);
    cacheBytes += buf.length;
    for (const k of cache.keys()) {
      if (cacheBytes <= 120 * 1024 * 1024) break;
      cacheBytes -= cache.get(k).length;
      cache.delete(k);
    }
  }

  switcher.on('message', (m) => {
    if (!rx) return;
    const v = Array.isArray(m.value) ? m.value : [];
    if (m.id === 'stillBegin') {
      if (v.length && +v[0] !== rx.slot) return;
      rx.begun = true;
      rx.size = Number(v[2]) || 0;
      rx.parts = [];
      rx.got = 0;
      rx.touch();
    } else if (m.id === 'stillEnd' && rx.begun) {
      const buf = Buffer.concat(rx.parts);
      rx.done(rx.size && buf.length !== rx.size ? null : buf);
    }
  });
  switcher.on('binary', (m) => {
    if (!rx || !rx.begun || m.bin !== 3) return;
    rx.parts.push(m.data);
    rx.got += m.data.length;
    rx.touch();
    if (rx.got > 40 * 1024 * 1024) rx.done(null);
  });
  switcher.on('status', (s) => {
    if (!s.connected && rx) rx.done(null);
    if (!s.connected) cache.clear(), (cacheBytes = 0);
  });

  function queue(fn) {
    const p = chain.then(fn, fn);
    chain = p.catch(() => {});
    return p;
  }

  /** The picture in still slot `slot` (its name as the switcher reports it, e.g. "1.png"), or null. */
  function fetch(slot, name) {
    slot = Number(slot);
    name = String(name || '');
    if (!(slot >= 0 && slot < 64) || !name) return Promise.resolve(null);
    const key = keyOf(slot, name);
    if (cache.has(key)) return Promise.resolve(cache.get(key));
    return queue(
      () =>
        new Promise((resolve) => {
          if (cache.has(key)) return resolve(cache.get(key));
          if (!switcher.status().connected) return resolve(null);
          let timer = null;
          const me = {
            slot,
            begun: false,
            parts: [],
            got: 0,
            size: 0,
            // no answer in 6 s, or no new bytes for 8 s: give up
            touch() {
              clearTimeout(timer);
              timer = setTimeout(() => me.done(null), me.begun ? 8000 : 6000);
            },
            done(buf) {
              clearTimeout(timer);
              if (rx === me) rx = null;
              if (buf && buf.length) remember(key, buf);
              resolve(buf && buf.length ? buf : null);
            },
          };
          rx = me;
          me.touch();
          switcher.send('stillData', 'get', [slot, name]);
        })
    );
  }

  /** Store a picture (PNG bytes) in still slot `slot` under `name`. Replaces what that slot had. */
  function upload(slot, name, buf, onProgress) {
    slot = Number(slot);
    name = String(name || '').replace(/[\\/]/g, '_');
    if (!(slot >= 0 && slot < 64)) return Promise.resolve({ ok: false, error: 'Bad still number.' });
    if (!/\.png$/i.test(name)) name = name.replace(/\.[^.]*$/, '') + '.png';
    if (!buf || buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47) return Promise.resolve({ ok: false, error: 'Only PNG pictures can be stored in the switcher.' });
    if (buf.length > 12 * 1024 * 1024) return Promise.resolve({ ok: false, error: 'That picture is too big.' });
    return queue(async () => {
      if (!switcher.status().connected) return { ok: false, error: 'Not connected to the switcher.' };
      const progress = [];
      const onMsg = (m) => {
        if (m.id === 'stillDataProgress') progress.push(m.value);
      };
      switcher.on('message', onMsg);
      try {
        switcher.send('stillBegin', 'set', [slot, name, buf.length]);
        await wait(GAP_MS * 5);
        for (let off = 0; off < buf.length; off += CHUNK) {
          if (!switcher.status().connected) return { ok: false, error: 'The connection to the switcher dropped while sending.' };
          switcher.sendRaw(3, buf.subarray(off, off + CHUNK));
          if (onProgress) onProgress(Math.min(buf.length, off + CHUNK), buf.length);
          await wait(GAP_MS);
        }
        switcher.send('stillEnd', 'set');
        // let the switcher store it, then ask what the slot holds now
        const t0 = now();
        await wait(1500);
        while (now() - t0 < 15000 && progress.length && progressBusy(progress[progress.length - 1])) await wait(300);
        for (const k of cache.keys()) if (k.startsWith(`${switcher.status().ip}|${slot}|`)) cache.delete(k);
        remember(keyOf(slot, name), Buffer.from(buf));
        switcher.send('still', 'get', [slot]);
        return { ok: true, name, slot };
      } finally {
        switcher.removeListener('message', onMsg);
      }
    });
  }

  return { fetch, upload };
}

// stillDataProgress [slot, current, max]: still busy while current < max
function progressBusy(v) {
  if (!Array.isArray(v) || v.length < 3) return false;
  return Number(v[1]) < Number(v[2]);
}

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

module.exports = { createStillTransfer, CHUNK };
