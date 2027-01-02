// Headlines and alarm times for one of the private pages. See booth/news.js
const TOWNS = require('./_towns.json');
const Q = (q) => 'https://news.google.com/rss/search?hl=en-US&gl=US&ceid=US:en&q=' + encodeURIComponent(q);
// [address, how many seconds before it's worth asking again]
const FEEDS = [
  [Q('Iran strikes when:6h'), 50], [Q('Iran explosions when:12h'), 110], [Q('Iran strikes when:1d'), 230], [Q('Israel missile sirens impact when:12h'), 110], [Q('Iran missiles intercepted Gulf Kuwait UAE Saudi Qatar Bahrain Jordan when:1d'), 170],
  [Q('Hezbollah OR Houthi OR Iraq militia attack when:1d'), 290], [Q('Strait of Hormuz when:1d'), 230],
  [Q('airstrike OR missile OR "drone attack" when:3h'), 110], [Q('explosion killed attack when:12h'), 170], [Q('Ukraine Russia drones missiles strike when:12h'), 170], [Q('Sudan OR Myanmar OR Congo OR Somalia OR Nigeria attack killed when:1d'), 290], [Q('Pakistan OR Afghanistan OR India army attack killed when:1d'), 290], [Q('Taiwan China military OR "North Korea" missile when:1d'), 290],
  [Q('Trump OR Pentagon OR "White House" says Iran OR Israel OR Russia when:6h'), 80], [Q('Putin OR Kremlin OR Beijing OR Zelensky OR NATO says strikes when:12h'), 170], [Q('Iran warns OR vows OR says when:6h'), 110], [Q('UN OR Britain OR France OR Germany OR Turkey OR Saudi condemns OR urges Iran strikes when:1d'), 230],
  ['https://feeds.bbci.co.uk/news/world/rss.xml', 110], ['https://www.aljazeera.com/xml/rss/all.xml', 110], ['https://moxie.foxnews.com/google-publisher/world.xml', 110],
];
const kept = new Map();   // what each feed said last time
const UA = { 'User-Agent': 'TechBoothApps-map/1.0 (+https://techboothapps.com)' };
// kind of country: I = Iran, L = Israel, O = anywhere else
const PLACES = [
  ['Tehran', 35.69, 51.39, 'I'], ['Mashhad', 36.30, 59.61, 'I'], ['Tabriz', 38.08, 46.29, 'I'], ['Bandar Abbas', 27.18, 56.27, 'I'], ['Fordow nuclear site', 34.885, 50.996, 'I', 'fordow|fordo'], ['Natanz nuclear site', 33.72, 51.73, 'I', 'natanz'], ['Isfahan', 32.65, 51.67, 'I', 'i?e?sfahan'], ['Shiraz', 29.59, 52.58, 'I'], ['Kermanshah', 34.31, 47.07, 'I'], ['Ahvaz', 31.32, 48.67, 'I', 'ahw?v?az'], ['Qom', 34.64, 50.88, 'I'], ['Karaj', 35.84, 50.97, 'I'], ['Damavand', 35.72, 52.06, 'I'], ['Qazvin', 36.28, 50.0, 'I'], ['Hamedan', 34.8, 48.51, 'I', 'hamed?an|hamadan'], ['Sanandaj', 35.31, 46.99, 'I'], ['Ilam', 33.64, 46.42, 'I'], ['Khorramabad', 33.49, 48.36, 'I'], ['Marivan', 35.52, 46.18, 'I'], ['Abadan', 30.34, 48.3, 'I'], ['Dezful', 32.38, 48.4, 'I'],
  ['Bushehr', 28.97, 50.84, 'I'], ['Arak', 34.09, 49.69, 'I'], ['Kharg Island', 29.24, 50.31, 'I', 'kharg'], ['Chabahar', 25.29, 60.64, 'I'], ['Qeshm Island', 26.95, 56.27, 'I', 'qeshm'], ['Larak Island', 26.86, 56.36, 'I', 'larak'], ['Abu Musa Island', 25.87, 55.03, 'I', 'abu musa'], ['Jask', 25.64, 57.77, 'I'], ['Yazd', 31.9, 54.37, 'I'], ['Kerman', 30.28, 57.08, 'I'], ['Urmia', 37.55, 45.07, 'I'], ['Zanjan', 36.68, 48.5, 'I'], ['Semnan', 35.58, 53.39, 'I'], ['Parchin', 35.52, 51.77, 'I'], ['Pickaxe Mountain', 33.7, 51.71, 'I', 'pickaxe mountain'], ['Asaluyeh', 27.48, 52.61, 'I', 'asaluyeh|south pars'], ['Zahedan', 29.5, 60.86, 'I'], ['Rasht', 37.28, 49.58, 'I'], ['Minab', 27.13, 57.08, 'I'],
  ['Tel Aviv', 32.08, 34.78, 'L'], ['Jerusalem', 31.78, 35.22, 'L'], ['Haifa', 32.79, 34.99, 'L'], ['Beersheba', 31.25, 34.79, 'L', "be'?er ?she(va|ba)"], ['Eilat', 29.56, 34.95, 'L'], ['Ashdod', 31.8, 34.65, 'L'], ['Ashkelon', 31.67, 34.57, 'L'], ['Netanya', 32.32, 34.86, 'L'], ['Dimona', 31.07, 35.03, 'L'], ['Ramat Gan', 32.07, 34.82, 'L'], ['Rishon LeZion', 31.97, 34.79, 'L', 'rishon le'], ['Petah Tikva', 32.09, 34.89, 'L', 'petah? tikva'], ['Herzliya', 32.16, 34.84, 'L'], ['Bat Yam', 32.02, 34.75, 'L'], ['Holon', 32.02, 34.78, 'L'],
  ['Amman, Jordan', 31.95, 35.93, 'O', 'amman|jordan(?! valley)'], ['Kuwait City', 29.37, 47.98, 'O', 'kuwaiti?'], ['Saudi Arabia', 24.71, 46.68, 'O', 'saudi|riyadh'], ['Dubai, UAE', 25.2, 55.27, 'O', 'dubai|uae|emirates'], ['Abu Dhabi, UAE', 24.45, 54.38, 'O', 'abu dhabi'], ['Doha, Qatar', 25.29, 51.53, 'O', 'doha|qatari?|al udeid'], ['Bahrain', 26.15, 50.55, 'O', 'bahraini?|manama'], ['Baghdad', 33.31, 44.37, 'O'], ['Erbil, Iraq', 36.19, 44.01, 'O', 'erbil'], ['Basra, Iraq', 30.51, 47.78, 'O', 'basra'], ['Beirut', 33.89, 35.5, 'O'], ['Southern Lebanon', 33.27, 35.3, 'O', 'south(ern)? lebanon'], ['Damascus', 33.51, 36.29, 'O'], ['Gaza', 31.45, 34.39, 'O'], ['Sanaa, Yemen', 15.37, 44.19, 'O', "sana'?a"], ['Hodeidah, Yemen', 14.8, 42.95, 'O', 'hod?e?i?dah?'], ['Strait of Hormuz', 26.57, 56.5, 'O', 'hormuz'], ['Cyprus', 34.9, 33.2, 'O'], ['Muscat, Oman', 23.59, 58.38, 'O', 'muscat|oman'],
].map(([n, la, lo, c, re]) => ({ n, la, lo, c, re: new RegExp('(?<![a-z])(' + (re || n).toLowerCase() + ')(?![a-z])', 'i') }));
const W = require('./_cities.json');
for (const [n, la, lo, cc, re] of W.c) PLACES.push({ n: n + ', ' + W.n[cc], la, lo, c: 'O', cc: W.n[cc], city: 1, re: new RegExp('(?<![A-Za-z])(' + (re || n.replace(/[- ]/g, '[- ]')) + ')(?![A-Za-z])', re ? 'i' : '') });
// When a headline names only the country. The pin goes in the middle and says so.
for (const [n, la, lo, re] of [['Ukraine', 49, 31.5], ['Russia', 55, 41], ['Sudan', 14.5, 29.5, '(?<!South )Sudan'], ['South Sudan', 7.5, 30], ['Syria', 35, 38.5], ['Lebanon', 33.9, 35.9], ['Yemen', 15.5, 47.5], ['Iraq', 33, 43], ['Afghanistan', 33.8, 66], ['Pakistan', 30, 69.5], ['India', 22.5, 79], ['Bangladesh', 24, 90.2], ['Myanmar', 21, 96], ['Somalia', 4.5, 45.5], ['Ethiopia', 9, 39.5], ['DR Congo', -2, 25, 'DR Congo|Congo'], ['Nigeria', 9.5, 8], ['Mali', 17, -3], ['Niger', 17, 9], ['Burkina Faso', 12.3, -1.7], ['Cameroon', 6, 12.5], ['Chad', 15, 18.7], ['Libya', 27, 17.5], ['Taiwan', 23.7, 121], ['North Korea', 40.3, 127.2], ['South Korea', 36.3, 127.9], ['Venezuela', 7.5, -66], ['Colombia', 4, -73], ['Mexico', 23.5, -102, '(?<!New )Mexico'], ['Haiti', 19, -72.5], ['Turkey', 39, 35], ['Egypt', 27, 30], ['Poland', 52, 19.5], ['Romania', 46, 25], ['West Bank', 32, 35.25]]) PLACES.push({ n: n + ' (spot not given)', la, lo, c: 'O', cc: n, land: 1, re: new RegExp('(?<![A-Za-z])(' + (re || n) + ')(?![A-Za-z])') });
// Who's talking. These go in the middle of the country.
const SAYS = '(says?|said|warns?|warned|vows?|vowed|threatens?|threatened|announces?|announced|confirms?|confirmed|claims?|urges?|urged|calls? (for|on)|condemns?|condemned|demands?|denies|denied|tells?|told|pledges?|promises?|declares?|rejects?|accuses?|insists?|hints?|hails?|slams?)';
for (const [n, la, lo, who] of [['United States', 39.5, -98.5, 'US|U\\.S\\.|United States|Trump|White House|Pentagon|CENTCOM|Rubio|Hegseth|Vance|State Department'], ['Israel', 30.9, 34.9, 'Israel|IDF|Netanyahu|Eisenkot|Israeli (PM|prime minister|army|military|minister|defen[cs]e minister)'], ['Iran', 32.3, 55.5, 'Iran|Tehran|IRGC|Khamenei|Araghchi|Ghalibaf|Qalibaf|Pezeshkian|Iran.s (Guards?|Revolutionary Guards?|president|foreign minister|army|military|parliament)'], ['Russia', 61, 90, 'Russia|Putin|Kremlin|Moscow|Lavrov|Medvedev|Peskov'], ['China', 35.5, 103, 'China|Beijing|Xi'], ['Ukraine', 48.4, 29.3, 'Ukraine|Zelenskyy?|Kyiv'], ['United Kingdom', 53, -1.5, 'UK|Britain|London|British (PM|prime minister|government)'], ['France', 46.7, 2.5, 'France|Macron|Paris'], ['Germany', 51, 10.3, 'Germany|Berlin|Merz'], ['Turkey', 38.5, 33, 'Turkey|T\u00fcrkiye|Erdo[g\u011f]an|Ankara'], ['Saudi Arabia', 22.5, 46, 'Saudi Arabia|Riyadh|Saudis?'], ['Qatar', 25.3, 51.2, 'Qatar|Doha'], ['UAE', 23.6, 54, 'UAE|Emirates'], ['Jordan', 31, 36.6, 'Jordan'], ['Iraq', 32, 44.5, 'Iraq'], ['Egypt', 26.5, 29, 'Egypt|Cairo'], ['Pakistan', 29, 67.5, 'Pakistan|Islamabad'], ['India', 21.5, 77.5, 'India|Modi|New Delhi'], ['Japan', 36.5, 138.3, 'Japan|Tokyo'], ['North Korea', 40.5, 127, 'North Korea|Pyongyang|Kim Jong Un'], ['United Nations', 40.9, -72.6, 'UN|U\\.N\\.|United Nations|IAEA|Guterres'], ['European Union', 50.3, 4.8, 'EU|European Union|NATO|von der Leyen'], ['Hezbollah', 34.2, 36.1, 'Hezbollah'], ['Houthis', 16.3, 43.7, 'Houthis?'], ['Australia', -25, 134, 'Australia|Canberra|Albanese'], ['Canada', 57, -105, 'Canada|Ottawa|Carney']])
  PLACES.push({ n: n + (/[a-z]s$/.test(n) && n !== 'United States' && n !== 'United Nations' ? ' say' : ' says'), la, lo, c: 'W', who: 1, re: new RegExp("(?<![A-Za-z'-])(" + who + ")(?![A-Za-z'\u2019]|\\.[A-Z])(?! (state )?(TV|media))(?:(?! (as|after|when|while|for|by|on|in|at|to|with|from) )[^.;:,]){0,22}?(?<![A-Za-z])" + SAYS + "(?![A-Za-z])|^(" + who + "): ") });
const SPORT = /\b(football|soccer|cricket|nba|nfl|ncaa|premier league|striker|goal|goals|bowl|match|world cup|movie|film|box office|album|heart attack|shark|accidental(ly)?|gas (leak|explosion|cylinder)|truck explosion|fireworks?|firecrackers?|foiled|obituary|lightning|workers|walkout|union|teachers|nurses|stock|stocks|shares|recipe)\b/i;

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
const TOPIC = /air ?strikes?|explosions?|blasts?|shelling|troops|militants?|gunmen|rebels?|insurgents?|bomb|warplanes?|army|military|ceasefire|kremlin|pentagon|nato\b|putin|zelensk|junta|jihadist|suicide attack|terror|nuclear|frontline|iran|israel|tehran|hezbollah|houthi|missile|drone|idf|irgc|khamenei|hormuz|gaza|lebanon|militia|air ?defen[cs]e|airspace/i;
const MAYBE = /\b(vows?|threat(en|ens|ened)|warns?|could|would|may|might|plans?|if|likely|prepar\w+|fears?|why|how|explained|explainer|opinion|analysis|history|years? ago|anniversary|football|soccer|stocks?|oil prices?|crown jewel|key hub|lawsuit|season \d)\b/i;
const DOWN = /\b(intercept\w*|shot down|shoots? down|downed|repel\w*|air defen[cs]es? (engag|respond|activat)\w*)\b/i, ALARM = /\b(sirens?|alarms?|shelter\w*|alerts?|airspace)\b/i;
const HIT = /\b(explosions?|blasts?|airstrikes?|air strikes?|bomb(ed|s|ing|ings)?|struck|hits?|impact\w*|killed|dead|damag\w+|strikes?|attack(ed|s)?|fire|targeted|drop(s|ped)|unleashed|explodes?)\b/i;
function kind(t, p) {
  if (p.who) return 'w';
  if (/\b(how|why) (does|do|did|is|are|can|us|the)\b|explained/i.test(t)) return 'n';
  if (DOWN.test(t) && p.c !== 'I') return 'i';
  if (ALARM.test(t) && p.c !== 'I' && !/impact|killed|direct hit/i.test(t)) return 'a';
  if (!HIT.test(t) || MAYBE.test(t)) return 'n';
  const near = '(explosions?|blasts?|air ?strikes?|strikes?|bomb\\w*|hits?|struck|attack\\w*|targets?|targeted|targeting|impacts?|killed|damage\\w*|rock\\w*|drop(?:s|ped)|unleashed|explodes?)', w = p.re.source;
  // The city itself has to be what got hit: "Tehran fires missiles" is about the government, not the city
  const a = new RegExp(near + "[^.;:]{0,45}?\\b(in|on|at|near|across|over|rocks?|shakes?|hits?|targets?|including|heard in)\\b[^.;:]{0,35}?" + w, 'i'), b = new RegExp(w + "[^.;:]{0,18}?\\b(hit|struck|bombed|rocked|shaken|under attack|attacked|explosions?|blasts?|strikes?)\\b", 'i');
  if (!(a.test(t) || b.test(t))) return 'n';
  return 's';
}
// Who fired, when the headline says so: the map draws a line from there
function from(t) {
  if (/\b(iran(ian)?|irgc|tehran)('s|\u2019s)?\b[^.;:]{0,40}\b(missiles?|drones?|fires?|fired|launch\w*|attack\w*|strikes? (reach|hit)|revenge)\b|\b(missiles?|drones?)\b[^.;:]{0,25}\bfrom iran\b|\bintercept\w*[^.;:]{0,20}\biranian\b/i.test(t) && !/\b(us|u\.s\.|israel\w*)\b[^.;:]{0,30}\b(strikes?|attacks?|hits?|bombs?) (on |against |in )?iran/i.test(t)) return 'Iran';
  if (/\brussian? [^.;:]{0,30}\b(missiles?|drones?|strikes?|attacks?|hits?|shelling|bombs?)\b/i.test(t) && !/\b(on|against|in|inside|deep in|hit|hits|strikes?) russia/i.test(t)) return 'Russia';
  if (/\bukrain(e|ian)('s|\u2019s)? [^.;:]{0,25}\b(drones?|missiles?|strikes?|hits?|attacks?)\b/i.test(t) && !/\b(on|against|in|hits?|strikes?) ukraine/i.test(t)) return 'Ukraine';
  if (/\bhezbollah [^.;:]{0,25}\b(rockets?|drones?|fires?|attack\w*)\b/i.test(t)) return 'Lebanon';
  if (/\bhouthis? [^.;:]{0,25}\b(missiles?|drones?|fires?|attack\w*|launch\w*)\b/i.test(t)) return 'Yemen';
  return '';
}
async function get(u, ms) { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(ms || 6000) }); if (!r.ok) throw new Error(String(r.status)); return r; }
async function gather() {
  const now = Date.now(), bad = [], got = await Promise.all(FEEDS.map(async ([u, every]) => {
    const o = kept.get(u); if (o && now - o.at < every * 1000) return o.l;
    try { const l = parse(await (await get(u)).text(), u); kept.set(u, { at: now, l }); return l; } catch (e) { bad.push(new URL(u).host + ' ' + e.message); return o ? o.l : []; }
  }));
  const seen = new Set(), news = []; let plain = 0;
  for (const i of got.flat().sort((a, b) => b.w - a.w)) {
    if (now - i.w > 864e5 || i.w > now + 6e5 || !TOPIC.test(i.t) || SPORT.test(i.t)) continue;
    const k = i.t.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 60); if (seen.has(k)) continue; seen.add(k);
    let on = PLACES.map((p, n) => (p.re.test(i.t) ? [n, kind(i.t, p)] : 0)).filter(Boolean);
    // A city beats its whole country, and who fired isn't where it landed
    const real = on.filter(([n, k]) => k !== 'n' && k !== 'w' && !PLACES[n].land), dot = new Set(real.map(([n]) => PLACES[n].cc));
    on = on.filter(([n, k]) => !PLACES[n].land || k !== 'n' && !real.length && !dot.has(PLACES[n].cc)).filter(([n, k]) => k !== 'n');
    i.p = on.slice(0, 6); const f = from(i.t); if (f) i.f = f;
    if (!i.p.length && ++plain > 220) continue;
    news.push({ ...i }); if (news.length >= 900) break;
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
  return { now, news, alarms, towns, bad, places: PLACES.map((p) => [p.n, p.la, p.lo, p.c === 'I' ? 'Iran' : p.cc || p.n.split(', ')[1] || '']) };
}
let last, at = 0;   // one look a minute is plenty, however many windows are open
module.exports = async () => { if (!last || Date.now() - at > 45e3) { at = Date.now(); last = gather().catch((e) => { last = null; throw e; }); } return last; };
