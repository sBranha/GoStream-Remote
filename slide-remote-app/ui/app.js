'use strict';
const $ = (id) => document.getElementById(id), A = window.SlideRemoteAndroid;
const M = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.app;   // the Mac app's own window
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const keep = { get(k, d) { try { return localStorage.getItem('sr-' + k) || d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('sr-' + k, v); } catch (e) {} } };
// follow: when somebody moves to another song, go along. Off while you're looking ahead at a different one.
const S = { lists: [], list: null, items: [], raw: '', view: [], solo: null, aim: null, open: null, liveIt: null, liveEl: null, med: null, medT: 0, at: null, last: null, hold: null, layers: {}, ok: null, follow: true };
let screen = { ID: keep.get('screen', '') };   // which ProPresenter computer this iPad or window is running
let noteT = 0, token = '', me = {}, key = '', away = 0, awake = false, dead = false;   // dead: Stop was pressed, there's nothing left on the page
function note(t) { $('note').textContent = t; $('note').classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => $('note').classList.remove('on'), 2600); }

// Older Macs: their Safari has no dialog, and no gap between things in a row
(() => {
  const d = document.createElement('div'); d.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute'; d.innerHTML = '<i></i><i></i>'; document.body.appendChild(d); if (d.scrollHeight !== 1) document.documentElement.classList.add('nogap'); d.remove();
  const b = $('box'); if (b.showModal) return; document.documentElement.classList.add('nodialog'); let u = null;
  Object.defineProperty(b, 'open', { get: () => b.hasAttribute('open') });
  b.close = () => { if (!b.open) return; b.removeAttribute('open'); u.remove(); b.dispatchEvent(new Event('close')); };
  b.showModal = () => { u = document.createElement('div'); u.id = 'under'; u.onclick = () => b.close(); document.body.appendChild(u); b.setAttribute('open', ''); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') b.close(); });
})();
const put = (el, t) => { if (el.textContent !== t) el.textContent = t; };   // only touch the page when something is new

// ---------- talking to the program ----------
// key: this computer is locked and the PIN was typed. It lives in this window only, so closing the window locks it again.
const hdr = () => ({ 'X-Slide-Remote': '1', 'X-Screen': screen.ID || '', ...(key ? { 'X-Slide-Key': key } : {}) });
async function api(b) {
  let j;
  if (A) j = JSON.parse(A.api(JSON.stringify(b)));
  else { const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json', ...hdr() }, body: JSON.stringify(b) }); j = await r.json(); }
  if (j.error) throw new Error(j.error);
  return j;
}
let locking = null;   // the lock is being turned on right now: this window's key is on its way
async function pro(p, how) {
  const k0 = key;
  const c = new AbortController(), t = setTimeout(() => c.abort(), 9000);
  try {
    const r = await fetch((how ? '/do' : '/pro') + p, { method: how ? 'POST' : 'GET', headers: hdr(), signal: c.signal });
    if (r.status === 204) return null;
    const j = await r.json().catch(() => null);
    if (r.status === 401) { if (locking) await locking; if (key !== k0) return await pro(p, how); await gate(); throw Object.assign(new Error('Type the PIN.'), { out: true }); }
    if (!r.ok) throw Object.assign(new Error((j && j.error) || 'Something went wrong.'), { code: r.status });
    return j;
  } catch (e) { if (e.code || e.out) throw e; throw Object.assign(new Error("Can't reach Slide Remote. See if the computer it's on is awake, and that this is on the church network."), { lost: true }); }
  finally { clearTimeout(t); }
}
const act = (p) => pro(p, true);
function trouble(e) { if (dead) return; S.ok = !e; if (e && me.screens && !me.screens.length && me.in) e = null;   // brand new: the page already says what to do
  if ($('bad').hidden !== !e) $('bad').hidden = !e; if (e) put($('bad'), e.message); }

// ---------- which ProPresenter: center screen, side screens... ----------
function screens(l) {
  if (!l || !l.length) return; const was = screen.ID; screen = l.find((x) => x.ID === screen.ID) || l[0]; const many = l.length > 1; me.screens = l;
  $('screens').hidden = $('which').hidden = !many; put($('which'), many ? screen.Name : ''); $('screens').innerHTML = many ? l.map((x) => `<button data-id="${esc(x.ID)}" class="${x.ID === screen.ID ? 'on' : ''}" aria-pressed="${x.ID === screen.ID}">${esc(x.Name)}</button>`).join('') : '';
  if (was && was !== screen.ID) turnTo(screen);
}
/** Everything on the page belongs to one computer, so start over with the other one's */
async function turnTo(x) {
  screen = x; keep.set('screen', x.ID); round++; reading++; docs.clear(); jobs = []; pics.forEach((o) => URL.revokeObjectURL(o.url)); pics.clear(); Object.assign(S, { list: null, items: [], open: null, solo: null, aim: null, liveIt: null, med: null, at: null, last: null, hold: null, layers: {}, raw: '', follow: true, ok: null }); wasLive = ''; songs = null; own([]);
  screens(me.screens); drawItems(); showEmpty('Loading…'); $('title').textContent = ''; $('pickname').textContent = 'Loading…'; put($('nowtext'), ''); put($('nexttext'), ''); put($('nowsay'), '');
  await look(); if (screen !== x && screen.ID !== x.ID) return; if (S.ok) { groups(); await loadLists().catch(trouble); } else { showEmpty('Trying again in a moment.'); $('pickname').textContent = 'Not connected'; }
}

// ---------- the services (ProPresenter's playlists) ----------
const noId = (n) => /^(copy_)?[0-9A-F]{8}-[0-9A-F-]{20,}/i.test(n || '');
const nameOf = (i) => (noId(i.id.name) ? (i.type === 'media' ? 'Video or picture' : 'No name') : String(i.id.name || '').trim() || 'No name');
function flat(l, path, out) {
  (l || []).forEach((p) => {
    if (!p || !p.id) return; const is = (p.type || p.field_type) === 'playlist';
    if (is) out.push({ id: p.id.uuid, name: String(p.id.name).trim(), group: path });
    flat(p.children, is ? path : [path, p.id.name].filter(Boolean).join(', '), out);
  });
  return out;
}
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
async function loadLists() {
  S.lists = flat(await pro('/v1/playlists'), '', []);
  // today's service if there is one, or the one picked last
  const l = S.lists.find((x) => x.id === keep.get('list-' + screen.ID, keep.get('list', ''))) || S.lists.find((x) => x.name.toLowerCase().includes(DAYS[new Date().getDay()])) || S.lists[0];
  if (l) return openList(l, true);
  S.list = null; S.items = []; drawItems(); $('pickname').textContent = 'No services yet'; showEmpty('There are no playlists in ProPresenter yet.');
}
async function openList(l, first) {
  S.list = l; S.solo = S.open = S.liveIt = null; S.aim = null; $('pickname').textContent = l.name; $('title').textContent = l.name; S.items = []; S.view = []; drawItems(); showEmpty('Loading…'); await loadItems(); if (S.list !== l) return;
  const live = liveItem(), go = (first && live) || S.items.find((i) => i.kind !== 'header');
  if (go) goTo(go, first && go === live); else showEmpty('Nothing is in this one yet.');
}
async function loadItems() {
  const l = S.list, j = await pro('/v1/playlist/' + l.id); if (S.list !== l) return;
  S.raw = JSON.stringify(j && j.items);
  S.items = ((j && j.items) || []).filter((i) => i && i.id && !i.is_hidden).map((i) => { const p = i.presentation_info || {}; return { kind: i.type, name: nameOf(i), index: i.id.index, list: l.id, pres: p.presentation_uuid || '', arr: p.arrangement_uuid || '', uuid: i.id.uuid, pic: i.type === 'media' ? i.target_uuid || '' : '', dur: +i.duration || 0 }; });
  if (S.open && !S.solo) S.open = S.items.find((i) => same(i, S.open)) || S.items.find((i) => i.pres && i.pres === S.open.pres) || S.items.find((i) => i.kind !== 'header') || null;
  drawItems(); if (!S.solo) { if (S.items.length) build(); else showEmpty('Nothing is in this one yet.'); }
}
const same = (a, b) => !!a && !!b && (a === b || (a.pres === b.pres && a.index === b.index && a.list === b.list));
// a song can be in a service twice: the one that was tapped wins, then the one you're looking at
const placeOf = (spot) => { if (!spot) return null; const c = S.items.filter((i) => i.pres && i.pres === spot.pres); return c.find((i) => same(i, S.liveIt)) || c.find((i) => same(i, S.open)) || c[0] || null; };
const liveItem = () => (S.med ? S.items.find((i) => same(i, S.med)) || null : placeOf(S.at));
function drawItems() {
  const live = liveItem();
  $('items').innerHTML = S.items.map((i, n) => (i.kind === 'header' ? `<h2>${esc(i.name)}</h2>` : `<button data-n="${n}" class="${same(i, S.open) ? 'on ' : ''}${i === live ? 'live' : ''}"${same(i, S.open) ? ' aria-current="true"' : ''}>${esc(i.name)}</button>`)).join('');
}
function showEmpty(t) { S.view = []; $('slides').innerHTML = `<div class="empty">${esc(t)}</div>`; }

// ---------- the whole service on one page, like it is on the Mac ----------
const hue = (c) => { if (!c || c.red + c.green + c.blue < 0.02) return ''; const v = [c.red, c.green, c.blue].map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255)); return `--g:rgb(${v});--gi:${v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11 > 150 ? '#111' : '#fff'}`; };
function parts(p, arr) {   // the order they come up in: an arrangement can repeat a chorus
  const g = p.groups || [], a = (p.arrangements || []).find((x) => x.id && x.id.uuid === (arr || p.current_arrangement));
  if (a && a.groups && a.groups.length) { const m = new Map(g.map((x) => [x.uuid, x])), l = a.groups.map((u) => m.get(typeof u === 'string' ? u : u && u.uuid)); if (l.every(Boolean)) return l; }
  return g;
}
const topOf = (el) => el.getBoundingClientRect().top - $('slides').getBoundingClientRect().top;
function build() {
  const box = $('slides'), was = S.view.find((v) => v.el.isConnected && topOf(v.el) + v.el.offsetHeight > 0), off = was ? topOf(was.el) : 0;   // stay where you were
  eye.disconnect(); S.view = []; S.liveEl = null;
  const its = S.solo ? [S.solo] : S.items, isM = (i) => !!i && i.kind === 'media';
  // videos and pictures that sit right in the service go side by side, like slides
  const run = (n) => { const l = []; for (let k = n; isM(its[k]); k++) l.push(card(its[k], k)); return `<section class="med"><h2>${esc(l.length > 1 ? 'Videos and pictures' : its[n].name)}</h2><div class="grid">${l.join('')}</div></section>`; };
  box.innerHTML = (S.solo ? '<button id="back">Back to the service</button>' : '') + its.map((i, n) => (isM(i) ? (isM(its[n - 1]) ? '' : run(n)) : i.kind === 'header' ? `<h2 class="part">${esc(i.name)}</h2>` : `<section data-n="${n}"><h2>${esc(i.name)}</h2><div class="body"></div></section>`)).join('');
  box.querySelectorAll('section:not(.med), .med .s').forEach((el) => {
    if (el.classList.contains('s')) { S.view.push({ it: its[el.dataset.n], el, body: el, shape: 'm', cues: [], keys: [[el.querySelector('img').dataset.k, false]] }); eye.observe(el); return; }
    const it = S.solo || S.items[el.dataset.n], v = { it, el, body: el.lastElementChild, shape: '', cues: [], keys: [] }; S.view.push(v);
    if (docs.has(it.pres)) fill(v, docs.get(it.pres)); else v.body.innerHTML = it.pres ? '<p class="empty">Loading…</p>' : '<p class="empty">This one can’t be opened here.</p>';
  });
  const now = was && S.view.find((v) => same(v.it, was.it)); if (now && !S.aim) slideTo(box.scrollTop + topOf(now.el) - off);
  mark(); readDocs();
}
const long = (t) => (t > 0 ? Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0') : '');
const card = (i, n) => `<button class="s" data-n="${n}" aria-label="Play ${esc(i.name)}"><i><span>${esc(i.name)}</span><img alt="" data-k="@/${esc(i.pic)}/0"></i><u><b>${esc(i.name)}</b><small>${long(i.dur)}</small></u></button>`;
function fill(v, p) {
  const shape = JSON.stringify(p.groups) + v.it.arr; if (shape === v.shape) return; v.shape = shape; v.cues = []; v.keys = [];
  const cells = parts(p, v.it.arr).flatMap((g) => (g.slides || []).map((s, n) => {
    const k = v.cues.length, name = String(g.name || '').trim(), t = String(s.text || '').replace(/\r\n?|[\u2028\u2029\v]/g, '\n').trim(), l = String(s.label || '').trim(), key = slideKey(v.it.pres, k, s); v.cues.push({ t, l }); v.keys.push([key, !t && !!l]);
    return `<button class="s${s.enabled === false ? ' no' : ''}" data-i="${k}"${!t && l ? ' data-m="1"' : ''} aria-label="${esc((name ? name + ', ' : '') + 'slide ' + (k + 1) + ': ' + (t || l || 'no words'))}"><i><span>${esc(t || l || 'No words')}</span><img alt="" data-k="${esc(key)}"></i><u style="${hue(g.color)}"><em>${k + 1}</em><b>${esc(n ? '' : name)}</b><small>${esc(l)}</small></u></button>`;
  }));
  const tall = v.el.offsetHeight, above = topOf(v.el) + tall <= 0;
  v.body.innerHTML = cells.length ? '<div class="grid">' + cells.join('') + '</div>' : '<p class="empty">No slides in this one yet.</p>'; v.body.querySelectorAll('.s').forEach((b) => eye.observe(b));
  if (above && !S.aim) slideTo($('slides').scrollTop + v.el.offsetHeight - tall);   // something up there grew: what you're looking at doesn't move
}
let ours = 0, come = 0;   // come: Next, Back or a tap was just pressed, so the page goes along no matter what
function slideTo(y) { ours = Date.now(); $('slides').scrollTop = y; }
/** Bring one to the top. Ones above it may still be loading, so it's kept there until they're in or somebody scrolls. */
function goTo(it, follow) {
  come = 0; drawer(false); if (S.solo && it !== S.solo) { S.solo = null; S.aim = it; build(); }
  S.open = it; S.follow = follow; S.aim = it; $('title').textContent = it.name; drawItems(); aim(); if (S.view.length && S.view.every((v) => !v.it.pres || v.shape || !v.body.querySelector('.s') && docs.size && !/Loading/.test(v.body.textContent))) S.aim = null;   // nothing left to load, so nothing left to wait for
}
function aim() {
  const v = S.aim && S.view.find((x) => same(x.it, S.aim)); if (!v) return; slideTo($('slides').scrollTop + topOf(v.el) - 4); if (S.follow) mark(true);
}
function openSolo(i) { come = 0; S.solo = i; S.open = i; S.follow = false; S.aim = null; drawer(false); $('title').textContent = i.name; drawItems(); build(); slideTo(0); }
function readAll() { return S.view.filter((v) => v.it.pres); }
let reading = 0;
async function readDocs() {
  const mine = ++reading, all = readAll(), n = Math.max(0, all.findIndex((v) => same(v.it, S.open))), order = all.slice(n).concat(all.slice(0, n));
  for (const v of order) {
    if (docs.has(v.it.pres)) { fill(v, docs.get(v.it.pres)); continue; }
    try { const p = (await pro('/v1/presentation/' + v.it.pres)).presentation; docs.set(v.it.pres, p); if (mine !== reading || dead) return; fill(v, p); }
    catch (e) { if (mine !== reading || dead || e.out) return; if (e.code !== 404) { trouble(e); return; } v.body.innerHTML = '<p class="empty">ProPresenter can’t find this one. It may have been moved or deleted on the Mac.</p>'; }
    if (S.aim) aim(); mark();
  }
  if (S.aim) { aim(); S.aim = null; } mark();
  jobs = jobs.filter((x) => x.now);   // now the pictures nobody has scrolled to yet
  for (const v of order.concat(S.view.filter((x) => x.it.kind === 'media'))) { for (const [k, m] of v.keys) want(k, m, false); while (jobs.length > 20) { await new Promise((r) => setTimeout(r, 200)); if (mine !== reading || dead) return; pump(); } if (mine !== reading) return; }
}
// pictures go on slides that are on the screen or close to it, and come off the far ones so an iPad doesn't fill up
const eye = new IntersectionObserver((l) => l.forEach((e) => {
  const b = e.target, m = b.querySelector('img'), key = m.dataset.k; b.near = e.isIntersecting;
  if (b.near) { const o = pics.get(key); if (o && !o.gray) dress(b, m, o); want(key, !!b.dataset.m, true); } else { const j = jobs.find((x) => x.key === key); if (j) j.now = false; m.onload = null; m.removeAttribute('src'); b.classList.remove('got'); }
}), { root: $('slides'), rootMargin: '1200px 0px' });
const dress = (b, m, o) => { m.onload = () => b.classList.add('got'); m.src = o.url; };
let spying = false;
$('slides').addEventListener('scroll', () => { if (spying) return; spying = true; requestAnimationFrame(() => { spying = false; spy(); }); }, { passive: true });
['wheel', 'touchmove', 'pointerdown'].forEach((e) => $('slides').addEventListener(e, () => { S.aim = null; ours = come = 0; }, { passive: true }));
/** Somebody scrolled: say which song they're on. Scrolled away from what's up? Then don't pull them back to it. */
function spy() {
  if (Date.now() - ours < 250 || S.aim || !S.view.length) return; let v = S.view[0], t0 = topOf(v.el); for (const x of S.view) { const t = topOf(x.el); if (t <= 90 && t > t0) { v = x; t0 = t; } }
  if (Date.now() < come) S.follow = true; else if (S.liveEl && S.liveEl.isConnected) { const t = topOf(S.liveEl); S.follow = t > -S.liveEl.offsetHeight && t < $('slides').clientHeight; } else S.follow = false;
  if (!same(v.it, S.open)) { S.open = v.it; $('title').textContent = v.it.name; drawItems(); const on = $('items').querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' }); }
}

// ---------- pictures: the song you're on first, then the rest of the service, so it's there before you open it ----------
// The first time a photo or video is asked for, ProPresenter answers with a gray icon and makes the real picture after
// that. So a gray one is asked for again a few times. Until then the slide shows its name.
const pics = new Map(), docs = new Map(), again = [300, 700, 1500, 4000, 12000], OLD = 5 * 60000;
let jobs = [], busy = 0, sentAt = 0;
const hash = (t) => { let h = 5381; for (let k = 0; k < t.length; k++) h = ((h * 33) ^ t.charCodeAt(k)) >>> 0; return h.toString(36); };
const slideKey = (pres, k, s) => pres + '/' + k + '/' + hash(JSON.stringify([s.text, s.label, s.size]));   // new words, new picture
async function gray(b) { try { const m = await (window.createImageBitmap ? createImageBitmap(b) : new Promise((f, no) => { const i = new Image(), u = URL.createObjectURL(b); i.close = () => URL.revokeObjectURL(u); i.onload = () => f(i); i.onerror = no; i.src = u; })), c = document.createElement('canvas'); c.width = 32; c.height = 18; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(m, 0, 0, 32, 18); m.close(); const d = x.getImageData(0, 0, 32, 18).data; for (let k = 0; k < d.length; k += 4) if (Math.max(d[k], d[k + 1], d[k + 2]) - Math.min(d[k], d[k + 1], d[k + 2]) > 12) return false; return true; } catch (e) { return false; } }
function want(key, media, now, n = 0) {
  const have = pics.get(key), j = jobs.find((x) => x.key === key); if (have && !have.gray && Date.now() - have.t < OLD) return;
  if (j) { if (now) j.now = true; } else jobs.push({ key, media, now, n }); pump();
}
// four at once for what you're looking at, two for the rest, so there's always room for a tap to get through
function pump() {
  while (!dead) { const calm = Date.now() - sentAt > 1500, j = jobs.find((x) => x.now) || (calm ? jobs[0] : null); if (!j || busy >= (j.now ? 4 : 2)) break; jobs.splice(jobs.indexOf(j), 1); busy++; grab(j).finally(() => { busy--; pump(); }); }
}
async function grab(j) {
  const sc = screen.ID, c = new AbortController(), t = setTimeout(() => c.abort(), 9000), [pres, k, v] = j.key.split('/'); let bad = true, isGray = false;
  try {
    if (pres === '@' && !k) { bad = false; return; }
    const r = await fetch(pres === '@' ? '/pro/v1/media/' + k + '/thumbnail' : '/pro/v1/presentation/' + pres + '/thumbnail/' + k + '?v=' + v + (j.n ? '&r=' + j.n : ''), { headers: hdr(), signal: c.signal, cache: 'no-store' });
    if (r.status === 404) return;
    if (sc !== screen.ID) { bad = false; return; }   // that was the other screen's
    if (r.ok) { const b = await r.blob(); isGray = j.media && (await gray(b)); bad = isGray; if (sc !== screen.ID) { bad = false; return; } const old = pics.get(j.key); if (!isGray || !old) { pics.delete(j.key); pics.set(j.key, { url: URL.createObjectURL(b), t: Date.now(), gray: isGray }); if (old) setTimeout(() => URL.revokeObjectURL(old.url), 5000); show(j.key, isGray && j.n < again.length); } }
    while (pics.size > 1200) { const [a, o] = pics.entries().next().value; URL.revokeObjectURL(o.url); pics.delete(a); }
  } catch (e) {} finally { clearTimeout(t); }
  if (bad && j.n < again.length) setTimeout(() => want(j.key, j.media, j.now && !!cell(j.key), j.n + 1), again[j.n]);
}
const cell = (key) => $('slides').querySelector('img[data-k="' + key + '"]');
function show(key, waiting) { const o = pics.get(key); if (o && !waiting) $('slides').querySelectorAll('img[data-k="' + key + '"]').forEach((m) => { const b = m.closest('.s'); if (b.near) dress(b, m, o); }); }
setInterval(pump, 700);
let wasLive = '';
/** All of it in view, with a little room around it */
function bring(el) { const b = $('slides'), t = topOf(el), low = t + el.offsetHeight - b.clientHeight; if (t < 10) slideTo(b.scrollTop + t - 14); else if (low > -10) slideTo(b.scrollTop + Math.min(low + 14, t - 14)); }
const viewOf = (spot) => { const it = placeOf(spot); return (it && S.view.find((v) => same(v.it, it))) || (spot && S.view.find((v) => v.it.pres === spot.pres)) || null; };
function mark(jump) {
  const med = S.med && S.view.find((x) => same(x.it, S.med)), spot = med ? { pres: '@', i: med.it.index } : S.at || S.last, v = med || viewOf(spot), el = med ? med.el : v ? v.body.querySelector('.s[data-i="' + spot.i + '"]') : null, c = v && v.cues[spot.i], off = !med && (!S.at || !!(c && c.t && S.layers.slide === false));
  if (S.liveEl && S.liveEl !== el) { S.liveEl.classList.remove('live', 'off'); S.liveEl.removeAttribute('aria-current'); } S.liveEl = el;
  if (el) { el.classList.toggle('live', !off); el.classList.toggle('off', off); if (!el.hasAttribute('aria-current')) el.setAttribute('aria-current', 'true'); }
  const key = spot ? spot.i + '/' + spot.pres : ''; if (el && (jump || Date.now() < come || (key !== wasLive && S.follow))) { bring(el); if (!same(v.it, S.open)) { S.open = v.it; $('title').textContent = v.it.name; drawItems(); } } if (el || !spot) wasLive = key;
}
async function fire(it, i) {
  sentAt = Date.now(); S.aim = null;
  if (it.kind === 'media') { await act('/v1/playlist/' + it.list + '/' + it.index + '/trigger'); S.med = it; S.medT = Date.now(); S.medWas = JSON.stringify(S.at); S.hold = null; S.follow = true; come = Date.now() + 2500; drawItems(); mark(); await look(); return; }
  S.med = null; S.medT = 0;
  try { await act('/v1/presentation/' + it.pres + '/' + i + '/trigger'); }
  catch (e) { if (e.code !== 404 || !it.list) throw e; await act('/v1/playlist/' + it.list + '/' + it.index + '/trigger'); await act('/v1/presentation/active/' + i + '/trigger'); }   // some Planning Center songs have to be opened from the service first
  S.hold = { at: { pres: it.pres, i, name: it.name }, t: Date.now() + 1200 }; S.at = S.last = S.hold.at; S.liveIt = it; S.layers.slide = true; S.follow = true; come = Date.now() + 2500; drawItems(); mark(); await look();
}
async function send(i, el) {
  const v = S.view.find((x) => x.el === el || x.el === el.closest('section')); if (!v || !(v.it.pres || v.it.kind === 'media')) return; el.classList.add('sent');
  try { await fire(v.it, i); } catch (e) { note(e.message); }
  setTimeout(() => el.classList.remove('sent'), 900);
}
/** The end of a song goes on to the next one, and back from the top goes to the one before */
function beside(spot, d) {
  const m = S.med && S.items.find((i) => same(i, S.med)), it = m || placeOf(spot), v = it && S.view.find((x) => same(x.it, it)); if (!v || !(m || v.cues.length)) return null; if (m) {} else if (d > 0 ? spot.i < v.cues.length - 1 : spot.i > 0) return null;
  const l = S.view.filter((x) => x.cues.length || x.it.kind === 'media'), o = l[l.indexOf(v) + d]; return o ? { it: o.it, i: d > 0 || !o.cues.length ? 0 : o.cues.length - 1 } : null;
}

// ---------- what's up right now ----------
let round = 0;
const line = (x) => String((x && x.text) || '').trim().replace(/\s*[\r\n\u2028\u2029\v]+\s*/g, ' / ');
async function look() {
  const mine = ++round;
  try {
    const has = S.items.some((i) => i.kind === 'media'), [ix, st, la, ac] = await Promise.all([pro('/v1/presentation/slide_index'), pro('/v1/status/slide'), pro('/v1/status/layers'), has ? pro('/v1/playlist/active').catch(() => null) : null]);
    if (mine !== round || dead) return;   // a newer look is on its way
    const was = S.at, p = ix && ix.presentation_index, back = S.ok === false;
    S.at = p && p.presentation_id ? { pres: p.presentation_id.uuid, i: p.index, name: p.presentation_id.name } : null; S.layers = la || {}; trouble(null);
    // ProPresenter takes half a second to say where it is: until then, trust what was just sent
    if (S.hold) { if (Date.now() > S.hold.t || (S.at && S.at.pres === S.hold.at.pres && S.at.i === S.hold.at.i)) S.hold = null; else { S.at = S.hold.at; S.layers.slide = true; } }
    // and it forgets the spot when words are cleared, so remember it here
    if (S.at) S.last = S.at;
    // a video or picture right from the service: ProPresenter names it as the active one
    const wasM = S.med; if (has && !S.hold) { const t = JSON.stringify((ac && ac.presentation) || ''), m = S.layers.media && S.items.find((i) => i.kind === 'media' && i.uuid && t.includes(i.uuid)); if (m) S.med = m; else if (S.med && Date.now() - S.medT > 1500 && (!S.layers.media || JSON.stringify(S.at) !== S.medWas)) S.med = null; } else if (S.hold) S.med = null;
    const text = line(st && st.current), next = line(st && st.next), up = S.layers.slide !== false && !!text && !S.med;
    put($('nowsay'), up || S.med ? 'On the screen' : S.layers.media ? 'No words up. A background or video is on.' : 'Nothing is up'); put($('nowtext'), up ? text : S.med ? S.med.name : S.at || S.last ? (S.at || S.last).name : ''); const on = !S.solo && (S.at || S.med) && beside(S.at, 1); put($('nexttext'), on ? 'Next: ' + on.it.name : next ? 'Next: ' + next : ''); document.querySelector('.now').classList.toggle('up', up || !!S.med);
    if ((was && was.pres) !== (S.at && S.at.pres) || wasM !== S.med) { if (S.liveIt && !(S.at && S.at.pres === S.liveIt.pres)) S.liveIt = null; drawItems(); const l = liveItem(); if (l && S.solo && S.follow && !$('box').open && !same(l, S.solo) && l.pres !== S.solo.pres) goTo(l, true); }
    mark(); if (back) { groups(); await loadLists(); }
  } catch (e) { if (mine === round && !e.out) trouble(e); }
}
let on = false;
async function loop() { if (on) return; on = true; let n = 0; while (on && !dead) { if (!document.hidden) { await look(); if (++n % 12 === 0) { if (S.ok) await fresh(); if (n % 36 === 0) { await sameVersion(); await groups(); } } } await new Promise((r) => setTimeout(r, S.ok ? 300 : 1500)); } }
/** The computer updated itself: get its new page */
async function sameVersion() { if (A) return; try { const h = await api({ op: 'hello' }), v = h.version; me.clears = h.clears; if (h.in && JSON.stringify(h.screens) !== JSON.stringify(me.screens)) screens(h.screens); if (v && me.version && v !== me.version && !$('box').open && !($('gpin') && $('gpin').value)) location.reload(); } catch (e) {} }
setInterval(() => { if (!$('gate').hidden) sameVersion(); }, 20000);
/** Somebody changed the service or a song on the Mac */
let turn = 0;
async function fresh() {
  if (dead) return;
  try {
    const l = S.list; if (!l) return loadLists(); const j = await pro('/v1/playlist/' + l.id); if (S.list !== l) return; if (JSON.stringify(j && j.items) !== S.raw) await loadItems();
    const all = readAll(), i = S.open, o = all.length ? all[turn++ % all.length].it : null;   // the one you're on, and one more each time
    for (const x of i && o && i.pres !== o.pres ? [i, o] : [i || o]) if (x && x.pres) { const p = await pro('/v1/presentation/' + x.pres).catch((e) => { if (e.code !== 404) throw e; }); if (S.list !== l || !p) continue; docs.set(x.pres, p.presentation); S.view.forEach((v) => { if (v.it.pres === x.pres) fill(v, p.presentation); }); mark(); }
  } catch (e) { if (e.code === 404) try { S.lists = flat(await pro('/v1/playlists'), '', []); if (!S.list || !S.lists.some((x) => x.id === S.list.id)) await loadLists(); } catch (x) {} }
}

// ---------- boxes ----------
const box = (h) => { $('box').innerHTML = '<div class="in">' + h + '</div>'; if (!$('box').open) $('box').showModal(); };
const shut = () => $('box').close();
const drawer = (d) => { document.body.classList.toggle('drawer', d); $('shade').hidden = !d; };
const foot = (t = 'Close') => `<div class="row"><button type="button" data-shut>${t}</button></div>`;
async function pickBox() {
  try { S.lists = flat(await pro('/v1/playlists'), '', []); } catch (e) { return note(e.message); }
  let g = ''; box('<h2>Which service?</h2><div class="list">' + S.lists.map((l, n) => { const h = l.group !== g ? `<h3>${esc(l.group || 'Others')}</h3>` : ''; g = l.group; return h + `<button data-list="${n}" class="${S.list && l.id === S.list.id ? 'on' : ''}">${esc(l.name)}</button>`; }).join('') + '</div>' + foot());
}
let songs = null;
async function findBox() {
  box('<h2>Find a song</h2><input id="q" placeholder="Type part of the name" aria-label="Song name" autocomplete="off" enterkeyhint="search"><div class="list" id="hits" style="margin-top:12px"><p>Loading…</p></div>' + foot()); $('q').focus();
  try {
    const all = []; for (const l of (await pro('/v1/libraries')) || []) { const j = await pro('/v1/library/' + (l.uuid || (l.id && l.id.uuid))); ((j && j.items) || []).forEach((x) => all.push({ kind: 'presentation', name: String(x.name).trim(), pres: x.uuid, lib: l.name || (l.id && l.id.name) || '' })); }
    songs = all.sort((a, b) => /^songs$/i.test(b.lib) - /^songs$/i.test(a.lib) || a.name.localeCompare(b.name)); hits();
  } catch (e) { if ($('hits')) $('hits').innerHTML = `<p class="warn">${esc(e.message)}</p>`; }
}
const plain = (t) => t.toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function hits() { if (!songs || !$('hits')) return; const q = plain($('q').value), l = songs.map((s, n) => ({ s, n })).filter((x) => plain(x.s.name).includes(q)); $('hits').innerHTML = l.slice(0, 60).map((x) => `<button data-song="${x.n}">${esc(x.s.name)}${/^songs$/i.test(x.s.lib) ? '' : ` <small>${esc(x.s.lib)}</small>`}</button>`).join('') + (l.length > 60 ? '<p>Keep typing to see fewer.</p>' : '') || '<p>No match.</p>'; }

// ---------- Settings: addresses only ever show in here ----------
async function gearBox() {
  drawer(false); if (token) try { return settings(await api({ op: 'view', admin: token })); } catch (e) { token = ''; }
  try { me = await api({ op: 'hello' }); } catch (e) { return note("Can't reach Slide Remote."); }
  if (!me.admin && !me.here) return box('<h2>Settings</h2><p>Open Settings on the computer Slide Remote is installed on first, and make an Admin PIN there.</p>' + foot());
  box(`<form data-op="${me.admin ? 'unlock' : 'setadmin'}"><h2>${me.admin ? 'Admin PIN' : 'Make an Admin PIN'}</h2><p>${me.admin ? 'Settings are locked.' : '4 to 8 numbers. You need it to open Settings.'}</p><input name="pin" type="password" inputmode="numeric" maxlength="8" autocomplete="off" aria-label="Admin PIN"><p class="warn" id="why" role="alert" style="margin-top:10px"></p><div class="row"><button type="button" data-shut>Cancel</button><button class="main">OK</button></div></form>`); $('box').querySelector('input').focus();
}
let shown = null;
function settings(v) {
  shown = v; screens(v.screens.map((x) => ({ ID: x.ID, Name: x.Name })));
  const n = v.devices, y = $('box').querySelector('.scroll') ? $('box').querySelector('.scroll').scrollTop : 0;
  const one = (x, n) => `<form data-op="savepro" class="scr"><input type="hidden" name="id" value="${esc(x.ID)}"><label>Name<input name="name" value="${esc(x.Name)}" maxlength="40" autocomplete="off" placeholder="Center screen"></label><label>Address and port<input name="pro" value="${esc(x.Pro)}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="192.168.1.50:1025"></label><div class="row"><button>Save and test</button>${n > 1 ? `<button type="button" data-op="droppro" data-id="${esc(x.ID)}">Remove</button>` : ''}</div>${v.tried === x.ID ? (v.works ? '<p class="good">Saved. ProPresenter answered.</p>' : `<p class="warn">Saved, but it didn't work. ${esc(v.note)}</p>`) : ''}</form>`;
  const pin = (op, label, hint, btn) => `<form data-op="${op}"><div class="row" style="margin-top:0"><input name="pin" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password" aria-label="${label}" placeholder="${hint}"><button>${btn}</button></div></form>`;
  box(`<h2>Settings</h2><p class="warn" id="why" role="alert"></p><div class="scroll">
  <h3 style="margin-top:0">ProPresenter</h3><p>One for each ProPresenter computer. The address and port are in ProPresenter under Settings, Network.</p>${v.screens.map((x) => one(x, v.screens.length)).join('')}<div id="more">${!v.screens.length ? one({ ID: '', Name: 'ProPresenter', Pro: '' }, 0) : v.adding ? one({ ID: '', Name: '', Pro: '' }, 0) : '<button data-add>Add another ProPresenter</button>'}</div>
  <h3>Clear buttons</h3><p>${v.clears ? 'The clear buttons you made in ProPresenter are at the bottom, with Clear all.' : 'Made your own clear buttons in ProPresenter? Turn this on to use them here, in place of Clear slide and Clear media.'}</p><button data-op="clears" data-on="${v.clears ? '' : '1'}">Use my ProPresenter clear buttons: ${v.clears ? 'on' : 'off'}</button>
  <h3>Setup file</h3><p${v.loaded ? ' class="good"' : ''}>${v.loaded ? 'Your setup is loaded.' : 'Set it up once, then load the same setup on another computer or phone. PINs aren’t in the file.'}</p><div class="row">${A || !v.screens.length ? '' : '<button data-save>Save my setup</button>'}<button data-load>Load a setup file</button></div><input type="file" id="setup" hidden aria-label="Setup file">
  ${A ? '' : `<h3>iPads, phones and other computers</h3>${v.pin ? `<p>On the church network, open this in the browser and type the PIN once:</p>${v.addresses.map((a) => `<p class="addr">${esc(a)}</p>`).join('')}<p>${n ? (n === 1 ? '1 is' : n + ' are') + ' signed in.' : 'Nobody is signed in yet.'} This computer has to stay on.</p>` : '<p>Pick a PIN to turn this on. Each iPad or phone types it once.</p>'}
  ${pin('setpin', 'PIN for iPads and phones', v.pin ? 'New PIN' : '4 to 8 numbers', v.pin ? 'Change the PIN' : 'Turn it on')}${v.pin ? '<p style="margin-top:10px">A new PIN signs everybody out.</p><button data-op="pinoff">Turn iPads and phones off</button>' : ''}
  ${v.here ? `<h3>This computer</h3><div class="row" style="margin-top:0"><button data-op="startup" data-on="${v.startup ? '' : '1'}">Start with the computer: ${v.startup ? 'on' : 'off'}</button><button data-op="lock" data-on="${v.lock ? '' : '1'}">Lock this computer: ${v.lock ? 'on' : 'off'}</button><button data-op="quit">Stop Slide Remote</button></div><p style="margin-top:10px">With the lock on, this computer needs the PIN before anybody can touch a slide. It locks again when you close the window or minimize it.</p><p style="margin-top:10px">Closing the window doesn't stop it, so the iPads keep working.</p>` : ''}`}
  ${A ? '' : `<h3>Updates</h3><p${v.latest ? ' class="good"' : ''}>${v.latest ? 'You have the newest version.' : v.ready ? `Version ${esc(v.ready)} is ready. It goes on by itself when nobody is using this.` : 'It updates itself when nobody is using it.'}</p><button data-op="update">${v.ready ? 'Put it on now' : 'Check for an update'}</button>`}
  <h3>Admin PIN</h3>${pin('newadmin', 'New Admin PIN', 'New Admin PIN', 'Change it')}
  <p class="by">Slide Remote ${esc(me.version || '')}<br>Built by Steven Branham<br><a href="https://techboothapps.com" target="_blank" rel="noopener">techboothapps.com</a></p></div>${foot('Done')}`); $('box').querySelector('.scroll').scrollTop = y;
}
/** The ProPresenters in a file, for the next computer. Never a PIN. */
function saveSetup() {
  const t = JSON.stringify({ app: 'slide-remote', screens: shown.screens.map((x) => ({ Name: x.Name, Pro: x.Pro })) }, null, 1); if (M) return M.postMessage({ save: t });
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'application/json' })); a.download = 'Slide-Remote-setup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); note('Saved to your Downloads');
}
async function loadSetup(f) {
  let j; try { if (f.size > 100000) throw 0; j = JSON.parse((await f.text()).replace(/^\uFEFF/, '')); if (j.app !== 'slide-remote' || !Array.isArray(j.screens) || !j.screens.length) throw 0; } catch (e) { $('why').textContent = 'That isn’t a Slide Remote setup file.'; $('box').querySelector('.scroll').scrollTop = 0; return; }
  if (shown.screens.length && !(await sure('Load this setup?', 'It takes the place of the ProPresenters you have in here now.', 'Load it'))) return settings(shown);
  boxDo('loadsetup', { screens: j.screens });
}
async function boxDo(op, b) {
  const had = screen.ID;
  try {
    if (op === 'pinoff') { if (!(await sure('Turn iPads and phones off?', 'Everybody gets signed out. You can turn it back on with a new PIN.', 'Turn it off'))) return gearBox(); op = 'setpin'; b = { pin: '' }; }
    else if (op === 'setpin' && !b.pin) throw new Error('Type a PIN first.');
    if (op === 'quit' && !(await sure('Stop Slide Remote?', 'iPads and phones stop working until it’s opened again.', 'Stop it'))) return gearBox();
    if (op === 'droppro') { const x = shown.screens.find((y) => y.ID === b.id); if (!(await sure('Remove ' + x.Name + '?', 'You can add it back later.', 'Remove it'))) return settings(shown); }
    if (op === 'update') { $('why').textContent = ''; const u = $('box').querySelector('[data-op=update]'); u.disabled = true; u.textContent = 'Checking…'; }
    let done; if (op === 'lock') locking = new Promise((f) => (done = f));
    const v = await api({ op, ...b, admin: token }).then((x) => { if (x.key) key = x.key; return x; }).finally(() => { if (done) { locking = null; done(); } }).catch((e) => { const u = $('box').querySelector('[data-op=update]'); if (u) { u.disabled = false; u.textContent = 'Check for an update'; } throw e; });
    if (v.going) { box(`<h2>Updating to ${esc(v.going)}</h2><p>Give it a few seconds. This comes back by itself.</p>`); const was = me.version; for (let n = 0; n < 90; n++) { await new Promise((r) => setTimeout(r, 1000)); try { if ((await api({ op: 'hello' })).version !== was) return location.reload(); } catch (e) {} } box('<h2>That didn’t work</h2><p>The old version is still here. You can get the new one from techboothapps.com.</p>' + foot()); return; } if (v.token) token = v.token; if (op === 'lock') { me.lock = v.lock; $('lock').hidden = !v.lock; }
    if (op === 'quit') { on = false; dead = true; shut(); document.body.innerHTML = '<div class="empty" style="padding-top:30vh">Slide Remote is stopped. You can close this window.</div>'; return; }
    settings(v); if (op === 'savepro' && v.works && v.tried === screen.ID) loadLists().catch(trouble); if (op === 'loadsetup' && !had) turnTo(screen); if (op === 'setpin') note(v.pin ? 'PIN saved' : 'Turned off'); if (op === 'newadmin') note('Admin PIN changed'); if (op === 'clears') { me.clears = v.clears; await groups(); note(!v.clears ? 'Back to Clear slide and Clear media' : mine ? 'Your clear buttons are on' : 'ProPresenter doesn’t have any of its own yet'); } if (op === 'lock') note(v.lock ? 'The lock is on' : 'The lock is off');
  } catch (e) { if (/locked itself/.test(e.message)) { token = ''; await gearBox(); } if ($('why')) $('why').textContent = e.message; else note(e.message); }
}
function sure(h, t, y) { return new Promise((ok) => { box(`<h2>${esc(h)}</h2><p>${esc(t)}</p><div class="row"><button id="n">Cancel</button><button id="y" class="main">${esc(y)}</button></div>`); $('n').onclick = () => ok(false); $('y').onclick = () => ok(true); }); }

async function gate() {
  on = false; $('app').hidden = true; if ($('box').open) shut(); if (!$('gate').hidden) return; $('gate').hidden = false;
  try { me = await api({ op: 'hello' }); } catch (e) {}
  if (me.lock) {
    $('gate').innerHTML = `<form><img src="icon.png" alt=""><h2>Locked</h2><p>iPads and phones are still working. Type the PIN to use it on this computer.</p><input id="gpin" type="password" inputmode="numeric" maxlength="8" autocomplete="off" aria-label="PIN"><button class="main">OK</button><p id="gwhy" role="alert" style="color:#FFB4AE"></p></form>`;
    $('gate').querySelector('form').onsubmit = async (e) => { e.preventDefault(); try { key = (await api({ op: 'signin', pin: $('gpin').value })).key || ''; $('gate').innerHTML = ''; $('gate').hidden = true; begin(); } catch (x) { $('gwhy').textContent = x.message; $('gpin').value = ''; $('gpin').focus(); } }; $('gpin').focus(); return;
  }
  $('gate').innerHTML = `<form><img src="icon.png" alt=""><h2>Slide Remote</h2><p>${me.pin ? 'Type the PIN. This one remembers it.' : 'iPads and phones aren’t turned on yet. That’s in Settings, on the computer Slide Remote is installed on.'}</p>${me.pin ? '<input id="gpin" type="password" inputmode="numeric" maxlength="8" autocomplete="off" aria-label="PIN"><button class="main">OK</button>' : '<button class="main">Try again</button>'}<p id="gwhy" role="alert" style="color:#FFB4AE"></p></form>`;
  $('gate').querySelector('form').onsubmit = async (e) => { e.preventDefault(); if (!me.pin) return location.reload(); try { await api({ op: 'signin', pin: $('gpin').value }); location.reload(); } catch (x) { $('gwhy').textContent = x.message; $('gpin').value = ''; } }; if ($('gpin')) $('gpin').focus();
}

// ---------- buttons ----------
const tap = (id, f) => $(id).addEventListener('click', f);
const go = async (...l) => { try { for (const p of l) await act(p); S.follow = true; come = Date.now() + 2500; await look(); return true; } catch (e) { note(e.message); } };
async function step(d) {
  S.hold = null; const over = !S.solo && beside(S.at || S.last, d); if (over) return fire(over.it, over.i).catch((e) => note(e.message));
  if (S.med) return note(d > 0 ? 'That’s the last one.' : 'That’s the first one.');
  if (S.at) return go('/v1/trigger/' + (d > 0 ? 'next' : 'previous'));
  if (!S.last && S.open && S.open.kind === 'media' && d > 0) return fire(S.open, 0).catch((e) => note(e.message));
  // words were cleared: carry on from that spot. Nothing up yet: start the one that's open.
  const it = S.last ? placeOf(S.last) || (S.solo && S.solo.pres === S.last.pres && S.solo) || { pres: S.last.pres, name: S.last.name } : S.open && S.open.pres ? S.open : null, i = S.last ? S.last.i + d : 0; if (!it || i < 0 || (!S.last && d < 0)) return note(it ? "That's the first slide." : 'Pick something first.');
  try { await fire(it, i); } catch (e) { note(e.code === 404 ? "That's the last slide." : e.message); }
}
tap('next', () => step(1)); tap('prev', () => step(-1)); 
// The same as ProPresenter's own: Clear slide leaves the background playing, Clear media leaves the words up.
tap('cslide', () => { S.hold = null; go('/v1/clear/layer/slide'); }); tap('cmedia', () => go('/v1/clear/layer/media'));
// Or, if it's turned on in Settings, the clear buttons made in ProPresenter. Clear all always stays, and always clears everything.
let mine = '';
function own(g) {
  const h = g.map((x) => { const t = x.tint, c = t && [t.red, t.green, t.blue].every((n) => n >= 0 && n <= 1) ? ` style="border-color:rgb(${[t.red, t.green, t.blue].map((n) => Math.round(n * 255)).join()})"` : ''; return `<button data-own="${esc(x.id.uuid)}" title="${esc(x.id.name)}"${c}>${esc(x.id.name)}</button>`; }).join(''); if (h === mine) return; mine = h;
  $('own').innerHTML = h; $('clears').classList.toggle('own', !!g.length); $('clears').classList.toggle('lots', g.length > 7); const n = g.length < 4 ? 2 : g.length < 6 ? 3 : 4; [['--n', n], ['--c', n - (g.length % n)], ['--c3', 3 - (g.length % 3)]].forEach((v) => $('clears').style.setProperty(...v));
}
async function groups() {
  if (!me.clears) return own([]); const x = screen.ID; let l; try { l = await pro('/v1/clear/groups'); } catch (e) { if (e.code === 404 && x === screen.ID) own([]); return; }
  if (x === screen.ID && me.clears) own((l || []).filter((g) => g && g.id && /^[A-Za-z0-9-]{1,64}$/.test(g.id.uuid) && !/^\s*clear all\s*$/i.test(g.id.name)));
}
$('own').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { S.hold = null; go('/v1/clear/group/' + b.dataset.own + '/trigger'); } });
// a big window can still have the taskbar on top of Back and Next. Full screen covers it.
if (M) { $('full').hidden = false; tap('full', () => M.postMessage({ full: 1 })); window.srFull = (y) => put($('full'), y ? 'Exit full screen' : 'Full screen'); }
else if (document.fullscreenEnabled) { $('full').hidden = false; tap('full', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => note('Press F11 for full screen'))); document.addEventListener('fullscreenchange', () => put($('full'), document.fullscreenElement ? 'Exit full screen' : 'Full screen')); }
tap('call', async () => { S.hold = null; if (await go(...['slide', 'media', 'props', 'messages', 'announcements', 'audio'].map((l) => '/v1/clear/layer/' + l))) note('Everything is cleared'); });
tap('live', () => { if (S.med) { const i = liveItem(); if (i) { goTo(i, true); mark(true); } return; } const a = S.at || S.last; if (!a) return; const i = placeOf(a); if (i) { goTo(i, true); mark(true); } else if (S.solo && S.solo.pres === a.pres) mark(true); else { openSolo({ kind: 'presentation', name: a.name, pres: a.pres }); S.follow = true; mark(true); } });
tap('pick', pickBox); tap('find', () => { drawer(false); findBox(); }); tap('gear', gearBox); tap('menu', () => drawer(true)); tap('shade', () => drawer(false));
$('screens').addEventListener('click', (e) => { const b = e.target.closest('button'), x = b && me.screens.find((y) => y.ID === b.dataset.id); if (x && x.ID !== screen.ID) { drawer(false); turnTo(x); } });
$('items').addEventListener('click', (e) => { const b = e.target.closest('button'), i = b && S.items[b.dataset.n]; if (i) goTo(i, i === liveItem()); });
$('slides').addEventListener('click', (e) => { const b = e.target.closest('.s'); if (b) send(+b.dataset.i, b); else if (e.target.id === 'hello') gearBox(); else if (e.target.id === 'back') goTo(liveItem() || S.items.find((i) => i.kind !== 'header'), true); });
function size(z) { keep.set('size', z); $('slides').dataset.size = z; document.querySelectorAll('button[data-size]').forEach((b) => { b.classList.toggle('on', b.dataset.size === z); b.setAttribute('aria-pressed', b.dataset.size === z); }); }
document.querySelectorAll('button[data-size]').forEach((b) => b.addEventListener('click', () => { const v = S.view.find((x) => same(x.it, S.open)); size(b.dataset.size); if (S.follow) mark(true); else if (v) slideTo($('slides').scrollTop + topOf(v.el) - 4); }));
$('box').addEventListener('click', (e) => {
  if (e.target === $('box')) return shut(); const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if ('shut' in d) shut(); else if ('save' in d) saveSetup(); else if ('load' in d) $('setup').click(); else if ('add' in d) { settings({ ...shown, adding: true }); $('more').querySelector('[name=name]').focus(); }
  else if (d.list) { const l = S.lists[d.list]; shut(); drawer(false); keep.set('list-' + screen.ID, l.id); openList(l).catch((x) => note(x.message)); }
  else if (d.song) { const i = S.items.find((x) => x.pres === songs[d.song].pres); shut(); if (i) goTo(i, i === liveItem()); else openSolo(songs[d.song]); }
  else if (d.op) boxDo(d.op, d.op === 'startup' ? { startup: !!d.on } : d.op === 'lock' ? { lock: !!d.on } : d.op === 'clears' ? { clears: !!d.on } : d.op === 'droppro' ? { id: d.id } : {});
});
// leaving Settings locks it: the next person needs the Admin PIN, even if they know the one for running slides
$('box').addEventListener('close', () => { if (token) { api({ op: 'leave', admin: token }).catch(() => {}); token = ''; } });
$('box').addEventListener('submit', (e) => { e.preventDefault(); boxDo(e.target.dataset.op, Object.fromEntries(new FormData(e.target))); });
$('box').addEventListener('change', (e) => { if (e.target.id === 'setup' && e.target.files[0]) loadSetup(e.target.files[0]); });
$('box').addEventListener('input', (e) => { if (e.target.id === 'q') hits(); });
document.addEventListener('keydown', (e) => {   // arrows, space and clickers
  if ($('box').open || $('app').hidden || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; const k = e.key;
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(k)) { e.preventDefault(); $('next').click(); } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(k)) { e.preventDefault(); $('prev').click(); }
});
// locked computer: minimized or covered up for a few seconds, and it wants the PIN again
async function lockUp() { if (!me.lock || !key || dead) return; try { await api({ op: 'lockup' }); } catch (e) {} key = token = ''; location.reload(); }
tap('lock', lockUp);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { away = Date.now(); setTimeout(() => { if (document.hidden && Date.now() - away > 7500) lockUp(); }, 8000); return; }
  if (me.lock && key && away && Date.now() - away > 7500) return lockUp(); if (on) look();
});

// The taskbar on Windows: while it shows, everything stops at the top of it. When it hides, the page fills the screen again.
let barOn = false;
function barAt(b) {
  const s = window.screen, other = s.availLeft !== 0 || s.availTop !== 0, part = (b || [])[other ? 1 : 0] || 0, top = other ? s.availTop : 0, end = top + s.height;
  const over = part ? Math.min(end, document.fullscreenElement ? end : window.screenY + window.outerHeight) - (end - s.height * part) : 0, zoom = window.outerWidth / window.innerWidth;
  document.documentElement.style.setProperty('--bar', (over > 12 ? Math.ceil(over / (zoom > 1.1 || zoom < 0.9 ? zoom : 1)) : 0) + 'px');
}
async function watchBar() { if (barOn || A || !me.here || !/Windows/.test(navigator.userAgent)) return; barOn = true; for (;;) { if (!document.hidden) try { barAt((await api({ op: 'bar' })).bar); } catch (e) {} await new Promise((r) => setTimeout(r, 300)); } }

async function begin() {
  size(keep.get('size', 'm'));
  try { me = await api({ op: 'hello' }); } catch (e) { me = { in: true }; }
  watchBar(); if (!me.in) return gate(); $('lock').hidden = !me.lock;
  $('app').hidden = false; screens(me.screens); await look();
  if (S.ok) { groups(); await loadLists().catch(trouble); } if (!S.ok) { S.list = null; $('pickname').textContent = 'Not connected'; if (me.screens && me.screens.length) showEmpty('Trying again in a moment.'); else { $('pickname').textContent = 'Not set up yet'; $('slides').innerHTML = '<div class="empty"><h2>Welcome to Slide Remote</h2><p>Tell it where your ProPresenter is. It needs the address and port from ProPresenter’s settings, under Network.</p><button class="main" id="hello">Set it up</button></div>'; } }
  loop();
  if (navigator.wakeLock && !awake) { awake = true; const w = () => { if (!document.hidden) navigator.wakeLock.request('screen').catch(() => {}); }; w(); document.addEventListener('visibilitychange', w); }
}
begin();
