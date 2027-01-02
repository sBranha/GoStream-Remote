// Planes in the air (adsb.lol, free and open) and how many ships are sitting at the Gulf ports (straits.live, public domain)
const UA = { 'User-Agent': 'TechBoothApps-map/1.0 (+https://techboothapps.com)' };
const SPOTS = [[32, 36], [34, 44], [35, 51], [29, 51], [25, 55], [28, 60], [22, 44], [15, 45], [36, 59]];
const json = async (u) => { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
const had = new Map();   // the last good answer for each patch of sky
let ships = null, shipsAt = 0, last, at = 0;
async function gather() {
  const bad = [], by = new Map(), all = [];
  // A few at a time: the plane site turns away anyone who asks for everything at once
  const urls = ['https://api.adsb.lol/v2/mil', ...SPOTS.map(([a, o]) => `https://api.adsb.lol/v2/lat/${a}/lon/${o}/dist/250`)];
  for (let i = 0; i < urls.length; i += 3) {
    all.push(...await Promise.all(urls.slice(i, i + 3).map(async (u) => { try { const d = await json(u); had.set(u, { at: Date.now(), d }); return d; } catch (e) { bad.push(e.message); const o = had.get(u); return o && Date.now() - o.at < 15e4 ? o.d : { ac: [] }; } })));
    if (i + 3 < urls.length) await new Promise((r) => setTimeout(r, 350));
  }
  for (const [n, d] of all.entries()) for (const a of d.ac || []) {
    if (typeof a.lat !== 'number' || a.alt_baro === 'ground' || a.t === 'TWR' || !(a.gs > 40) || a.seen_pos > 90) continue;
    by.set(a.hex, [a.hex, String(a.flight || '').replace(/@/g, '').trim(), a.t || '', +a.lat.toFixed(3), +a.lon.toFixed(3), +a.alt_baro || 0, Math.round(a.gs), Math.round(a.track || 0), n === 0 || (a.dbFlags & 1) ? 1 : 0, a.r || '', Math.round(a.seen_pos || 0)]);
  }
  if (Date.now() - shipsAt > 6e5) { shipsAt = Date.now(); try {
    const [p, v] = await Promise.all([json('https://straits.live/api/v1/ports'), json('https://straits.live/api/v1/vessels?region=hormuz')]);
    ships = { at: Date.parse(p.asOf), ports: p.ports.map((x) => [x.name, x.lat, x.lng, x.total, x.anchored, x.transit, x.degraded || x.stale ? 1 : 0]), total: v.stale ? null : v.count, tanker: v.byType && v.byType.tanker, cargo: v.byType && v.byType.cargo };
  } catch (e) { bad.push('ships ' + e.message); } }
  return { now: Date.now(), planes: [...by.values()], ships, bad };
}
module.exports = async () => { if (!last || Date.now() - at > 28e3) { at = Date.now(); last = gather().catch((e) => { last = null; throw e; }); } return last; };
