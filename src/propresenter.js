'use strict';
/*
 * ProPresenter: the words on the slide that is live now, read over the network (ProPresenter 7.9 or newer with
 * Network turned on in its settings). It only reads; it never changes anything in ProPresenter.
 *
 * It asks for the slide several times a second instead of using ProPresenter's change feed, because the feed
 * can skip slides. After a Clear, ProPresenter keeps reporting the old words, so the slide layer is checked too:
 * layer off = no words.
 */
const http = require('http');

const FAST = 250; // lyrics are on screen
const SLOW = 2000; // nothing showing lyrics: just keep an eye on the connection
const WAIT = 5000; // how long one question may take (a Mac that just started ProPresenter can be slow)
const HOLD = 10000; // connection lost: keep the last words this long, then take them down

const okHost = (v) => /^[a-zA-Z0-9]([a-zA-Z0-9.-]{0,98}[a-zA-Z0-9])?$/.test(String(v || ''));
const okPort = (v) => Number.isInteger(+v) && +v >= 1 && +v <= 65535;

/** Slide text as plain lines: one kind of line break, no blank lines, no stray spaces */
function tidy(t) {
  return String(t == null ? '' : t)
    .slice(0, 4000)
    .replace(/\r\n?|[\u2028\u2029\v\f]/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, 2000);
}

function createProPresenter({ onChange = () => {}, wanted = () => true, fast = FAST, slow = SLOW, hold = HOLD, patience = WAIT } = {}) {
  let host = '';
  let port = 0;
  let text = '';
  let state = 'off'; // off | connecting | ok | error
  let error = '';
  let lastOk = 0;
  let timer = null;
  let round = 0; // a new address makes answers from the old one count for nothing
  let agent = new http.Agent({ keepAlive: true, maxSockets: 2 });

  const get = (p) =>
    new Promise((resolve, reject) => {
      const r = http.get({ host, port, path: p, agent, timeout: patience, headers: { Accept: 'application/json' } }, (res) => {
        // 204: ProPresenter is there and no slide is live (it was just started, or nothing was clicked yet)
        if (res.statusCode === 204) {
          res.resume();
          return resolve(null);
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(Object.assign(new Error('HTTP ' + res.statusCode), { status: res.statusCode }));
        }
        let size = 0;
        const parts = [];
        res.on('data', (c) => {
          size += c.length;
          if (size > 256 * 1024) return r.destroy(new Error('too big'));
          parts.push(c);
        });
        res.on('error', reject);
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(parts).toString('utf8')));
          } catch (e) {
            reject(Object.assign(new Error('bad answer'), { notPro: true }));
          }
        });
      });
      const total = setTimeout(() => r.destroy(Object.assign(new Error('timeout'), { slow: true })), patience + 1000);
      r.on('close', () => clearTimeout(total));
      r.on('timeout', () => r.destroy(Object.assign(new Error('timeout'), { slow: true })));
      r.on('error', reject);
    });

  function set(next) {
    let hit = false;
    if ('text' in next && next.text !== text) ((text = next.text), (hit = true));
    if ('state' in next && next.state !== state) ((state = next.state), (hit = true));
    if ('error' in next && next.error !== error) ((error = next.error), (hit = true));
    if (hit) onChange();
  }
  const why = (e) =>
    e.status === 404 || e.notPro ? 'Something answered, but not ProPresenter. Check the port, and that Network is on in ProPresenter.'
    : e.code === 'ECONNREFUSED' ? 'That computer is there, but ProPresenter did not answer. Check the port, and that Network is on in ProPresenter.'
    : e.slow ? 'The ProPresenter computer is not answering in time. If ProPresenter was just opened, give it a minute. It keeps trying by itself.'
    : e.status ? 'ProPresenter answered with an error (' + e.status + '). Turn Network off and on in its settings, or restart it.'
    : 'Can’t reach the ProPresenter computer. Check its address, and that ProPresenter is open.';

  async function poll(me) {
    try {
      // the layers answer is a bonus: without it the words still work
      const [s, layers] = await Promise.all([get('/v1/status/slide'), get('/v1/status/layers').catch(() => null)]);
      if (me !== round) return;
      if (s !== null && (typeof s !== 'object' || !('current' in s))) throw Object.assign(new Error('bad answer'), { notPro: true });
      lastOk = Date.now();
      const up = !(layers && layers.slide === false);
      set({ text: up && s && s.current ? tidy(s.current.text) : '', state: 'ok', error: '' });
    } catch (e) {
      if (me !== round) return;
      if (!e.status && !e.notPro) {
        // ask on a brand new connection next time, in case the old one went dead (Network turned off and on, a cable moved)
        agent.destroy();
        agent = new http.Agent({ keepAlive: false, maxSockets: 2 });
      }
      const late = Date.now() - lastOk >= hold;
      // one slow answer is not worth an alarm
      if (late || Date.now() - lastOk > Math.min(3000, hold)) set({ state: 'error', error: why(e), ...(late ? { text: '' } : {}) });
    }
    if (me === round) next(me);
  }
  function next(me) {
    clearTimeout(timer);
    timer = setTimeout(() => poll(me), wanted() ? fast : slow);
    if (timer.unref) timer.unref();
  }
  function connect(h, p) {
    round++;
    clearTimeout(timer);
    agent.destroy();
    agent = new http.Agent({ keepAlive: true, maxSockets: 2 });
    host = okHost(h) && okPort(p) ? String(h) : '';
    port = host ? +p : 0;
    lastOk = 0;
    set({ text: '', state: host ? 'connecting' : 'off', error: '' });
    if (host) poll(round);
  }
  /** Lyrics just came on: ask right away instead of waiting for the slow turn */
  function wake() {
    if (!host || state === 'connecting') return;
    round++;
    clearTimeout(timer);
    poll(round);
  }
  function stop() {
    round++;
    clearTimeout(timer);
    agent.destroy();
  }
  return { connect, wake, stop, status: () => ({ text, state, error }) };
}

module.exports = { createProPresenter, tidy, okHost, okPort };
