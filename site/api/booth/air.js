// Planes and ships for the private map page. Only for people signed in at /booth.
const { signedIn } = require('../booth.js'), news = require('../_air.js');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('X-Robots-Tag', 'noindex'); res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') return res.status(405).end();
  if (!process.env.BOOTH_KEY || !process.env.BOOTH_PASS || !signedIn(req)) return res.status(401).json({ error: 'sign in' });
  try { return res.status(200).json(await news()); } catch (e) { console.error(e); return res.status(500).json({ error: 'server' }); }
};
