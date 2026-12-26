'use strict';
/*
 * Shows the codes that are being called in a ProPresenter message, and takes them down again.
 * It keeps one goal ("the message should say this" or "the message should be off") and works until ProPresenter agrees,
 * so a call made while ProPresenter is restarting still gets there, and a clear is never lost.
 */
const http = require('http');
const okHost = (v) => /^[a-zA-Z0-9]([a-zA-Z0-9.-]{0,98}[a-zA-Z0-9])?$/.test(String(v || ''));
const okPort = (v) => Number.isInteger(+v) && +v >= 1 && +v <= 65535;

function request({ host, port }, method, path, body, timeout = 3000) {
  return new Promise((resolve, reject) => {
    if (!okHost(host) || !okPort(port)) return reject(new Error('Type the ProPresenter computer’s address and port first.'));
    const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const r = http.request({ host, port: +port, method, path, headers: { Accept: 'application/json', ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}) } }, (res) => {
      const parts = []; let size = 0;
      res.on('data', (c) => { size += c.length; if (size > 2e6) r.destroy(new Error('too big')); else parts.push(c); });
      res.on('error', reject);
      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode > 299) return reject(Object.assign(new Error('HTTP ' + res.statusCode), { status: res.statusCode }));
        const t = Buffer.concat(parts).toString('utf8');
        if (!t.trim()) return resolve(null);
        try { resolve(JSON.parse(t)); } catch (e) { reject(Object.assign(new Error('bad answer'), { notPro: true })); }
      });
    });
    const total = setTimeout(() => r.destroy(new Error('timeout')), timeout);
    r.on('close', () => clearTimeout(total)); r.on('error', reject);
    r.end(data || undefined);
  });
}
const why = (e) =>
  e.plain ? e.message
  : e.status === 404 ? 'That ProPresenter message is gone. Pick it again in Settings.'
  : e.notPro ? 'Something answered, but it isn’t ProPresenter. Check the port.'
  : e.status ? 'ProPresenter said no (' + e.status + '). Check the message and its token in Settings.'
  : e.code === 'ECONNREFUSED' ? 'That computer is on, but ProPresenter didn’t answer. Check the port, and that Network is on in ProPresenter.'
  : /address and port/.test(e.message) ? e.message
  : 'Can’t reach the ProPresenter computer. Check that it’s on and on the same network.';

/** The messages set up in ProPresenter, with the names of their tokens */
async function listMessages(where) {
  const l = await request(where, 'GET', '/v1/messages');
  if (!Array.isArray(l)) throw Object.assign(new Error('bad answer'), { notPro: true });
  return l.filter((m) => m && m.id && m.id.uuid).map((m) => ({ id: String(m.id.uuid), name: String(m.id.name || 'Message'), text: String(m.message || ''), tokens: (Array.isArray(m.tokens) ? m.tokens : []).filter((t) => t && t.name && !t.timer && !t.clock).map((t) => String(t.name)) }));
}

function createPro({ getConfig, onChange = () => {}, retry = 2000 }) {
  let want = '', have = null, state = 'off', error = '', busy = false, timer = null, force = false, used = null, stopped = false;
  const set = (s, e = '') => { if (s !== state || e !== error) { state = s; error = e; onChange(); } };
  const ready = (c) => c.on && okHost(c.host) && okPort(c.port) && c.messageId && c.token;
  async function work() {
    if (busy || stopped) return; busy = true; clearTimeout(timer); timer = null;
    try {
      while (true) {
        const c = getConfig();
        // turned off, or a different message or computer picked, while one is up: take the old one down first
        if (used && (!ready(c) || used.id !== encodeURIComponent(c.messageId) || used.where.host !== c.host || +used.where.port !== +c.port)) {
          const u = used; used = null; have = null; force = true;
          try { await request(u.where, 'GET', '/v1/message/' + u.id + '/clear'); } catch (e) {}
        }
        if (!ready(c)) { have = null; force = false; set('off'); break; }
        const goal = want, again = force;
        if (goal === have && !again) break;
        force = false;
        const where = { host: c.host, port: c.port }, id = encodeURIComponent(c.messageId);
        try {
          if (goal) { used = { where, id }; await request(where, 'POST', '/v1/message/' + id + '/trigger', [{ name: c.token, text: { text: goal } }]); }
          else if (have !== null || used) { const u = used || { where, id }; await request(u.where, 'GET', '/v1/message/' + u.id + '/clear'); used = null; }
          have = goal; set('ok');
        } catch (e) {
          have = undefined; if (again) force = true;
          set('error', why(e)); if (!stopped) timer = setTimeout(work, retry); break;
        }
      }
    } finally { busy = false; }
    if (!stopped && !timer && ready(getConfig()) && (want !== have || force)) setImmediate(work);
  }
  return {
    show(text, again = false) { want = String(text || ''); if (again) force = true; work(); },
    get: () => ({ state, error, showing: have || '' }),
    async check() { const c = getConfig(); if (!ready(c)) { set('off'); return; } if (busy || timer) return; try { await request(c, 'GET', '/version'); set('ok'); } catch (e) { set('error', why(e)); } },
    stop() { stopped = true; clearTimeout(timer); timer = null; },
  };
}
module.exports = { createPro, listMessages, request, why, okHost, okPort };
