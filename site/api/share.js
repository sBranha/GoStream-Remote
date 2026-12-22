// Share links for Stage Designer. POST a design, get an id. GET ?id= returns it. Links last 90 days.
// The storage is the free Vercel Blob allowance (1 GB), so designs are capped in size and number.
const { put, list, del, head } = require('@vercel/blob');
const crypto = require('crypto');
const DAY = 864e5, KEEP_DAYS = 90, MAX_BYTES = 2.5e6, MAX_TOTAL = 7e8, PER_HOUR = 20;
const seen = new Map();   // rough limit per visitor, per running copy of this function

function tooMany(ip) {
  const now = Date.now(), a = (seen.get(ip) || []).filter((t) => now - t < 36e5);
  if (a.length >= PER_HOUR) return true;
  a.push(now); seen.set(ip, a); if (seen.size > 5000) seen.clear();
  return false;
}
function good(d) {        // only Stage Designer designs with JPEG pictures get stored
  const jpg = (s) => typeof s === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(s);
  return d && typeof d === 'object' && d.stageDesigner === 1 && jpg(d.photo) && Array.isArray(d.items) && d.items.length <= 400 &&
    (!d.pics || Object.keys(d.pics).length <= 40 && Object.values(d.pics).every(jpg));
}
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');   // the installed program shares from its own address
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method === 'OPTIONS') return res.status(204).end();
  try {
    if (req.method === 'GET') {
      const id = String((req.query || {}).id || '');
      if (!/^[A-Za-z0-9_-]{16}$/.test(id)) return res.status(400).json({ error: 'bad link' });
      let info; try { info = await head('looks/' + id + '.json'); } catch (e) { if (e && (e.name === 'BlobNotFoundError' || /does not exist|not found/i.test(e.message || ''))) return res.status(404).json({ error: 'gone' }); throw e; }
      const r = await fetch(info.url); if (!r.ok) return res.status(404).json({ error: 'gone' });
      res.setHeader('Cache-Control', 'public, s-maxage=86400, max-age=3600'); res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.status(200).send(await r.text());
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'no' });
    if (tooMany(String(req.headers['x-forwarded-for'] || '').split(',')[0])) return res.status(429).json({ error: 'slow down' });
    const d = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!good(d)) return res.status(400).json({ error: 'not a design' });
    const text = JSON.stringify(d); if (Buffer.byteLength(text) > MAX_BYTES) return res.status(413).json({ error: 'too big' });
    const all = await list({ prefix: 'looks/', limit: 1000 }), old = [], now = Date.now(); let total = 0;
    all.blobs.forEach((b) => { if (now - new Date(b.uploadedAt) > KEEP_DAYS * DAY) old.push(b.url); else total += b.size; });
    if (old.length) await del(old);
    if (all.hasMore || total > MAX_TOTAL) return res.status(507).json({ error: 'full' });
    const id = crypto.randomBytes(12).toString('base64url');
    await put('looks/' + id + '.json', text, { access: 'public', addRandomSuffix: false, contentType: 'application/json' });
    return res.status(200).json({ id, days: KEEP_DAYS });
  } catch (e) { console.error(e); return res.status(500).json({ error: 'server' }); }
};
