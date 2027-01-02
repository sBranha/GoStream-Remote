// Headlines and alarm times for one of the private pages. See booth/news.js
const TOWNS = require('./_towns.json');
const Q = (q) => 'https://news.google.com/rss/search?hl=en-US&gl=US&ceid=US:en&q=' + encodeURIComponent(q);
const FEEDS = [
  Q('Iran strikes when:6h'), Q('Iran explosions when:12h'), Q('Iran strikes when:1d'), Q('Israel missile sirens impact when:12h'), Q('Iran missiles intercepted Gulf Kuwait UAE Saudi Qatar Bahrain Jordan when:1d'),
  Q('Hezbollah OR Houthi OR Iraq militia attack when:1d'), Q('Strait of Hormuz when:1d'),
  'https://feeds.bbci.co.uk/news/world/middle_east/rss.xml', 'https://www.aljazeera.com/xml/rss/all.xml', 'https://moxie.foxnews.com/google-publisher/world.xml',
];
const UA = { 'User-Agent': 'TechBoothApps-map/1.0 (+https://techboothapps.com)' };
// kind of country: I = Iran, L = Israel, O = anywhere else
const PLACES = [
  ['Tehran', 35.69, 51.39, 'I'], ['Mashhad', 36.30, 59.61, 'I'], ['Tabriz', 38.08, 46.29, 'I'], ['Bandar Abbas', 27.18, 56.27, 'I'], ['Fordow nuclear site', 34.885, 50.996, 'I', 'fordow|fordo'], ['Natanz nuclear site', 33.72, 51.73, 'I', 'natanz'], ['Isfahan', 32.65, 51.67, 'I', 'i?e?sfahan'], ['Shiraz', 29.59, 52.58, 'I'], ['Kermanshah', 34.31, 47.07, 'I'], ['Ahvaz', 31.32, 48.67, 'I', 'ahw?v?az'], ['Qom', 34.64, 50.88, 'I'], ['Karaj', 35.84, 50.97, 'I'], ['Damavand', 35.72, 52.06, 'I'], ['Qazvin', 36.28, 50.0, 'I'], ['Hamedan', 34.8, 48.51, 'I', 'hamed?an|hamadan'], ['Sanandaj', 35.31, 46.99, 'I'], ['Ilam', 33.64, 46.42, 'I'], ['Khorramabad', 33.49, 48.36, 'I'], ['Marivan', 35.52, 46.18, 'I'], ['Abadan', 30.34, 48.3, 'I'], ['Dezful', 32.38, 48.4, 'I'],
  ['Bushehr', 28.97, 50.84, 'I'], ['Arak', 34.09, 49.69, 'I'], ['Kharg Island', 29.24, 50.31, 'I', 'kharg'], ['Chabahar', 25.29, 60.64, 'I'], ['Qeshm Island', 26.95, 56.27, 'I', 'qeshm'], ['Larak Island', 26.86, 56.36, 'I', 'larak'], ['Abu Musa Island', 25.87, 55.03, 'I', 'abu musa'], ['Jask', 25.64, 57.77, 'I'], ['Yazd', 31.9, 54.37, 'I'], ['Kerman', 30.28, 57.08, 'I'], ['Urmia', 37.55, 45.07, 'I'], ['Zanjan', 36.68, 48.5, 'I'], ['Semnan', 35.58, 53.39, 'I'], ['Parchin', 35.52, 51.77, 'I'], ['Pickaxe Mountain', 33.7, 51.71, 'I', 'pickaxe mountain'], ['Asaluyeh', 27.48, 52.61, 'I', 'asaluyeh|south pars'], ['Zahedan', 29.5, 60.86, 'I'], ['Rasht', 37.28, 49.58, 'I'], ['Minab', 27.13, 57.08, 'I'],
  ['Tel Aviv', 32.08, 34.78, 'L'], ['Jerusalem', 31.78, 35.22, 'L'], ['Haifa', 32.79, 34.99, 'L'], ['Beersheba', 31.25, 34.79, 'L', "be'?er ?she(va|ba)"], ['Eilat', 29.56, 34.95, 'L'], ['Ashdod', 31.8, 34.65, 'L'], ['Ashkelon', 31.67, 34.57, 'L'], ['Netanya', 32.32, 34.86, 'L'], ['Dimona', 31.07, 35.03, 'L'], ['Ramat Gan', 32.07, 34.82, 'L'], ['Rishon LeZion', 31.97, 34.79, 'L', 'rishon le'], ['Petah Tikva', 32.09, 34.89, 'L', 'petah? tikva'], ['Herzliya', 32.16, 34.84, 'L'], ['Bat Yam', 32.02, 34.75, 'L'], ['Holon', 32.02, 34.78, 'L'],
  ['Amman, Jordan', 31.95, 35.93, 'O', 'amman|jordan(?! valley)'], ['Kuwait City', 29.37, 47.98, 'O', 'kuwaiti?'], ['Saudi Arabia', 24.71, 46.68, 'O', 'saudi|riyadh'], ['Dubai, UAE', 25.2, 55.27, 'O', 'dubai|uae|emirates'], ['Abu Dhabi, UAE', 24.45, 54.38, 'O', 'abu dhabi'], ['Doha, Qatar', 25.29, 51.53, 'O', 'doha|qatari?|al udeid'], ['Bahrain', 26.15, 50.55, 'O', 'bahraini?|manama'], ['Baghdad', 33.31, 44.37, 'O'], ['Erbil, Iraq', 36.19, 44.01, 'O', 'erbil'], ['Basra, Iraq', 30.51, 47.78, 'O', 'basra'], ['Beirut', 33.89, 35.5, 'O'], ['Southern Lebanon', 33.27, 35.3, 'O', 'south(ern)? lebanon'], ['Damascus', 33.51, 36.29, 'O'], ['Gaza', 31.45, 34.39, 'O'], ['Sanaa, Yemen', 15.37, 44.19, 'O', "sana'?a"], ['Hodeidah, Yemen', 14.8, 42.95, 'O', 'hod?e?i?dah?'], ['Strait of Hormuz', 26.57, 56.5, 'O', 'hormuz'], ['Cyprus', 34.9, 33.2, 'O'], ['Muscat, Oman', 23.59, 58.38, 'O', 'muscat|oman'],
].map(([n, la, lo, c, re]) => ({ n, la, lo, c, re: new RegExp('(?<![a-z])(' + (re || n).toLowerCase() + ')(?![a-z])', 'i') }));

const un = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&#x([0-9a-f]+);/gi, (m, d) => String.fromCodePoint(parseInt(d, 16))).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
function parse(xml, from) {
  const home = (/<channel>[\s\S]*?<title>([\s\S]*?)<\/title>/.exec(xml) || [])[1];
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].map(([x]) => {
    const g = (t) => { const m = new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>').exec(x); return m ? un(m[1]) : ''; };
    let src = g('source') || un(home || '').replace(/ [-–—|:].*$/, ''), t = g('title').replace(/<[^>]*>/g, '');
    if (g('source') && t.endsWith(' - ' + src)) t = t.slice(0, -src.length - 3);
    t = t.split(/\n| \| via /)[0].trim(); return { t: t.length > 200 ? t.slice(0, 197) + '…' : t, s: src.slice(0, 60), u: g('link'), w: Date.parse(g('pubDate')) || 0 };
  }).filter((i) => i.t && i.w && /^https:\/\//.test(i.u));
}
const TOPIC = /iran|israel|tehran|hezbollah|houthi|missile|drone|idf|irgc|khamenei|hormuz|gaza|lebanon|militia|air ?defen[cs]e|airspace/i;
const MAYBE = /\b(vows?|threat(en|ens|ened)|warns?|could|would|may|might|plans?|if|likely|prepar\w+|fears?|why|how|explained|explainer|opinion|analysis|history|years? ago|anniversary|football|soccer|stocks?|oil prices?|crown jewel|key hub|lawsuit|season \d)\b/i;
const DOWN = /\b(intercept\w*|shot down|shoots? down|downed|repel\w*|air defen[cs]es? (engag|respond|activat)\w*)\b/i, ALARM = /\b(sirens?|alarms?|shelter\w*|alerts?|airspace)\b/i;
const HIT = /\b(explosions?|blasts?|airstrikes?|air strikes?|bomb(ed|s|ing|ings)?|struck|hits?|impact\w*|killed|dead|damag\w+|strikes?|attack(ed|s)?|fire|targeted|drop(s|ped)|unleashed|explodes?)\b/i;
function kind(t, p) {
  if (DOWN.test(t) && p.c !== 'I') return 'i';
  if (ALARM.test(t) && p.c !== 'I' && !/impact|killed|direct hit/i.test(t)) return 'a';
  if (!HIT.test(t) || MAYBE.test(t)) return 'n';
  const near = '(explosions?|blasts?|air ?strikes?|strikes?|bomb\\w*|hits?|struck|attack\\w*|targets?|targeted|targeting|impacts?|killed|damage\\w*|rock\\w*|drop(?:s|ped)|unleashed|explodes?)', w = p.re.source;
  // The city itself has to be what got hit: "Tehran fires missiles" is about the government, not the city
  const a = new RegExp(near + "[^.;:]{0,45}?\\b(in|on|at|near|across|over|rocks?|shakes?|hits?|targets?|including|heard in)\\b[^.;:]{0,35}?" + w, 'i'), b = new RegExp(w + "[^.;:]{0,18}?\\b(hit|struck|bombed|rocked|shaken|under attack|attacked|explosions?|blasts?|strikes?)\\b", 'i');
  if (!(a.test(t) || b.test(t))) return 'n';
  return p.c === 'I' ? 's' : 'h';
}
async function get(u, ms) { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(ms || 6000) }); if (!r.ok) throw new Error(String(r.status)); return r; }
async function gather() {
  const now = Date.now(), bad = [], got = await Promise.all(FEEDS.map(async (u) => { try { return parse(await (await get(u)).text(), u); } catch (e) { bad.push(new URL(u).host + ' ' + e.message); return []; } }));
  const seen = new Set(), news = [];
  for (const i of got.flat().sort((a, b) => b.w - a.w)) {
    if (now - i.w > 864e5 || i.w > now + 6e5 || !TOPIC.test(i.t)) continue;
    const k = i.t.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 60); if (seen.has(k)) continue; seen.add(k);
    i.p = PLACES.map((p, n) => (p.re.test(i.t) ? [n, kind(i.t, p)] : 0)).filter(Boolean);
    news.push(i); if (news.length >= 600) break;
  }
  let alarms = null; const towns = [], at = {};   // each town once, then just its number
  try {
    const all = await (await get('https://api.tzevaadom.co.il/alerts-history')).json(); alarms = [];
    for (const g of all) for (const a of g.alerts || []) {
      const w = a.time * 1000; if (a.isDrill || now - w > 1728e5) continue;
      const set = []; for (const c of a.cities || []) { const t = TOWNS[c]; if (!(c in at)) at[c] = towns.push(t || [c, '', 0, 0]) - 1; set.push(at[c]); }
      if (set.length) alarms.push([w, set]);
    }
  } catch (e) { bad.push('alarms ' + e.message); }
  return { now, news, alarms, towns, bad, places: PLACES.map((p) => [p.n, p.la, p.lo, p.c]) };
}
let last, at = 0;   // one look a minute is plenty, however many windows are open
module.exports = async () => { if (!last || Date.now() - at > 45e3) { at = Date.now(); last = gather().catch((e) => { last = null; throw e; }); } return last; };
