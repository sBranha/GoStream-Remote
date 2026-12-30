// Pages that aren't public yet, at /api/booth/<name>. Only for people signed in at /booth, so nothing here shows anyone else what's coming.
// The pages are locked in _preview.js with PREVIEW_KEY (32 bytes, hex), which lives in Vercel's settings.
const { signedIn, letIn, preview } = require('../booth.js');
// An installed app looking for its own update. It isn't signed in, so it brings a key that only opens the installers.
const crypto = require('crypto');
function update(req, res) {
  const want = crypto.createHmac('sha256', Buffer.from(process.env.PREVIEW_KEY_5 || '', 'hex')).update('updates').digest(), got = Buffer.from(String(req.headers['x-update-key']), 'hex');
  if (!process.env.PREVIEW_KEY_5 || got.length !== want.length || !crypto.timingSafeEqual(got, want)) return res.status(401).end();
  const name = String(req.query.page || ''), f = preview().files;
  if (!/^(slide-remote|service-check)-(latest|setup|win|mac|intel)$/.test(name) || !Object.prototype.hasOwnProperty.call(f, name)) return res.status(404).end();
  res.setHeader('Content-Type', f[name].t); return res.status(200).send(Buffer.from(f[name].b, 'base64'));
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('X-Robots-Tag', 'noindex'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin');
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).end();
  try {
    if (req.headers['x-update-key']) return update(req, res);
    if (!process.env.BOOTH_KEY || !process.env.BOOTH_PASS || !signedIn(req)) { res.setHeader('Location', '/booth'); return res.status(302).end(); }
    letIn(res); const p = preview(), name = String(req.query.page || ''), has = (o) => Object.prototype.hasOwnProperty.call(o, name);
    if (has(p.go)) {   // a download: always the newest version
      const newer = Object.keys(p.swap).find((end) => p.go[name].endsWith(end));   // or a private one that's newer
      if (newer) { res.setHeader('Location', '/api/booth/' + p.swap[newer]); return res.status(302).end(); }
      const m = await (await fetch(p.go[name])).json();
      if (!/^https:\/\/raw\.githubusercontent\.com\/sBranha\/Software-Updates\//.test(m.installerUrl || '')) throw new Error('no installer');
      res.setHeader('Location', m.installerUrl); return res.status(302).end();
    }
    if (!has(p.files)) { res.setHeader('Location', '/booth'); return res.status(302).end(); }
    const f = p.files[name]; let b = Buffer.from(f.b, 'base64');
    if (/^text\/html/.test(f.t)) {   // a newer private version gets a line at the top of that app's own page
      let h = b.toString('utf8'); const title = (/<title>([^<]*)/i.exec(h) || [])[1] || '';
      for (const q of p.patch) if (name !== q.not && title.includes(q.title)) h = h.replace(/<head[^>]*>/i, (m) => m + q.head).replace(/<body[^>]*>/i, (m) => m + q.body);
      h = h.replace(/<head[^>]*>/i, (m) => m + '<script src="/booth-lock.js"></script>');   // locks when it's left
      b = Buffer.from(h);
    }
    res.setHeader('Content-Type', f.t);
    if (!/^text\/html/.test(f.t)) res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('Accept-Ranges', 'bytes');
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');   // iPhones ask for a video in pieces
    if (r && (r[1] || r[2])) {
      const from = r[1] ? +r[1] : Math.max(0, b.length - +r[2]), to = r[1] && r[2] ? Math.min(+r[2], b.length - 1) : b.length - 1;
      if (from > to) { res.setHeader('Content-Range', 'bytes */' + b.length); return res.status(416).end(); }
      res.setHeader('Content-Range', `bytes ${from}-${to}/${b.length}`); return res.status(206).send(b.subarray(from, to + 1));
    }
    return res.status(200).send(b);
  } catch (e) { console.error(e); return res.status(500).send('Something went wrong. Try again in a minute.'); }
};
