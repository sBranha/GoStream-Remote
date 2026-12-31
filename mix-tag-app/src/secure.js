'use strict';
/*
 * A secure address for the phones, like mix.yourchurch.com. Phones only install a page as a real app, with no address bar,
 * when it's on one. The name points at this computer, so nothing leaves the building. The internet is only needed to set it up
 * and to renew the certificate. If any of this breaks, the plain address keeps working.
 */
const https = require('https');
const dns = require('dns');
const crypto = require('crypto');
const { getCert, newKey } = require('./acme');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DAY = 864e5;
const privateIp = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip || '');

/** DreamHost's own way in, with a key that can only touch DNS. Changes there are queued, so each one is waited on. */
function dreamhost(key, domain, api, poll = 20000) {
  const ask = async (method, path, body) => {
    const id = crypto.randomUUID(); // the same change sent twice only happens once
    for (let i = 0; ; i++) {
      let r;
      try {
        r = await fetch(api + path, { method, redirect: 'error', headers: { Authorization: 'Bearer ' + key, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json', 'Idempotency-Key': id } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(30000) });
      } catch (e) {
        if (i < 2) {
          await sleep(1000 * (i + 1));
          continue;
        }
        throw new Error('I can’t get to DreamHost. Check this computer’s internet.');
      }
      const j = await r.json().catch(() => ({}));
      if (r.ok) return j;
      const code = String(j.code || '');
      if ((r.status === 429 || r.status >= 500 || /in_progress/.test(code)) && i < 4) {
        await sleep(Math.min(60, +r.headers.get('retry-after') || 2 ** i) * 1000);
        continue;
      }
      if (r.status === 401) throw new Error('DreamHost didn’t take that key. Copy it again, all of it.');
      if (r.status === 403) throw new Error('That key can’t change DNS. Make one with Full Access on the DNS line.');
      if (r.status === 404 && method === 'GET') throw new Error('That DreamHost account doesn’t have ' + domain + '.');
      throw Object.assign(new Error('DreamHost said no: ' + String(j.message || code || r.status).slice(0, 120)), { code, status: r.status });
    }
  };
  const zone = '/dns/' + encodeURIComponent(domain);
  const short = (n) => n.slice(0, -domain.length - 1);
  const done = async (t) => {
    for (let i = 0; t.taskId && !/^(success|failure|died|killed|cancell?ed)$/.test(t.status) && i < 60; i++) {
      await sleep(poll);
      t = { taskId: t.taskId, ...(await ask('GET', '/tasks/' + encodeURIComponent(t.taskId))) };
    }
    if (t.taskId && t.status !== 'success') throw new Error('DreamHost didn’t finish the change.');
  };
  const list = async () => ((await ask('GET', zone)).data || []).map((r) => ({ record: r.name === '@' ? domain : r.name + '.' + domain, type: r.type, value: String(r.value || '').replace(/^"(.*)"$/, '$1'), raw: r }));
  return {
    list,
    async add(record, type, value) {
      try {
        await done(await ask('POST', zone, { records: [{ name: short(record), type, fields: type === 'A' ? { ip: value } : { content: value } }] }));
      } catch (e) {
        if (e.code !== 'dns_record_already_exists') throw e;
      }
    },
    async remove(record, type, value) {
      for (const r of await list())
        if (r.record === record && r.type === type && r.value === value) await done(await ask('DELETE', zone, { record: { name: r.raw.name, type, value: r.raw.value } }));
    },
  };
}
/** Wait until every one of the domain's own name servers has the record. */
async function seen(name, value, domain) {
  let ns = [];
  try {
    for (const n of await dns.promises.resolveNs(domain)) ns.push(...(await dns.promises.resolve4(n)));
  } catch (e) {}
  for (let i = 0; i < 90; i++) {
    let yes = ns.length;
    let blocked = 0;
    for (const s of ns) {
      const r = new dns.promises.Resolver({ timeout: 3000, tries: 1 });
      r.setServers([s]);
      try {
        if ((await r.resolveTxt(name)).some((t) => t.join('') === value)) yes--;
      } catch (e) {
        if (!/ENOTFOUND|ENODATA/.test(e.code)) blocked++;
      }
    }
    if (ns.length && !yes) return sleep(20000);
    if (blocked === ns.length && i > 1) return sleep(8 * 60000); // this network won't let us look, so give it plenty of time
    await sleep(10000);
  }
  throw new Error('DreamHost is slow right now. I’ll try again in an hour.');
}

class Secure {
  constructor({ store, vault, handler, address, onChange, api = 'https://api.dreamhost.com/v1', poll, directory, ready = seen, port = 443, wait, lookup }) {
    Object.assign(this, { store, handler, address, onChange: onChange || (() => {}), api, directory, ready, port, wait, poll });
    this.vault = vault || { seal: (s) => s, open: (s) => s };
    this.lookup = lookup || ((n) => dns.promises.lookup(n, { family: 4 }).then((r) => r.address));
    this.set = store.read('secure', {});
    this.state = '';
    this.error = '';
    this.live = false;
  }
  get name() {
    return this.set.name || '';
  }
  save() {
    this.store.write('secure', this.set);
    this.onChange();
  }
  say(state, error) {
    this.state = state;
    this.error = error || '';
    this.onChange();
  }
  /** Only an address phones can really use right now. */
  url() {
    return this.live && this.srv ? `https://${this.name}${this.srv.address().port === 443 ? '' : ':' + this.srv.address().port}` : '';
  }
  info() {
    return this.name ? { name: this.name, url: this.url(), state: this.state, error: this.error, until: this.set.until || 0 } : null;
  }
  dh() {
    return dreamhost(this.vault.open(this.set.key), this.set.domain, this.api, this.poll);
  }
  async connect(domain, key) {
    domain = String(domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
    key = String(key || '').trim();
    if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(domain)) throw new Error('Type your website, like yourchurch.com.');
    if (!/^[\x21-\x7e]{12,500}$/.test(key)) throw new Error('That doesn’t look like a DreamHost key. Copy it again, all of it.');
    const ip = this.address();
    if (!privateIp(ip)) throw new Error('Get this computer on the Wi-Fi or plug it in first.');
    const list = await dreamhost(key, domain, this.api).list();
    // the first computer is "mix". Another one gets mix2, so they never fight over the name.
    let name = '';
    for (let i = 1; i < 20 && !name; i++) {
      const n = `mix${i === 1 ? '' : i}.${domain}`;
      const has = list.filter((r) => r.record === n);
      if (n === this.name || !has.length || has.some((r) => r.type === 'A' && r.value === ip)) name = n;
    }
    if (!name) throw new Error('Too many names are taken on ' + domain + '.');
    if (name !== this.name) this.set = {};
    Object.assign(this.set, { domain, name, key: this.vault.seal(key), next: 0 });
    this.save();
    this.run();
  }
  async disconnect() {
    clearTimeout(this.timer);
    this.set = {};
    this.live = false;
    if (this.srv) this.srv.close(), this.srv.closeAllConnections(), (this.srv = null);
    this.say('');
    this.save();
  }
  start() {
    if (this.name) this.run();
  }
  stop() {
    this.gone = true;
    clearTimeout(this.timer);
    if (this.srv) this.srv.close(), this.srv.closeAllConnections();
  }
  async run() {
    if (this.busy) return void (this.again = true);
    this.busy = true;
    const name = this.name;
    clearTimeout(this.timer);
    let next = 60000;
    try {
      if (this.set.cert && this.set.until > Date.now()) await this.serve().catch(() => {});
      const ip = this.address();
      if (privateIp(ip) && ip !== this.set.ip) await this.point(ip);
      if ((!this.set.cert || this.set.until < Date.now() + 30 * DAY) && Date.now() > (this.set.next || 0)) await this.renew(name);
      if (this.set.cert) await this.serve();
      if (!this.set.cert) this.say('trouble', this.set.why || '');
      else {
        // the name has to come back as this computer before any phone is sent there
        const at = await this.lookup(name).catch(() => '');
        this.live = !!at && at === this.set.ip && at === ip;
        this.say(this.live ? 'on' : 'waiting');
        if (this.live) next = 10 * 60000;
      }
    } catch (e) {
      if (this.name === name) this.say(this.live ? 'on' : 'trouble', this.live ? '' : e.message);
    }
    this.busy = false;
    if (this.gone || !this.name) return;
    if (this.again) return (this.again = false), this.run();
    this.timer = setTimeout(() => this.run(), next);
    if (this.timer.unref) this.timer.unref();
  }
  /** Aim the name at this computer. It only ever takes down an address it put up itself. */
  async point(ip) {
    this.say(this.live ? 'on' : 'name');
    const d = this.dh();
    const have = (await d.list()).filter((r) => r.record === this.name && r.type === 'A').map((r) => r.value);
    if (!have.includes(ip)) await d.add(this.name, 'A', ip);
    if (this.set.ip && this.set.ip !== ip && have.includes(this.set.ip)) await d.remove(this.name, 'A', this.set.ip);
    this.set.ip = ip;
    this.save();
  }
  async renew(name) {
    if (!this.live) this.say('cert');
    const d = this.dh();
    try {
      if (!this.set.account) this.set.account = this.vault.seal(newKey());
      const c = await getCert({
        name, accountKey: this.vault.open(this.set.account), directory: this.directory, wait: this.wait,
        put: async (n, v) => {
          await d.add(n, 'TXT', v);
          await this.ready(n, v, this.set.domain);
        },
        drop: (n, v) => d.remove(n, 'TXT', v),
      });
      if (this.name !== name) return;
      Object.assign(this.set, { cert: c.cert, pk: this.vault.seal(c.key), until: Date.parse(new crypto.X509Certificate(c.cert).validTo), next: 0, why: '' });
      this.save();
      this.fresh = true;
    } catch (e) {
      // they only allow a few tries an hour
      if (this.name !== name) return;
      this.set.next = Date.now() + 65 * 60000;
      this.set.why = e.message;
      this.save();
      if (!this.set.cert) throw e;
    }
  }
  async serve() {
    const o = { key: this.vault.open(this.set.pk), cert: this.set.cert };
    if (this.srv) {
      if (this.fresh) this.srv.setSecureContext(o);
      this.fresh = false;
      return;
    }
    const tryPort = (p) =>
      new Promise((ok, no) => {
        const s = https.createServer({ ...o, headersTimeout: 10000, requestTimeout: 15000 }, this.handler);
        s.on('tlsClientError', () => {});
        s.once('error', no);
        s.listen(p, () => ok(s));
      });
    this.srv = await tryPort(this.port).catch(() => tryPort(8743));
    this.fresh = false;
  }
}
module.exports = { Secure, dreamhost, privateIp };
