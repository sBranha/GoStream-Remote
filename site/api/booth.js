// The private booth list at /booth. Nothing is readable without the password.
// This repo is public, so the password (scrypt hash), the key and the starting list live in Vercel's settings, not here:
//   BOOTH_PASS = salt:hash (hex)   BOOTH_KEY = 32 bytes (hex)   BOOTH_SEED = JSON [{group, items:[{text, done}]}]
// The list is stored encrypted. Every save is a new file, because overwriting one can serve an old copy for a minute.
const { put, list, del } = require('@vercel/blob');
const crypto = require('crypto');
const PRE = 'booth/', AWAY = 10 * 6e4 /* it locks itself this long after the page is left */, KEEP = 5, MAX_ITEMS = 500, MAX_TEXT = 500, MAX_GROUP = 60;
const fails = new Map();

const key = () => Buffer.from(process.env.BOOTH_KEY, 'hex');
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b);
// The sign-in cookie is tied to the password, so changing the password signs everyone out
const sign = (t) => crypto.createHmac('sha256', key()).update('cookie|' + process.env.BOOTH_PASS + '|' + t).digest();
function seal(o) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const d = Buffer.concat([c.update(JSON.stringify(o), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64');
}
function unseal(s) {
  const b = Buffer.from(s, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
}
function signedIn(req) {
  const m = /(?:^|;\s*)booth=(\d{10,16})\.([A-Za-z0-9_-]{43})(?:;|$)/.exec(req.headers.cookie || '');
  return !!m && +m[1] > Date.now() && +m[1] < Date.now() + AWAY + 6e4 && same(Buffer.from(m[2], 'base64url'), sign(m[1]));
}
// Gone when the browser closes, and good for only a few minutes at a time. Every visit starts the few minutes over.
function letIn(res) { const t = String(Date.now() + AWAY); res.setHeader('Set-Cookie', `booth=${t}.${sign(t).toString('base64url')}; Path=/api/booth; HttpOnly; Secure; SameSite=Strict`); }
// Pages that aren't public yet (booth/[page].js serves them)
// Each bundle has its own key, so one can be replaced without the others. One that won't open is skipped.
const BUNDLES = [['PREVIEW_KEY', () => require('./_preview.js')], ['PREVIEW_KEY_3', () => require('./_preview3.js')], ['PREVIEW_KEY_4', () => require('./_preview4.js')], ['PREVIEW_KEY_5', () => require('./_preview5.js')], ['PREVIEW_KEY_5', () => require('./_preview6.js')], ['PREVIEW_KEY_5', () => require('./_preview7.js')], ['PREVIEW_KEY_5', () => require('./_preview8.js')], ['PREVIEW_KEY_5', () => require('./_preview9.js')]];
let opened;
function preview() {
  if (opened) return opened;
  const all = { pages: [], go: {}, files: {}, swap: {}, patch: [] };
  for (const [name, read] of BUNDLES) {
    try {
      const b = Buffer.from(read(), 'base64'), d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(process.env[name] || '', 'hex'), b.subarray(0, 12));
      d.setAuthTag(b.subarray(12, 28));
      const p = JSON.parse(require('zlib').gunzipSync(Buffer.concat([d.update(b.subarray(28)), d.final()])).toString('utf8'));
      all.pages.push(...p.pages); Object.assign(all.go, p.go); Object.assign(all.files, p.files); Object.assign(all.swap, p.swap); all.patch.push(...(p.patch || []));
    } catch (e) { console.error(name, e.message); }
  }
  return (opened = all);
}
const pages = () => { try { return preview().pages; } catch (e) { console.error(e); return []; } };   // the list still works without them
const newId = () => crypto.randomBytes(6).toString('hex');
async function files() { return (await list({ prefix: PRE, limit: 1000 })).blobs.sort((a, b) => (a.pathname < b.pathname ? 1 : -1)); }
async function load() {
  const all = await files();
  if (!all.length) {   // these ids must come out the same every time, until the first save
    const items = [];
    JSON.parse(process.env.BOOTH_SEED || '[]').forEach((g) => g.items.forEach((i) => items.push({ id: 'start' + items.length, group: g.group, text: i.text, done: i.done ? Date.now() : 0 })));
    return { items, all };
  }
  const r = await fetch(all[0].url); if (!r.ok) throw new Error('read ' + r.status);
  return { items: unseal(await r.text()).items, all };
}
async function save(items, all) {
  // Always sorts after the newest one, even if two servers' clocks differ
  const last = all.length ? +all[0].pathname.slice(PRE.length).split('-')[0] : 0, n = Math.max(Date.now(), last + 1);
  await put(PRE + String(n).padStart(15, '0') + '-' + crypto.randomBytes(12).toString('hex') + '.txt', seal({ items }), { access: 'public', addRandomSuffix: false, contentType: 'text/plain' });
  const old = all.slice(KEEP - 1).map((b) => b.url);
  if (old.length) await del(old).catch((e) => console.error(e));
}
const clean = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
function apply(items, b) {   // returns the new list, or null if the request makes no sense
  if (b.op === 'add') {
    const text = clean(b.text, MAX_TEXT), group = clean(b.group, MAX_GROUP) || 'To do';
    return text && items.length < MAX_ITEMS ? items.concat({ id: newId(), group, text, done: 0 }) : null;
  }
  if (!items.some((i) => i.id === b.id)) return null;
  if (b.op === 'delete') return items.filter((i) => i.id !== b.id);
  if (b.op === 'check') return items.map((i) => (i.id === b.id ? { ...i, done: b.done ? Date.now() : 0 } : i));
  if (b.op === 'edit') { const text = clean(b.text, MAX_TEXT); return text ? items.map((i) => (i.id === b.id ? { ...i, text } : i)) : null; }
  return null;
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex'); res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    if (!process.env.BOOTH_KEY || !process.env.BOOTH_PASS) return res.status(503).json({ error: 'not set up' });
    if (req.method === 'GET') {
      if (!signedIn(req)) return res.status(401).json({ error: 'sign in' });
      letIn(res); return res.status(200).json({ items: (await load()).items, pages: pages() });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'no' });
    if (!/^application\/json/i.test(req.headers['content-type'] || '')) return res.status(415).json({ error: 'no' });
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    if (b.op === 'login') {
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0], now = Date.now();
      const f = (fails.get(ip) || []).filter((t) => now - t < 9e5);
      if (f.length >= 10) return res.status(429).json({ error: 'wait' });
      const [salt, hash] = process.env.BOOTH_PASS.split(':');
      // Capitals, spaces and dashes don't matter, so it's easy to type on a phone
      const typed = String(b.password || '').slice(0, 200).toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!same(crypto.scryptSync(typed, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'))) {
        if (fails.size > 5000) fails.clear();
        f.push(now); fails.set(ip, f); return res.status(401).json({ error: 'wrong' });
      }
      fails.delete(ip);
      letIn(res);
      return res.status(200).json({ items: (await load()).items, pages: pages() });
    }
    if (b.op === 'logout') { res.setHeader('Set-Cookie', 'booth=; Path=/api/booth; Max-Age=0; HttpOnly; Secure; SameSite=Strict'); return res.status(200).json({ ok: true }); }
    if (!signedIn(req)) return res.status(401).json({ error: 'sign in' });
    letIn(res); if (b.op === 'stay') return res.status(200).json({ ok: true });
    const cur = await load(), next = apply(cur.items, b);
    if (!next) return res.status(400).json({ error: 'bad', items: cur.items });
    await save(next, cur.all);
    return res.status(200).json({ items: next });
  } catch (e) { console.error(e); return res.status(500).json({ error: 'server' }); }
};
module.exports.signedIn = signedIn; module.exports.letIn = letIn;
module.exports.preview = preview;
