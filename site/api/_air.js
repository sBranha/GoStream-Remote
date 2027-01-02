// Military planes in the air (adsb.lol, free and open) and how many ships are sitting at the Gulf ports (straits.live, public domain)
const UA = { 'User-Agent': 'TechBoothApps-map/1.0 (+https://techboothapps.com)' };
const json = async (u) => { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
const TYPES = require('./_types.json');
const had = new Map();   // the last good answer
let ships = null, shipsAt = 0, last, at = 0;
async function gather() {
  const bad = [], by = new Map(), all = [];
  const u = 'https://api.adsb.lol/v2/mil';   // military only, the whole world
  try { const d = await json(u); had.set(u, { at: Date.now(), d }); all.push(d); } catch (e) { bad.push(e.message); const o = had.get(u); if (o && Date.now() - o.at < 15e4) all.push(o.d); }
  const quiet = [];   // in the air and pinging, but not saying where
  for (const d of all) for (const a of d.ac || []) {
    const flight = String(a.flight || '').replace(/@/g, '').trim(), t = a.t || '', T = TYPES[t] || ['', ''];
    if (t === 'TWR' || a.r === 'TWR' || a.alt_baro === 'ground' || /^(TEST|0000|1111)/.test(flight) || a.hex.startsWith('~')) continue;
    const row = [a.hex, flight, t, 0, 0, +a.alt_baro || 0, Math.round(a.gs || 0), Math.round(a.track || a.true_heading || 0), 1, a.r || '', Math.round(a.seen_pos || 0), T[0], T[1], Math.round(a.baro_rate || a.geom_rate || 0), /^7[567]00$/.test(a.squawk || '') ? a.squawk : ''];
    if (typeof a.lat === 'number' && a.seen_pos < 90 && (a.gs > 40 || T[1][0] === 'H')) { row[3] = +a.lat.toFixed(3); row[4] = +a.lon.toFixed(3); by.set(a.hex, row); }
    else if (typeof a.lat !== 'number' && t && a.alt_baro > 1500) quiet.push(row);
  }
  if (Date.now() - shipsAt > 6e5) { shipsAt = Date.now(); try {
    const [p, v] = await Promise.all([json('https://straits.live/api/v1/ports'), json('https://straits.live/api/v1/vessels?region=hormuz')]);
    ships = { at: Date.parse(p.asOf), ports: p.ports.map((x) => [x.name, x.lat, x.lng, x.total, x.anchored, x.transit, x.degraded || x.stale ? 1 : 0]), total: v.stale ? null : v.count, tanker: v.byType && v.byType.tanker, cargo: v.byType && v.byType.cargo };
  } catch (e) { bad.push('ships ' + e.message); } }
  return { now: Date.now(), planes: [...by.values()], quiet, ships, bad };
}
module.exports = async () => { if (!last || Date.now() - at > 28e3) { at = Date.now(); last = gather().catch((e) => { last = null; throw e; }); } return last; };
