'use strict';
/*
 * Keeps saved mixes on the church's website, with a full copy on this computer.
 * X32 Ears always works from the copy here, so a dead internet never stops a Sunday.
 * The newest change to each person wins, one person at a time, so two computers never wipe each other out.
 */
const crypto = require('crypto');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const bare = (p) => {
  const { ts, ...x } = p;
  return x;
};
/** One password makes two keys: one to get in, one to scramble. The website never gets the second one. */
function keys(password) {
  const k = crypto.scryptSync(String(password).normalize('NFC'), 'mix-tag-website', 64, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
  return { key: k.subarray(0, 32).toString('hex'), lock: k.subarray(32).toString('hex') };
}
function seal(o, lock) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', Buffer.from(lock, 'hex'), iv);
  const d = Buffer.concat([c.update(JSON.stringify(o), 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), d].map((b) => b.toString('base64')).join('.');
}
function unseal(s, lock) {
  const [iv, tag, d] = s.split('.').map((x) => Buffer.from(x, 'base64'));
  const c = crypto.createDecipheriv('aes-256-gcm', Buffer.from(lock, 'hex'), iv);
  c.setAuthTag(tag);
  return JSON.parse(Buffer.concat([c.update(d), c.final()]).toString('utf8'));
}
/** {people, gone} + {people, gone}. gone is who was deleted and when. */
function merge(a, b) {
  const out = { people: {}, gone: {} };
  for (const k of new Set([...Object.keys(a.people), ...Object.keys(b.people), ...Object.keys(a.gone), ...Object.keys(b.gone)])) {
    const [x, y] = [a.people[k], b.people[k]];
    const p = !x ? y : !y ? x : (y.ts || 0) > (x.ts || 0) ? y : x;
    const g = Math.max(a.gone[k] || 0, b.gone[k] || 0);
    if (p && (p.ts || 0) >= g) out.people[k] = p;
    else if (g) out.gone[k] = g;
  }
  // the opening page's words: whoever changed them last
  const f = !a.front || (b.front && (b.front.ts || 0) > (a.front.ts || 0)) ? b.front : a.front;
  if (f) out.front = f;
  // starter mixes somebody picked, newest of each kind
  const st = { ...(b.starters || {}) };
  for (const [k, x] of Object.entries(a.starters || {})) if (!st[k] || (x.ts || 0) >= (st[k].ts || 0)) st[k] = x;
  if (Object.keys(st).length) out.starters = st;
  return out;
}
const address = (s) => {
  const h = String(s || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(h)) throw new Error('Type the website like this: yourchurch.com');
  return h;
};

class Cloud {
  /** store: {read(name, default), write(name, value)}; people(): what's here now; apply(people): what it should be */
  constructor({ store, people, apply, onChange, url, onLogo, front, onFront, starters, onStarters }) {
    Object.assign(this, { store, people, apply, onLogo, front: front || (() => null), onFront: onFront || (() => {}), starters: starters || (() => ({})), onStarters: onStarters || (() => {}), onChange: onChange || (() => {}), url: url || ((h) => `https://${h}/mixtag/sync.php`) });
    this.set = store.read('cloud', null);
    this.gone = store.read('gone', {});
    this.last = {};
    for (const [k, p] of Object.entries(people())) {
      if (!p.ts) p.ts = Math.max(p.when || 1, ...Object.values(p.ears || {}).map((e) => e.when || 1));
      this.last[k] = JSON.stringify(bare(p));
    }
    this.state = { at: 0, error: '' };
    this.busy = null;
  }
  info() {
    return this.set ? { site: this.set.site, at: this.state.at, error: this.state.error } : null;
  }
  /** Mark who changed since the last look. Called on every save. */
  stamp() {
    const now = this.people();
    const t = Date.now();
    for (const [k, p] of Object.entries(now)) {
      const s = JSON.stringify(bare(p));
      if (this.last[k] !== s) {
        p.ts = Math.max(t, (p.ts || 0) + 1, (this.gone[k] || 0) + 1);
        this.last[k] = s;
        delete this.gone[k];
      }
    }
    for (const k of Object.keys(this.last))
      if (!now[k]) {
        delete this.last[k];
        this.gone[k] = t;
      }
    this.store.write('gone', this.gone);
    this.soon(1500);
  }
  soon(ms) {
    if (!this.set || this.stopped) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.sync().catch(() => {}), ms);
    if (this.timer.unref) this.timer.unref();
  }
  start() {
    this.soon(100);
  }
  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
  }
  async post(set, body, hop) {
    let r;
    try {
      r = await fetch(this.url(set.site), { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: set.key, ...body }), signal: AbortSignal.timeout(20000) });
    } catch (e) {
      throw new Error('I can’t reach the website right now. Mixes are safe on this computer and go up when it’s back.');
    }
    if (r.status >= 300 && r.status < 400 && !hop) {
      // plenty of sites send you to the www. address, or away from it. Only ever follow it to the same site.
      const to = new URL(r.headers.get('location') || '/', this.url(set.site));
      const plain = (h) => h.replace(/^www\./, '');
      if (to.protocol === new URL(this.url(set.site)).protocol && plain(to.hostname) === plain(set.site.split(':')[0])) {
        set.site = to.host;
        return this.post(set, body, true);
      }
    }
    const j = await r.json().catch(() => null);
    if (r.status === 409) return null;
    if (!r.ok || !j) throw new Error((j && j.error) || (r.status === 404 ? 'The X32 Ears file isn’t on that website yet.' : 'The website didn’t answer right.'));
    return j;
  }
  /** Hook up a website. Whatever is there and whatever is here end up in both places. */
  async connect(site, password) {
    if (String(password || '').length < 8) throw new Error('Use a password with at least 8 letters or numbers.');
    const set = { site: address(site), ...keys(password) };
    await this.run(set);
    this.set = set;
    this.store.write('cloud', set);
    this.stopped = false;
    this.soon(300000);
  }
  disconnect() {
    clearTimeout(this.timer);
    this.set = null;
    this.state = { at: 0, error: '' };
    this.store.write('cloud', null);
  }
  sync() {
    if (!this.set) return Promise.resolve();
    if (this.busy) return (this.again = true), this.busy;
    this.busy = this.run(this.set)
      .catch((e) => {
        this.state.error = e.message;
      })
      .finally(() => {
        this.busy = null;
        this.onChange();
        this.soon(this.again ? 500 : this.state.error ? 60000 : 300000);
        this.again = false;
      });
    return this.busy;
  }
  /** A church can keep its logo next to the mixes: mixtag/logo.png. Looked at once a day, and never a reason to fail. */
  async logo(set) {
    if (!this.onLogo || Date.now() - (this.logoAt || 0) < 86400000) return;
    this.logoAt = Date.now();
    try {
      const r = await fetch(this.url(set.site).replace('sync.php', 'logo.png'), { redirect: 'error', signal: AbortSignal.timeout(15000) });
      if (r.ok && +(r.headers.get('content-length') || 0) < 400000) this.onLogo(Buffer.from(await r.arrayBuffer()));
    } catch (e) {}
  }
  async run(set) {
    for (let i = 0; i < 6; i++) {
      const r = await this.post(set, {});
      let there = { people: {}, gone: {} };
      if (r.data)
        try {
          there = unseal(r.data, set.lock);
        } catch (e) {
          throw new Error('I can’t read the mixes on the website with that password.');
        }
      const mine = this.front();
      const here = { people: this.people(), gone: this.gone, ...(mine ? { front: mine } : {}), ...(Object.keys(this.starters()).length ? { starters: this.starters() } : {}) };
      const both = merge(here, there);
      if (both.front && !same(both.front, mine)) this.onFront(both.front);
      if (both.starters && !same(sorted({ ...both, people: {}, gone: {}, front: 0 }), sorted({ ...here, people: {}, gone: {}, front: 0 }))) this.onStarters(both.starters);
      if (!same(sorted({ ...both, front: 0, starters: 0 }), sorted({ ...here, front: 0, starters: 0 }))) {
        this.gone = both.gone;
        this.last = Object.fromEntries(Object.entries(both.people).map(([k, p]) => [k, JSON.stringify(bare(p))]));
        this.store.write('gone', this.gone);
        this.apply(both.people);
      }
      if (same(sorted(both), sorted(there)) || (await this.post(set, { ver: r.ver, data: seal(both, set.lock) }))) {
        this.state = { at: Date.now(), error: '' };
        this.logo(set);
        return;
      }
      await new Promise((ok) => setTimeout(ok, 200 + Math.random() * 400)); // another computer saved first: look again
    }
    throw new Error('The website is busy. I’ll try again in a minute.');
  }
}
const sorted = (o) => [...['people', 'gone'].map((n) => Object.entries(o[n]).sort((a, b) => (a[0] < b[0] ? -1 : 1))), o.front || 0, Object.entries(o.starters || {}).sort((a, b) => (a[0] < b[0] ? -1 : 1))];
module.exports = { Cloud, merge, seal, unseal, keys, address };
