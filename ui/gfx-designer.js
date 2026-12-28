/* ---------- Graphics window: design and run graphics for the switcher's web page input ----------
   Uses the app's own helpers: apiCmd, $, esc, GSR.hostInfo, GSR.pin, sw. Graphics are kept on the booth computer;
   this window sends changes (gfx commands) and shows what comes back. */
/* The app's helpers (its main script keeps them in a block; it hands them over as window.GSR) */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const apiCmd = (c) => (window.GSR ? window.GSR.api(c) : Promise.resolve({ ok: false }));
let gfxState = null, gfxOpen = false, gfxSel = null, gfxMsel = new Set(), gfxView = null, gfxLiveView = null, gfxDrag = null, gfxSendT = {}, gfxMsg = '';
let gfxTab = '', gfxTplCat = 'lower', gfxOffAir = false, gfxDrafts = {}, gfxMissing = new Set(), gfxStyleClip = null, gfxSecs = new Set(['content', 'colors']), gfxWizard = false, gfxSeqEdit = null, gfxGName = null;
let gfxShowAll = false;
let gfxProForm = null; // the ProPresenter address being typed
try { gfxOffAir = localStorage.getItem('gsr-gfx-offair') === '1'; gfxShowAll = localStorage.getItem('gsr-gfx-all') === '1'; } catch (e) {}
const GFX_KINDS = [['lower', 'Lower third', 'ti-id-badge-2'], ['text', 'Text', 'ti-typography'], ['clock', 'Clock', 'ti-clock'], ['countdown', 'Countdown', 'ti-hourglass'], ['image', 'Picture / logo', 'ti-photo'], ['full', 'Full screen', 'ti-rectangle'], ['ticker', 'Ticker', 'ti-news'], ['shape', 'Shape / icon', 'ti-star'], ['qr', 'QR code', 'ti-qrcode'], ['poll', 'Poll', 'ti-chart-bar'], ['score', 'Scoreboard', 'ti-scoreboard'], ['weather', 'Weather', 'ti-cloud']];
const GFX_BUILDS = [['', 'Off (whole graphic moves together)'], ['wipe', 'Wipe open'], ['slide', 'Slide and settle'], ['pop', 'Pop with bounce'], ['rise', 'Lines rise up'], ['drop', 'Drop in'], ['draw', 'Draw on (line, then opens)'], ['type', 'Typing'], ['blur', 'Blur into focus'], ['flip', 'Flip down']];
const GFX_BUILD_OUTS = [['reverse', 'Same way back (reverse)'], ['fade', 'Fade'], ['slide', 'Slide away'], ['wipe', 'Wipe closed'], ['pop', 'Shrink away'], ['drop', 'Drop up'], ['cut', 'Cut (instantly)']];
const GFX_ANIMS = [['off-left', 'Slide all the way on / off, left side'], ['off-right', 'Slide all the way on / off, right side'], ['off-down', 'Slide all the way on / off, bottom'], ['slide-left', 'Slide in from left'], ['slide-right', 'Slide in from right'], ['slide-up', 'Slide up'], ['slide-down', 'Slide down'], ['fade', 'Fade'], ['wipe', 'Wipe'], ['pop', 'Pop (scale up)'], ['blur', 'Blur in'], ['type', 'Type in'], ['none', 'Cut (no animation)']];
const GFX_FX = [['spin', 'Spin'], ['pulse', 'Pulse'], ['bounce', 'Bounce'], ['float', 'Float'], ['wiggle', 'Wiggle'], ['shimmer', 'Shimmer'], ['glow', 'Glow'], ['breathe', 'Breathe'], ['path', 'Fly across the screen']];
const GFX_ICONS = ['star', 'heart', 'cross', 'hands', 'mic', 'play', 'video', 'photo', 'music', 'chat', 'globe', 'mail', 'at', 'phone', 'bell', 'check', 'thumb', 'fire', 'gift', 'live', 'arrow', 'pin', 'calendar'];
const GFX_EMOJI = ['⭐', '🌟', '✨', '❤️', '🔥', '🙏', '✝️', '🎉', '🎵', '🎤', '📢', '👍', '👏', '😂', '😍', '🙌', '🏆', '⚽', '🏀', '🏈', '⚾', '🎮', '📺', '🎙️', '💡', '🇺🇸'];
const GFX_KEYS = ['', 'F1', 'F2', 'F3', 'F4', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const gfxFind = (id) => gfxState && gfxState.layers.find((l) => l.id === id);
const gfxCmd = (c) => apiCmd(Object.assign({ type: 'gfx' }, c)).then((r) => { if (r && r.ok === false && r.error) { gfxMsg = r.error; gfxHead(); } return r; });
const gfxOpt = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`).join('');
const gfxBrand = () => (gfxState && gfxState.page && gfxState.page.brand) || { primary: '#ef9f27', secondary: '#d8452f', dark: '#0c0f16', light: '#ffffff', font: 'Inter, Segoe UI, Roboto, Arial, sans-serif', logo: '' };
// What to set on the switcher's Key tab for each background (the graphics page loads into MP2 as a Browser)
// The GoStream's media players show pictures and web pages, not video: graphics use pictures only (animated GIFs work)
function gfxVideoOk() { return false; }
// Only the Duet 8 ISO shows a web page by itself; the others need a computer on an HDMI input (see webInputOf in index.html)
const gfxWeb = () => (window.GSR && GSR.webInput) || 'yes';
function gfxKeyHelp(bg) {
  const w = gfxWeb();
  if (w === 'overlay' && gfxHdmiApi()) return 'The Omni 12 ISO has no web browser built in. Run this computer’s HDMI into an open input and use HDMI output, below. (Not tested on an Omni yet.)';
  if (w === 'overlay') return 'The Omni 12 ISO has no web browser built in. Run OSEE’s GoStream Overlay program on a computer plugged into HDMI In 8, choose Web Browser, type the address above, and turn on the DSK. Leave this on Transparent. (Not tested on an Omni yet.)';
  if (w === 'hdmi') {
    const p = 'The Deck and Duet have no web browser built in, so there is no MP2 or MP2K. Open this page full screen on a computer and run its HDMI into an open input. ';
    if (gfxHdmiApi()) return 'The Deck and Duet have no web browser built in, so there is no MP2 or MP2K. Run this computer’s HDMI into an open input and use HDMI output, below.';
    if (bg === 'black') return p + 'On the switcher (Key): Type Luma · Fill source and Key source = that input · Shaped Key off · start with Clip 1, Gain 99. Very dark parts get cut out too.';
    if (bg === 'transparent') return p + 'Then set Behind the graphics to Black here.';
    return p + 'On the switcher (Key): Type Chroma · Fill source = that input · pick this color as the key color.';
  }
  if (w === 'unknown') return 'If this switcher’s key menu has no MP2K, open this page full screen on a computer, run its HDMI into an input, set this to Black, and key that input (Luma). With MP2K: Type Luma · Fill source MP2 · Key source MP2K.';
  if (bg === 'transparent') return 'On the switcher (Key): Type Luma · Fill source MP2 · Key source MP2K. Same as overlays.uno: the see-through parts come from the page itself, so dark boxes and shadows stay.';
  if (bg === 'black') return 'On the switcher (Key): Type Luma · Fill source MP2 · Key source MP2. Dark parts of your graphics will be cut out too; Transparent is better.';
  return 'On the switcher (Key): Type Chroma · Fill source MP2 · pick this color as the key color. Transparent (with MP2K) gives cleaner edges.';
}
function gfxUrls(out) { const a = (GSR.hostInfo && GSR.hostInfo.addresses) || []; const port = location.port || 8733; const q = out === 2 ? '?out=2' : ''; return a.length ? a.map((x) => 'http://' + x + ':' + port + '/graphics' + q) : [location.origin + '/graphics' + q]; }
function gfxMerge(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) { a[k] = a[k] || {}; gfxMerge(a[k], b[k]); } else a[k] = b[k]; } return a; }
// what the preview shows: the booth computer's graphics, plus changes held back while editing off air
function gfxShown(s) {
  if (!s) return s;
  const out = { ...s, layers: s.layers.map((L) => { const d = gfxDrafts[L.id]; let x = d ? gfxMerge(JSON.parse(JSON.stringify(L)), d) : L; if (gfxDrag && gfxDrag.id === L.id) x = gfxMerge(JSON.parse(JSON.stringify(x)), gfxDrag.now); return x; }) };
  return out;
}
function gfxOnState(s) {
  gfxState = s;
  gfxMissing = new Set((s.links || []).filter((l) => l.missing).map((l) => l.id));
  if (!gfxOpen) return;
  if (gfxView) gfxView.update(gfxShown(s));
  if (gfxLiveView) gfxLiveView.update(s);
  const d = $('gfxdlg');
  const editing = d && document.activeElement && d.contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
  gfxHead();
  if (editing) { gfxList(); gfxLiveInfo(); return; }
  gfxRender();
}
function gfxOpenDlg() {
  gfxOpen = true;
  apiCmd({ type: 'gfx', op: 'state' }).then((r) => { if (r && r.state) { gfxState = r.state; gfxMissing = new Set((r.state.links || []).filter((l) => l.missing).map((l) => l.id)); if (!r.state.layers.length && !gfxSeenWizard()) gfxWizard = true; gfxRender(); } });
  gfxRender();
}
function gfxSeenWizard() { try { return localStorage.getItem('gsr-gfx-wizard') === '1'; } catch (e) { return false; } }

/* ---------- changes: sent soon (typing and dragging send at most every 120 ms per graphic) ---------- */
function gfxPatch(id, patch, now) {
  const L = gfxFind(id);
  if (!L) return;
  if (gfxOffAir && L.on) {
    // editing a graphic that's on screen: hold the change until Update
    gfxDrafts[id] = gfxMerge(gfxDrafts[id] || {}, JSON.parse(JSON.stringify(patch)));
    if (gfxView) gfxView.update(gfxShown(gfxState));
    gfxHead();
    return;
  }
  gfxMerge(L, JSON.parse(JSON.stringify(patch)));
  if (gfxView) gfxView.update(gfxShown(gfxState));
  const q = gfxSendT[id] || (gfxSendT[id] = { patch: {}, t: null });
  gfxMerge(q.patch, patch);
  const go = () => { const p = q.patch; q.patch = {}; q.t = null; gfxCmd({ op: 'update', id, patch: p }); };
  clearTimeout(q.t);
  if (now) go(); else q.t = setTimeout(go, 120);
}
// the same kind of change to several graphics: ones on screen wait for Update while Edit off air is on
function gfxPatchMany(list) {
  const now = [];
  list.forEach((x) => {
    const L = gfxFind(x.id);
    if (!L) return;
    if (gfxOffAir && L.on) gfxDrafts[x.id] = gfxMerge(gfxDrafts[x.id] || {}, JSON.parse(JSON.stringify(x.patch)));
    else now.push(x);
  });
  if (now.length) gfxCmd({ op: 'updateMany', list: now });
  if (now.length < list.length) { gfxMsg = 'Graphics on screen wait for Update (Edit off air).'; gfxRender(); }
}
function gfxSendDrafts(id) {
  const ids = id ? [id] : Object.keys(gfxDrafts);
  ids.forEach((k) => { const p = gfxDrafts[k]; delete gfxDrafts[k]; if (p) { const L = gfxFind(k); if (L) gfxMerge(L, JSON.parse(JSON.stringify(p))); gfxCmd({ op: 'update', id: k, patch: p }); } });
  gfxRender();
}
const gfxPath = (key, val) => { const parts = key.split('.'), patch = {}; let o = patch; parts.forEach((p, i) => { if (i === parts.length - 1) o[p] = val; else o = o[p] = {}; }); return patch; };
// a value of the selected graphic (with any held-back change)
const gfxCur = () => { const L = gfxFind(gfxSel); if (!L) return null; const d = gfxDrafts[L.id]; return d ? gfxMerge(JSON.parse(JSON.stringify(L)), d) : L; };

/* ---------- preview: drag to move, corner dot to resize, Ctrl/Shift-click to pick several ---------- */
function gfxFit() {
  const box = $('gfxprev'), st = $('gfxstage');
  if (!box || !st) return;
  const k = box.clientWidth / GFX.W;
  st.style.transform = 'scale(' + k + ')';
  box.style.height = Math.round(GFX.H * k) + 'px';
  const lb = $('gfxlivebox'), ls = $('gfxlive');
  if (lb && ls) { const k2 = lb.clientWidth / GFX.W; ls.style.transform = 'scale(' + k2 + ')'; lb.style.height = Math.round(GFX.H * k2) + 'px'; }
  gfxHandle();
}
function gfxHandle() {
  const box = $('gfxprev'), h = $('gfxrs'), h2 = $('gfxrs2');
  if (!box || !h) return;
  const L = gfxCur(), el = L && gfxView && gfxView.layerEl(L.id);
  const b = box.getBoundingClientRect();
  if (!el || L.locked) h.style.display = 'none';
  else { const r = el.getBoundingClientRect(); h.style.display = 'block'; h.style.left = r.right - b.left - 9 + 'px'; h.style.top = r.bottom - b.top - 9 + 'px'; }
  const im = el && L.bgImage && el.querySelector('.gx-side');
  if (!im || L.locked) h2.style.display = 'none';
  else { const r = im.getBoundingClientRect(); h2.style.display = 'block'; h2.style.left = r.right - b.left - 9 + 'px'; h2.style.top = r.bottom - b.top - 9 + 'px'; }
}
function gfxPick(id, e) {
  if (e.ctrlKey || e.metaKey || e.shiftKey) {
    e.preventDefault();
    if (gfxMsel.has(id)) gfxMsel.delete(id); else gfxMsel.add(id);
    if (gfxSel && gfxSel !== id) gfxMsel.add(gfxSel);
    gfxView.select(gfxSel, gfxMsel); gfxList(); gfxTools();
    return;
  }
  const was = gfxSel;
  gfxSel = id;
  if (!gfxMsel.has(id)) gfxMsel.clear();
  if (gfxView) gfxView.select(id, gfxMsel);
  if (was !== id) gfxEditor();
  gfxList(); gfxTools();
  const L = gfxCur();
  if (!L || L.locked) return;
  const k = $('gfxprev').clientWidth / GFX.W;
  e.preventDefault();
  if (e.target.classList && e.target.classList.contains('gx-side')) {
    gfxFree(L, k);
    gfxDrag = { id, mode: 'pic', sx: e.clientX, sy: e.clientY, bx0: L.bgX || 0, by0: L.bgY || 0, k, now: {} };
  } else {
    // several picked: move them together
    const group = gfxMsel.size > 1 && gfxMsel.has(id) ? [...gfxMsel].map(gfxFind).filter((x) => x && !x.locked).map((x) => ({ id: x.id, x0: x.x, y0: x.y })) : null;
    gfxDrag = { id, mode: 'move', sx: e.clientX, sy: e.clientY, x0: L.x, y0: L.y, w0: L.w, h0: L.h, k, now: {}, group };
  }
  window.addEventListener('pointermove', gfxMove);
  window.addEventListener('pointerup', gfxUp, { once: true });
}
// a picture beside or behind the box becomes "Anywhere" where it is now, the moment it is dragged or resized
function gfxFree(L, k) {
  if (L.bgPlace === 'free') return;
  const el = gfxView && gfxView.layerEl(L.id);
  if (!el) return;
  const im = el.querySelector('.gx-side'), er = el.getBoundingClientRect();
  const p = { bgPlace: 'free' };
  if (im) { const r = im.getBoundingClientRect(); p.bgX = Math.round((r.left - er.left) / k); p.bgY = Math.round((r.top - er.top) / k); p.bgSize = Math.round(r.height / k); }
  else { p.bgX = Math.round(er.width / k) + 16; p.bgY = 0; p.bgSize = Math.max(60, Math.round(er.height / k)); }
  gfxPatch(L.id, p, true);
  setTimeout(() => { gfxEditor(); gfxHandle(); }, 50);
}
function gfxResizeStart(e) {
  const L = gfxCur();
  if (!L) return;
  e.preventDefault(); e.stopPropagation();
  const k = $('gfxprev').clientWidth / GFX.W;
  const el = gfxView.layerEl(L.id);
  gfxDrag = { id: L.id, mode: 'size', sx: e.clientX, sy: e.clientY, x0: L.x, y0: L.y, w0: L.w, h0: el ? Math.round(el.getBoundingClientRect().height / k) : L.h, k, now: {} };
  window.addEventListener('pointermove', gfxMove);
  window.addEventListener('pointerup', gfxUp, { once: true });
}
function gfxPicStart(e) {
  const L = gfxCur();
  if (!L) return;
  e.preventDefault(); e.stopPropagation();
  const k = $('gfxprev').clientWidth / GFX.W;
  gfxFree(L, k);
  const im = gfxView.layerEl(L.id).querySelector('.gx-side'), ar = im && im.naturalWidth ? im.naturalHeight / im.naturalWidth : 1;
  gfxDrag = { id: L.id, mode: 'picsize', sx: e.clientX, sy: e.clientY, s0: L.bgSize || 220, ar, k, now: {} };
  window.addEventListener('pointermove', gfxMove);
  window.addEventListener('pointerup', gfxUp, { once: true });
}
function gfxMove(e) {
  const d = gfxDrag;
  if (!d) return;
  const dx = Math.round((e.clientX - d.sx) / d.k), dy = Math.round((e.clientY - d.sy) / d.k);
  const snap = (v) => (e.shiftKey ? v : Math.round(v / 8) * 8);
  if (d.mode === 'move' && d.group) {
    d.group.forEach((g) => { const L = gfxFind(g.id); if (L) { L.x = snap(g.x0 + dx); L.y = snap(g.y0 + dy); } });
    gfxView.update(gfxShown(gfxState)); gfxHandle(); return;
  }
  if (d.mode === 'pic') d.now = { bgX: snap(d.bx0 + dx), bgY: snap(d.by0 + dy) };
  else if (d.mode === 'picsize') d.now = { bgSize: Math.max(20, snap(d.s0 + Math.max(dx * d.ar, dy))) };
  else if (d.mode === 'move') {
    let x = d.x0 + dx, y = d.y0 + dy;
    // snap to the centre of the screen
    if (!e.shiftKey) {
      const cx = x + d.w0 / 2, cy = y + d.h0 / 2;
      if (Math.abs(cx - GFX.W / 2) < 14) x = Math.round(GFX.W / 2 - d.w0 / 2); else x = snap(x);
      if (Math.abs(cy - GFX.H / 2) < 14) y = Math.round(GFX.H / 2 - d.h0 / 2); else y = snap(y);
    }
    d.now = { x, y };
    const g = $('gfxguide');
    if (g) { g.classList.toggle('vx', Math.abs(x + d.w0 / 2 - GFX.W / 2) < 1); g.classList.toggle('vy', Math.abs(y + d.h0 / 2 - GFX.H / 2) < 1); }
  } else d.now = { w: Math.max(30, snap(d.w0 + dx)), h: Math.max(20, snap(d.h0 + dy)) };
  if (gfxView) gfxView.update(gfxShown(gfxState));
  gfxHandle(); gfxPos();
}
function gfxUp() {
  window.removeEventListener('pointermove', gfxMove);
  const d = gfxDrag;
  gfxDrag = null;
  const g = $('gfxguide');
  if (g) g.className = '';
  if (!d) return;
  if (d.group) { gfxCmd({ op: 'updateMany', list: d.group.map((x) => { const L = gfxFind(x.id); return { id: x.id, patch: { x: L.x, y: L.y } }; }) }); return; }
  if (Object.keys(d.now).length) gfxPatch(d.id, d.now, true);
}
function gfxPos() { const L = gfxCur(); if (!L) return; ['x', 'y', 'w', 'h', 'bgX', 'bgY', 'bgSize'].forEach((k) => { const i = document.querySelector('#gfxdlg [data-gk="' + k + '"]'); if (i && document.activeElement !== i) i.value = L[k]; }); }

/* ---------- files: upload from any screen, or browse this computer (booth computer only) ---------- */
async function gfxUpload(file, then) {
  if (!file) return;
  gfxMsg = 'Adding “' + file.name + '”… (' + Math.round(file.size / 1048576) + ' MB)';
  gfxHead();
  try {
    const r = await (await fetch('/api/gfx-file?name=' + encodeURIComponent(file.name), { method: 'POST', headers: { 'X-GSR': '1', 'X-PIN': GSR.pin, 'Content-Type': 'application/octet-stream' }, body: file })).json();
    gfxMsg = r.ok ? '' : r.error || 'Could not add that file.';
    if (r.ok && then) then(r);
  } catch (e) { gfxMsg = 'Could not add that file.'; }
  gfxHead();
}
function gfxFile(accept, then) { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => gfxUpload(i.files[0], then); i.click(); }
const GFX_ACCEPT = { image: 'image/png,image/jpeg,image/webp,image/gif', video: 'video/mp4,video/webm,video/quicktime,.mov', font: '.ttf,.otf,.woff,.woff2', media: 'image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,.mov' };
function gfxSetFile(key, id) {
  // key: a layer field (image, bgImage, video), items.N.img, shape3d.back, shape3d.faces.N, brand.logo, style.font
  if (key === 'brand.logo') { gfxCmd({ op: 'brand', brand: { logo: id } }); return; }
  const L = gfxCur();
  if (!L) return;
  let m;
  if ((m = /^items\.(\d+)\.img$/.exec(key))) { const items = JSON.parse(JSON.stringify(L.items)); if (items[+m[1]]) items[+m[1]].img = id; gfxPatch(L.id, { items }, true); }
  else if ((m = /^shape3d\.faces\.(\d)$/.exec(key))) { const f = L.shape3d.faces.slice(); f[+m[1]] = id; gfxPatch(L.id, { shape3d: { faces: f } }, true); }
  else if (key === 'style.font') { const all = [...(gfxState.fonts || []), ...(gfxState.links || [])]; const f = all.find((x) => x.id === id); gfxPatch(L.id, { style: { font: f && f.family ? f.family : 'gfx-' + id.slice(0, 8) } }, true); }
  else gfxPatch(L.id, gfxPath(key, id), true);
  setTimeout(gfxEditor, 80);
}
function gfxBrowse(key, kind) {
  gfxMsg = 'Pick the file in the window that opened…'; gfxHead();
  apiCmd({ type: 'gfx', op: 'pickLocal', kind }).then((r) => {
    gfxMsg = r && r.ok === false ? r.error || '' : '';
    gfxHead();
    if (r && r.files && r.files[0]) gfxSetFile(key, r.files[0].id);
  });
}
function gfxLibrary(kinds) {
  const s = gfxState || {};
  const all = [...(s.images || []).map((x) => ({ ...x, kind: x.kind || (/\.(mp4|webm|mov)$/.test(x.id) ? 'video' : 'image') })), ...(s.links || [])];
  return all.filter((x) => kinds.includes(x.kind));
}
// graphics that use a file (picture, video, font, list picture...)
function gfxUsersOf(id) {
  const l = (gfxState.links || []).find((x) => x.id === id);
  return (gfxState.layers || []).filter((L) => { const j = JSON.stringify(L); return j.includes('"' + id + '"') || (l && l.family && j.includes('"' + l.family + '"')); });
}
// a picture / video chooser: the library, Upload…, Browse this computer…
function gfxPicker(label, key, cur, kinds) {
  const list = gfxLibrary(kinds);
  const opts = [['', '(none)']].concat(list.map((x) => [x.id, (x.path ? '📁 ' : '') + x.name + (gfxMissing.has(x.id) ? ' (file not found)' : '')]));
  const k = kinds.includes('video') && kinds.includes('image') ? 'media' : kinds[0];
  const miss = cur && gfxMissing.has(cur) ? '<p class="hint warn">That file was moved or renamed on this computer: browse to it again.</p>' : '';
  return `<label class="gf"><span>${label}</span><select data-gfile="${esc(key)}">${gfxOpt(opts, cur || '')}</select></label><div class="rrow gsmall"><button data-a="upload" data-key="${esc(key)}" data-kind="${k}">Upload…</button><button data-a="browse" data-key="${esc(key)}" data-kind="${k}" title="Use a file on the booth computer where it is (not copied)">Browse this computer…</button></div>${miss}`;
}

/* ---------- the list of graphics, grouped ---------- */
function gfxList() {
  const ul = $('gfxlist');
  if (!ul || !gfxState) return;
  if (document.activeElement && document.activeElement.id === 'gfxgname') return;
  const row = (L) => {
    const k = GFX_KINDS.find((x) => x[0] === L.kind) || [];
    return `<div class="gfxrow ${L.id === gfxSel ? 'sel' : ''} ${gfxMsel.has(L.id) ? 'msel' : ''}" data-gsel="${L.id}"><input type="checkbox" class="gtick" data-gck="${L.id}" ${gfxMsel.has(L.id) ? 'checked' : ''} aria-label="Pick ${esc(L.name)}" title="Pick several: group, line up, paste a style"><button class="gon ${L.on ? 'on-green' : ''}" data-gtog="${L.id}" aria-pressed="${L.on}">${L.on ? 'On' : 'Off'}</button>
     <span class="gname"><i class="ti ${k[2] || ''}" aria-hidden="true"></i> ${esc(L.name)}${L.hotkey ? ` <kbd>${esc(L.hotkey)}</kbd>` : ''}${gfxDrafts[L.id] ? ' <em class="gdraft">changed</em>' : ''}${L.locked ? ' 🔒' : ''}</span><button class="gsm" data-gup="${L.id}" title="Move up (in front)" aria-label="Move up">▲</button><button class="gsm" data-gdown="${L.id}" title="Move down (behind)" aria-label="Move down">▼</button></div>`;
  };
  const all = gfxState.layers.slice().reverse(), groups = [...new Set(all.map((L) => L.group).filter(Boolean))];
  const gk = gfxState.page.groupKeys || {};
  let h = groups.map((g) => {
    const ls = all.filter((L) => L.group === g), on = ls.every((L) => L.on);
    const allT = ls.every((L) => gfxMsel.has(L.id));
    return `<div class="gfxgrp"><div class="gfxgh"><input type="checkbox" class="gtick" data-gckgrp="${esc(g)}" ${allT ? 'checked' : ''} aria-label="Pick the whole ${esc(g)} group" title="Pick the whole group"><span class="gname"><i class="ti ti-stack-2" aria-hidden="true"></i> ${esc(g)}${gk[g] ? ` <kbd>${esc(gk[g])}</kbd>` : ''}</span><button class="${on ? 'on-red' : 'on-green'}" data-ggrp="${esc(g)}" data-gon="${on ? 0 : 1}">${on ? 'Hide group' : 'Show group'}</button></div>${ls.map(row).join('')}</div>`;
  }).join('');
  h += all.filter((L) => !L.group).map(row).join('');
  const n = gfxMsel.size;
  const top = all.length ? (n ? `<div class="gfxgbar"><b>${n} picked</b><input type="text" id="gfxgname" list="gfxgroups2" placeholder="Group name" value="${esc(gfxGName != null ? gfxGName : groups[0] || '')}"><datalist id="gfxgroups2">${groups.map((g) => `<option value="${esc(g)}">`).join('')}</datalist><div class="rrow"><button class="on-green" data-a="groupit">Put in group</button><button data-a="ungroup">Take out of group</button><button data-a="untick">Clear</button><button class="on-red" data-a="delpicked">Delete ${n}</button></div></div>` : `<p class="hint" style="margin:0 0 6px">Tick graphics (or Ctrl-click them in the preview) to group them, line them up, paste a style or delete them.</p>`) : '';
  const allOn = all.length && all.every((L) => gfxMsel.has(L.id));
  const tickAll = all.length ? `<label class="gfxtickall"><input type="checkbox" data-a="tickall" ${allOn ? 'checked' : ''}> Tick all (${all.length})</label>` : '';
  ul.innerHTML = (all.length ? `<div class="gfxsticky">${tickAll}${top}</div>` : '') + h || '<p class="hint">Add a graphic or pick a template to start.</p>';
}

/* ---------- the editor for the picked graphic ---------- */
function gfxSec(id, title, body) { return `<details class="gsecd" data-sec="${id}" ${gfxSecs.has(id) ? 'open' : ''}><summary>${title}</summary><div class="gsecb">${body}</div></details>`; }
function gfxEditor() {
  const ed = $('gfxed');
  if (!ed || !gfxState) return;
  const L = gfxCur();
  if (!L) { ed.innerHTML = '<p class="hint">Pick a graphic in the list or on the preview, add one, or pick a template under the preview.</p>'; return; }
  const S = L.style, k = L.kind;
  const f = (lab, html, cls) => `<label class="gf ${cls || ''}"><span>${lab}</span>${html}</label>`;
  const num = (key, v, min, max, step) => `<input type="number" data-gk="${key}" value="${v}" min="${min}" max="${max}" step="${step || 1}">`;
  const col = (key, v) => `<input type="color" data-gk="${key}" value="${v || '#000000'}">`;
  const chk = (key, v, lab) => `<label class="gchk"><input type="checkbox" data-gk="${key}" ${v ? 'checked' : ''}> ${lab}</label>`;
  const rng = (key, v, min, max, step, lab) => f(`${lab} <b>${v}</b>`, `<input type="range" data-gk="${key}" min="${min}" max="${max}" step="${step}" value="${v}">`);
  const sel = (key, list, v) => `<select data-gk="${key}">${gfxOpt(list, v)}</select>`;
  const txt = (key, v, ph) => `<input type="text" data-gk="${key}" value="${esc(v || '')}" placeholder="${esc(ph || '')}">`;
  const area = (key, v) => `<textarea data-gk="${key}" rows="2">${esc(v || '')}</textarea>`;
  const draft = gfxDrafts[L.id];
  let h = `<div class="rrow"><button class="gbig ${L.on ? 'on-red' : 'on-green'}" data-gtog="${L.id}">${L.on ? 'Hide' : 'Show'}</button><button data-gdup="${L.id}">Duplicate</button><button data-gdel="${L.id}">Delete</button></div>`;
  if (draft) h += `<div class="gdraftbar">Changes held back while it's on screen. <button class="on-green" data-a="sendDraft" data-id="${L.id}">Update</button><button data-a="dropDraft" data-id="${L.id}">Undo changes</button></div>`;
  h += f('Name', txt('name', L.name));

  // ----- content -----
  let c = '';
  const textKinds = ['lower', 'text', 'full'];
  const ly = !!(L.lyrics && L.lyrics.on);
  if (k === 'text' || k === 'lower') c += chk('lyrics.on', ly, 'Show the live ProPresenter slide');
  if (ly) c += f('Lines', sel('lyrics.lines', [['keep', 'Same lines as the slide'], ['join', 'Run the lines together']], L.lyrics.lines)) + chk('lyrics.verse', L.lyrics.verse !== false, 'Bible verses: small verse number, reference on the right') + chk('lyrics.caps', L.lyrics.caps, 'Songs in CAPITALS (Bible verses stay normal)') + `<p class="hint" style="margin:0">The words follow whoever clicks slides in ProPresenter. A blank slide takes them down. For something behind the words, use <b>Colors and box</b>, or <b>Pictures → Extra picture</b>.</p>`;
  if (!ly && textKinds.includes(k) && !(L.items.length && (L.listMode !== 'cycle' || k === 'lower'))) c += f(k === 'lower' ? 'Name / top line' : 'Top line', area('text.line1', L.text.line1)) + f(k === 'lower' ? 'Title / second line' : 'Second line', area('text.line2', L.text.line2));
  if (k === 'lower' || k === 'text') c += gfxLayoutPick(L);
  if (k === 'clock') c += f('Layout', sel('clock.layout', [['box', 'Time in a box'], ['date', 'Time with date under it'], ['analog', 'Analog dial']], L.clock.layout)) + chk('clock.h24', L.clock.h24, '24-hour') + chk('clock.seconds', L.clock.seconds, 'Seconds') + chk('clock.date', L.clock.date, 'Date under the time');
  if (k === 'countdown' || k === 'score') c += gfxCdEditor(L, f, sel, chk, txt, col, num);
  if (k === 'ticker') c += f('Label box', txt('ticker.label', L.ticker.label, 'NEWS')) + `<div class="g2">${f('Label color', col('ticker.labelBg', L.ticker.labelBg))}${f('Label text', col('ticker.labelColor', L.ticker.labelColor))}</div>` + rng('ticker.speed', L.ticker.speed, 20, 400, 5, 'Speed (pixels a second)') + f('Between headlines', txt('ticker.sep', L.ticker.sep)) + chk('ticker.clock', L.ticker.clock, 'Clock at the end') + chk('ticker.temp', L.ticker.temp, 'Temperature at the end (set the town under More → Weather)');
  if (k === 'shape') c += f('Shape', sel('shape.t', [['rect', 'Rectangle'], ['circle', 'Circle'], ['line', 'Line'], ['arrow', 'Arrow'], ['icon', 'Icon'], ['emoji', 'Emoji / sticker']], L.shape.t)) + (L.shape.t === 'icon' ? `<div class="gicons">${GFX_ICONS.map((n) => `<button data-a="icon" data-v="${n}" class="${L.shape.icon === n ? 'on-green' : ''}" title="${n}">${GFX.ICONS[n] ? `<svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="${GFX.ICONS[n]}"/></svg>` : n}</button>`).join('')}</div>` : '') + (L.shape.t === 'emoji' ? `<div class="gicons">${GFX_EMOJI.map((e) => `<button data-a="emoji" data-v="${e}" class="${L.shape.emoji === e ? 'on-green' : ''}">${e}</button>`).join('')}</div>${f('Or type / paste one', txt('shape.emoji', L.shape.emoji))}` : '');
  if (k === 'qr') c += f('Link or text', txt('qr.text', L.qr.text, 'https://…')) + f('Caption', txt('text.line1', L.text.line1)) + `<div class="g2">${f('Dots', col('qr.dark', L.qr.dark))}${f('Background', col('qr.light', L.qr.light))}</div>`;
  if (k === 'poll') c += f('Question', txt('poll.question', L.poll.question));
  if (k === 'score') c += `<div class="g2">${f('Team 1', txt('score.a', L.score.a))}${f('Color', col('score.ca', L.score.ca))}${f('Team 2', txt('score.b', L.score.b))}${f('Color', col('score.cb', L.score.cb))}</div><div class="rrow gscore"><b>${esc(L.score.a)} ${L.score.sa}</b><button data-a="score" data-t="a" data-v="1">+1</button><button data-a="score" data-t="a" data-v="-1">−1</button><b>${esc(L.score.b)} ${L.score.sb}</b><button data-a="score" data-t="b" data-v="1">+1</button><button data-a="score" data-t="b" data-v="-1">−1</button></div>` + f('Period', txt('score.period', L.score.period, '1st'));
  if (k === 'weather') c += `<p class="hint" style="margin:0">Shows the temperature for the town set under <b>More → Weather</b>.</p>` + f('Second line (empty = town name, - = none)', txt('text.line2', L.text.line2));
  if (!ly && ['lower', 'text', 'image', 'ticker', 'poll'].includes(k)) c += gfxListEditor(L, f, sel, num);
  h += gfxSec('content', 'Content', c);

  // ----- colours and box -----
  let cl = '';
  if (k !== 'image') cl += `<div class="g2">${f(k === 'countdown' ? 'Numbers' : 'Text', col('style.color', S.color))}${f(k === 'countdown' ? 'Label' : 'Line 2', col('style.color2', S.color2))}</div>`;
  cl += `<div class="g2">${f(k === 'full' ? 'Background' : 'Box', col('style.bg', S.bg))}${f('Gradient to', `<div class="rrow gtight">${col('style.bg2', S.bg2 || S.bg)}<label class="gchk"><input type="checkbox" data-a="grad" ${S.bg2 ? 'checked' : ''}> on</label></div>`)}</div>`;
  if (S.bg2) cl += rng('style.gradAngle', S.gradAngle, 0, 360, 5, 'Gradient angle');
  cl += rng('style.bgAlpha', S.bgAlpha, 0, 1, 0.05, 'Box see-through ↔ solid');
  cl += `<div class="g2">${f('Accent', col('style.accent', S.accent))}${f('Accent bar width', num('style.accentW', S.accentW, 0, 120))}</div>`;
  if (['lower', 'text', 'clock', 'countdown'].includes(k)) cl += f('Accent bar on', sel('style.accentSide', [['left', 'Left'], ['right', 'Right'], ['top', 'Top'], ['bottom', 'Bottom'], ['under', 'Under the name (line)']], S.accentSide));
  cl += `<div class="g2">${f('Outline', num('style.border', S.border, 0, 40))}${f('Outline color', col('style.borderColor', S.borderColor))}</div>`;
  cl += chk('style.boxShadow', S.boxShadow, 'Shadow under the box');
  if (['lower', 'text'].includes(k)) cl += chk('style.brush', S.brush, 'Paint-stroke box (brush edges)');
  cl += gfxCorners(S);
  if (['lower', 'text', 'ticker'].includes(k)) cl += `<div class="g2">${f('Slanted edge', num('style.slant', S.slant, 0, 200))}${f('Slant on', sel('style.slantSide', [['right', 'Right'], ['left', 'Left'], ['both', 'Both']], S.slantSide))}</div>`;
  if (k === 'lower' || k === 'text') {
    cl += f('Second line', sel('style.tier2', [['none', 'In the same box'], ['below', 'Its own block below'], ['beside', 'Its own block beside']], S.tier2));
    if (S.tier2 !== 'none') cl += f('Second block color', col('style.tier2Bg', S.tier2Bg));
    cl += `<div class="g2">${f('Label tab', txt('style.tab', S.tab, 'e.g. GUEST, LIVE'))}${f('Tab color', col('style.tabBg', S.tabBg))}</div>`;
    if (S.tab) cl += chk('style.tabPlain', S.tabPlain, 'Tab as plain text (no box)');
    cl += chk('style.fill', S.fill, 'Box fills the whole width of its frame') + `<div class="rrow"><button data-a="fullwidth">Full width (edge to edge)</button></div>`;
  }
  if (['lower', 'text', 'countdown', 'clock'].includes(k)) cl += chk('style.fixed', S.fixed, 'Box fills its whole frame (height too)') + (S.fixed ? f('Text up / down', sel('style.valign', [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']], S.valign)) : '');
  if (k === 'countdown') cl += `<div class="rrow"><button data-a="fullscreen">Make it full screen</button></div>`;
  cl += f('Padding', num('style.pad', S.pad, 0, 300));
  h += gfxSec('colors', 'Colors and box', cl);

  // ----- text -----
  if (k !== 'image' && k !== 'shape') {
    const fonts = (gfxState.fontsList || []).map((x) => [x, x.split(',')[0]]).concat((gfxState.fonts || []).map((x) => [x.family, x.name + ' (yours)'])).concat((gfxState.links || []).filter((x) => x.kind === 'font').map((x) => [x.family, x.name + ' (this computer)']));
    let t = f('Font', `<select data-gk="style.font">${gfxOpt(fonts, S.font)}</select>`) + `<div class="rrow gsmall"><button data-a="upload" data-key="style.font" data-kind="font">Upload font…</button><button data-a="browse" data-key="style.font" data-kind="font">Browse this computer…</button></div>`;
    t += `<div class="g2">${f('Size', num('style.size', S.size, 6, 600))}${f(k === 'countdown' ? 'Label size' : 'Line 2 size', num('style.size2', S.size2, 6, 600))}</div>`;
    t += f('Align', sel('style.align', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']], S.align));
    t += `<div class="gchks">${chk('style.bold', S.bold, 'Bold')}${chk('style.italic', S.italic, 'Italic')}${chk('style.upper', S.upper, 'CAPITALS')}${chk('style.shadow', S.shadow, 'Shadow')}${chk('style.fitText', S.fitText, 'Shrink long text to fit')}</div>`;
    t += rng('style.spacing', S.spacing, -5, 40, 1, 'Letter spacing');
    t += `<div class="g2">${f('Text effect', sel('style.textFx', [['none', 'None'], ['outline', 'Outline'], ['glow', 'Glow']], S.textFx))}${f('Effect color', col('style.fxColor', S.fxColor))}</div>`;
    if (S.textFx !== 'none') t += rng('style.fxSize', S.fxSize, 0, 40, 1, 'Effect size');
    h += gfxSec('text', 'Text', t);
  }

  // ----- pictures (no video: the GoStream's media players can't play it; animated GIFs do move) -----
  let pv = '';
  const vidOk = gfxVideoOk();
  if (k === 'image') pv += gfxPicker(vidOk ? 'Picture or video' : 'Picture', 'image', vidOk ? L.video || L.image : L.image, vidOk ? ['image', 'video'] : ['image']) + f('Fit', sel('fit', [['contain', 'Whole picture'], ['cover', 'Fill (crop edges)'], ['fill', 'Stretch']], L.fit));
  if (k === 'lower' || k === 'text') pv += gfxPicker('Logo / headshot', 'image', L.image, ['image']) + `<div class="gchks">${chk('style.logoTile', S.logoTile, 'In a colored square')}${chk('style.logoRound', S.logoRound, 'Round')}</div>` + f('Logo size (0 = automatic)', num('style.logoSize', S.logoSize, 0, 1080));
  if (k === 'full' || (k === 'countdown' && S.fixed)) pv += gfxPicker('Background picture', 'image', L.image, ['image']) + f('Fit', sel('fit', [['cover', 'Fill (crop edges)'], ['contain', 'Whole picture'], ['fill', 'Stretch']], L.fit));
  if (!vidOk && L.video) pv += `<p class="hint">This graphic had a video behind it. Video isn't used any more (the GoStream can't play it), so it shows its color instead. Pick a picture or an animated GIF.</p>`;
  if (vidOk && ['lower', 'text', 'full', 'countdown', 'ticker', 'clock'].includes(k)) pv += gfxPicker('Moving video behind (loops, no sound)', 'video', L.video, ['video']) + (L.video ? f('Video fit', sel('videoFit', [['cover', 'Fill (crop edges)'], ['contain', 'Whole video'], ['fill', 'Stretch']], L.videoFit)) : '');
  if (['lower', 'text', 'clock', 'countdown'].includes(k)) {
    pv += `<div class="gsub">Extra picture</div>` + gfxPicker('Picture', 'bgImage', L.bgImage, ['image']);
    if (L.bgImage) {
      pv += f('Where', sel('bgPlace', [['behind', 'Behind the box'], ['free', 'Anywhere (drag it)'], ['left', 'Outside, on the left'], ['right', 'Outside, on the right']], L.bgPlace));
      if (L.bgPlace === 'behind') pv += f('Fit', sel('bgFit', [['cover', 'Fill (crop edges)'], ['contain', 'Whole picture'], ['fill', 'Stretch']], L.bgFit));
      else pv += f('Picture height', num('bgSize', L.bgSize, 20, 4320)) + (L.bgPlace === 'free' ? chk('bgFront', L.bgFront !== false, 'In front of the box') : '');
      pv += `<p class="hint" style="margin:0">Drag the picture on the preview to move it; drag its green dot to size it.</p>`;
    }
  }
  if (pv) h += gfxSec('pics', vidOk ? 'Pictures and video' : 'Pictures', pv);

  // ----- motion -----
  const D = L.deco || {};
  let mo = `<div class="g2">${f('Build (parts come in one after another)', sel('build', GFX_BUILDS, L.build || ''))}<button class="gsm" data-a="replay" title="Play it again in the preview (not on air)" style="align-self:end">▶ Play</button></div>`;
  if (L.build) {
    mo += f('Goes out', sel('buildOut', GFX_BUILD_OUTS, L.buildOut || 'reverse'));
    mo += rng('animMs', L.animMs, 150, 3000, 50, 'Speed of each part (ms)') + rng('stagger', L.stagger == null ? 90 : L.stagger, 0, 400, 10, 'Gap between parts (ms)') + rng('energy', L.energy == null ? 1 : L.energy, 0, 3, 0.1, 'Bounce');
  } else mo += f('Comes in and goes out', sel('anim', GFX_ANIMS, L.anim)) + rng('animMs', L.animMs, 0, 3000, 50, 'In / out speed (ms)');
  if (['lower', 'text'].includes(k)) {
    mo += `<div class="gsub">Live extras</div><div class="gdays">${chk('deco.bars', D.bars, 'Sound bars')}${chk('deco.dot', D.dot, 'Pulsing dot')}${chk('deco.check', D.check, 'Check badge')}${L.style.logoRound ? chk('deco.ring', D.ring, 'Spinning ring on photo') : ''}</div>`;
  }
  mo += `<div class="gsub">Moving effects</div>` + L.fx.map((x, i) => `<div class="gfxrowfx"><b>${esc((GFX_FX.find((q) => q[0] === x.t) || [])[1] || x.t)}</b><label>Speed <input type="range" min="1" max="10" value="${x.speed}" data-fx="${i}" data-fk="speed"></label><label>Size <input type="range" min="1" max="10" value="${x.size}" data-fx="${i}" data-fk="size"></label><button class="gsm" data-a="fxdel" data-v="${i}" aria-label="Remove">✕</button></div>`).join('') + `<label class="gf"><span>Add an effect</span><select data-a="fxadd"><option value="">Pick…</option>${gfxOpt(GFX_FX.filter((x) => !L.fx.some((y) => y.t === x[0])), '')}</select></label>`;
  if (k === 'image') {
    mo += `<div class="gsub">3D shape</div>` + f('Shape', sel('shape3d.t', [['none', 'Flat'], ['can', 'Wrap around a can'], ['globe', 'Globe'], ['coin', 'Coin flip'], ['card', 'Card turn'], ['cube', 'Cube'], ['tilt', '3D tilt']], L.shape3d.t));
    if (L.shape3d.t !== 'none') mo += rng('shape3d.speed', L.shape3d.speed, 1, 10, 1, 'Speed') + (['can', 'cube', 'tilt'].includes(L.shape3d.t) ? rng('shape3d.tilt', L.shape3d.tilt, -45, 45, 1, 'Tilt') : '') + (L.shape3d.t === 'can' ? rng('shape3d.wraps', L.shape3d.wraps, 1, 4, 1, 'Times around') : '') + (['coin', 'card'].includes(L.shape3d.t) ? gfxPicker('Back side (empty = same picture)', 'shape3d.back', L.shape3d.back, ['image']) : '') + (L.shape3d.t === 'cube' ? [1, 2, 3].map((i) => gfxPicker('Side ' + (i + 1), 'shape3d.faces.' + i, L.shape3d.faces[i], ['image'])).join('') : '');
  }
  mo += `<div class="gsub">Cloth and water</div>` + f('Effect', sel('warp.t', [['none', 'None'], ...(k === 'image' ? [['wave', 'Wave (flag)']] : []), ['ripple', 'Ripple'], ['heat', 'Heat shimmer']], L.warp.t));
  if (L.warp.t !== 'none') mo += rng('warp.speed', L.warp.speed, 1, 10, 1, 'Speed') + rng('warp.size', L.warp.size, 1, 10, 1, 'Size') + (L.warp.t === 'wave' ? f('Pole on', sel('warp.pole', [['left', 'Left'], ['right', 'Right']], L.warp.pole)) + rng('warp.shade', L.warp.shade, 0, 10, 1, 'Fold shading') : '');
  h += gfxSec('motion', 'Motion and effects', mo);

  // ----- timing -----
  let tm = f('Leaves by itself after (seconds, 0 = stays)', num('autoHide', L.autoHide, 0, 3600, 0.5));
  tm += `<div class="g2">${f('Repeat every (minutes, 0 = off)', num('repeat.every', L.repeat.every, 0, 720))}${f('…for (seconds)', num('repeat.dur', L.repeat.dur, 1, 3600))}</div>`;
  tm += `<div class="g2">${f('At a time of day', `<input type="time" data-gk="sched.at" value="${esc(L.sched.at)}">`)}${f('Then', sel('sched.act', [['show', 'Show it'], ['hide', 'Hide it']], L.sched.act))}</div>`;
  tm += `<div class="gdays">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => `<label class="gchk"><input type="checkbox" data-a="day" data-v="${i}" ${L.sched.days.includes(String(i)) ? 'checked' : ''}> ${d}</label>`).join('')}</div>`;
  tm += `<div class="g2">${f('Group', `<input type="text" data-gk="group" list="gfxgroups" value="${esc(L.group || '')}" placeholder="(none)"><datalist id="gfxgroups">${[...new Set(gfxState.layers.map((x) => x.group).filter(Boolean))].map((g) => `<option value="${esc(g)}">`).join('')}</datalist>`)}${f('Key to show / hide', sel('hotkey', GFX_KEYS.map((x) => [x, x || '(none)']), L.hotkey))}</div>`;
  h += gfxSec('timing', 'Timing, group and key', tm);

  // ----- place -----
  let pl = `<div class="g2">${f('X', num('x', L.x, -3840, 3840))}${f('Y', num('y', L.y, -2160, 2160))}</div><div class="g2">${f('Width', num('w', L.w, 10, 7680))}${f('Height', num('h', L.h, 10, 4320))}</div>`;
  pl += `<div class="rrow gsmall"><button data-a="center" data-v="x">Center left–right</button><button data-a="center" data-v="y">Center up–down</button></div>`;
  pl += rng('rot', L.rot, -180, 180, 1, 'Turn (degrees)') + rng('opacity', L.opacity, 0, 1, 0.05, 'See-through (whole graphic)');
  pl += `<div class="gchks">${chk('flipX', L.flipX, 'Flip left–right')}${chk('flipY', L.flipY, 'Flip upside down')}${chk('locked', L.locked, 'Lock in place')}</div>`;
  pl += f('Shows on', sel('out', [['main', 'Graphics page'], ['second', 'Second graphics page'], ['both', 'Both pages']], L.out));
  h += gfxSec('place', 'Place and size', pl);
  ed.innerHTML = h;
  gfxLiveInfo();
}
function gfxLayoutPick(L) {
  const list = window.GFXT ? window.GFXT.templates.filter((t) => t.cat === 'lower') : [];
  if (L.kind !== 'lower' || !list.length) return '';
  return `<label class="gf"><span>Layout (keeps your text)</span><select data-a="layout">${gfxOpt([['', 'Pick a layout…']].concat(list.map((t) => [t.id, t.name])), '')}</select></label>`;
}
function gfxCorners(S) {
  const r = S.r || [0, 0, 0, 0];
  const linked = r.every((v) => v === r[0]);
  const names = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];
  return `<div class="gcorners"><div class="rrow gtight"><b style="flex:1">Rounded corners</b><label class="gchk"><input type="checkbox" data-a="rlink" ${linked ? 'checked' : ''}> Link all four</label></div>${linked ? `<label class="gf"><span>All corners <b>${r[0]}</b></span><input type="range" min="0" max="540" step="1" value="${r[0]}" data-r="all"></label>` : [0, 1, 3, 2].map((i) => `<label class="gf"><span>${names[i]} <b>${r[i]}</b></span><input type="range" min="0" max="540" step="1" value="${r[i]}" data-r="${i}"></label>`).join('')}<div class="rrow gsmall"><button data-a="rset" data-v="0,0,0,0">Square</button><button data-a="rset" data-v="12,12,12,12">Soft</button><button data-a="rset" data-v="0,40,40,0">Right side only</button><button data-a="rset" data-v="40,0,0,40">Left side only</button><button data-a="rset" data-v="540,540,540,540">Pill / circle</button></div></div>`;
}
function gfxCdEditor(L, f, sel, chk, txt, col, num) {
  const c = L.cd;
  let h = '';
  if (L.kind === 'countdown') h += f('Counts', sel('cd.mode', [['down', 'Down from a time you set'], ['to', 'Down to a time of day'], ['up', 'Up (a timer)']], c.mode));
  if (c.mode === 'to') h += f('Count down to', `<input type="time" data-gk="cd.to" value="${esc(c.to)}">`);
  else h += `<div class="rrow"><input type="number" id="gcdm" value="${Math.floor(c.seconds / 60)}" min="0" max="9999" style="width:80px" aria-label="Minutes"> min <input type="number" id="gcds" value="${c.seconds % 60}" min="0" max="59" style="width:70px" aria-label="Seconds"> s <button data-gcd="set">Set</button></div>`;
  h += `<div class="rrow"><button class="on-green" data-gcd="start">Start</button><button data-gcd="pause">Pause</button><button data-gcd="reset">Reset</button><button data-gcd="add" data-gsec="60">+1 min</button><button data-gcd="add" data-gsec="-60">−1 min</button></div><p class="hint" style="margin:0"><b id="gfxcdleft"></b></p>`;
  if (L.kind === 'score') return h;
  h += f('Layout', sel('cd.layout', [['plain', 'Numbers'], ['ring', 'Progress ring'], ['tiles', 'Flip tiles'], ['bar', 'Progress bar']], c.layout));
  h += f('Label', txt('cd.label', c.label, 'Service starts in'));
  if (c.mode !== 'up') {
    h += f('At zero, show', txt('cd.zeroText', c.zeroText, '(0:00)'));
    h += chk('cd.hideAtZero', c.hideAtZero, 'Leave the screen at zero') + (c.hideAtZero ? f('…after holding (seconds)', num('cd.hold', c.hold, 0, 600, 0.5)) : '');
    h += chk('cd.final', c.final, 'Last 10 seconds change color and pulse') + (c.final ? f('Last-seconds color', col('cd.finalColor', c.finalColor)) : '');
  }
  return h;
}
// lists: names (Next / Previous), sermon points, lyrics, social handles, sponsors, headlines, poll answers
function gfxListEditor(L, f, sel, num) {
  const k = L.kind;
  const lab = { lower: 'Names list (Next / Previous), or handles that take turns', text: 'Lines (sermon points, lyrics)', image: 'Pictures that take turns (sponsors)', ticker: 'Headlines', poll: 'Answers' }[k];
  const rows = L.items.map((it, i) => {
    let r = `<div class="gitem ${i === L.idx && k !== 'ticker' && k !== 'poll' ? 'cur' : ''}"><span class="gin">${i + 1}</span>`;
    if (k === 'image') r += `<select data-gitem="${i}" data-gf="img">${gfxOpt([['', '(pick a picture)']].concat(gfxLibrary(['image']).map((x) => [x.id, x.name])), it.img || '')}</select><button class="gsm" data-a="upload" data-key="items.${i}.img" data-kind="image" title="Upload">⤒</button>`;
    else r += `<input type="text" data-gitem="${i}" data-gf="a" value="${esc(it.a)}" placeholder="${k === 'lower' ? 'Name or @handle' : 'Text'}">`;
    if (k === 'lower') r += `<input type="text" data-gitem="${i}" data-gf="b" value="${esc(it.b || '')}" placeholder="Title"><select data-gitem="${i}" data-gf="icon" title="Icon"><option value="">—</option>${GFX_ICONS.map((n) => `<option ${it.icon === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    if (k === 'poll') r += `<input type="number" data-gitem="${i}" data-gf="n" value="${it.n || 0}" style="width:80px" title="Votes"><button class="gsm" data-a="vote" data-v="${i}">+1</button>`;
    if (k !== 'ticker' && k !== 'poll') r += `<button class="gsm" data-a="itemgo" data-v="${i}" title="Show this one">▶</button>`;
    return r + `<button class="gsm" data-a="itemdel" data-v="${i}" aria-label="Remove">✕</button></div>`;
  }).join('');
  let h = `<div class="gsub">${lab}</div>${rows}<div class="rrow gsmall"><button data-a="itemadd">Add</button>${k !== 'image' ? '<button data-a="itemimport">Import CSV / Excel…</button>' : ''}</div>`;
  if (L.items.length && k !== 'ticker' && k !== 'poll') {
    h += `<div class="rrow"><button data-a="item" data-v="prev">◀ Previous</button><button class="on-green" data-a="item" data-v="next">Next ▶</button></div>`;
    h += f('How the list shows', sel('listMode', k === 'text' ? [['one', 'One line at a time'], ['build', 'Builds up (points)'], ['cycle', 'Takes turns by itself']] : [['one', 'One at a time (Next / Previous)'], ['cycle', 'Takes turns by itself']], L.listMode));
    if (L.listMode === 'cycle') h += f('Seconds each', num('cycleSec', L.cycleSec, 1, 600, 0.5));
  }
  if (k !== 'image') h += f('Read the list from a Google Sheet (File → Share → Publish to web → CSV link)', `<input type="url" data-gk="sheet.url" value="${esc(L.sheet.url)}" placeholder="https://docs.google.com/…output=csv">`);
  return h;
}
function gfxLiveInfo() {
  const L = gfxCur(), el = $('gfxcdleft');
  if (!L || !el || (L.kind !== 'countdown' && L.kind !== 'score') || !gfxView) return;
  el.textContent = (L.cd.mode === 'up' ? 'Counted: ' + gfxView.fmtUp(gfxView.cdLeft(L)) : 'Left: ' + gfxView.fmtLeft(gfxView.cdLeft(L))) + (L.cd.running ? ' (running)' : '');
}
setInterval(() => { if (gfxOpen) gfxLiveInfo(); }, 250);

/* ---------- templates row under the preview ---------- */
const GFX_TPL_CATS = [['lower', 'Lower thirds'], ['pro', 'ProPresenter lyrics'], ['pod', 'Podcast & creator'], ['clock', 'Clocks'], ['cd', 'Countdowns'], ['text', 'Text & screens'], ['extra', 'Extras'], ['pkg', 'Show packages']];
function gfxTemplates() {
  const row = $('gfxtpl');
  if (!row || !window.GFXT) return;
  const cat = gfxTplCat;
  const head = `<div class="gtcats">${GFX_TPL_CATS.map(([v, l]) => `<button class="${v === cat ? 'on-green' : ''}" data-a="tplcat" data-v="${v}">${l}</button>`).join('')}</div>`;
  if (cat === 'pkg') {
    row.innerHTML = head + `<div class="gtrow">${window.GFXT.packages.map((p) => `<button class="gpkg" data-a="pkg" data-v="${p.id}"><b>${esc(p.name)}</b><span>${p.items.length} matching graphics</span></button>`).join('')}</div>`;
    return;
  }
  const list = window.GFXT.templates.filter((t) => t.cat === cat);
  row.innerHTML = head + `<div class="gtrow">${list.map((t) => `<button class="gtpl" data-a="tpl" data-v="${t.id}" title="Add “${esc(t.name)}”"><div class="gtv"><div class="gts" data-tpl="${t.id}"></div></div><span>${esc(t.name)}</span></button>`).join('')}</div>`;
  // draw each template small, with a stand-in camera picture behind it
  requestAnimationFrame(() => {
    row.querySelectorAll('.gts').forEach((st) => {
      const t = window.GFXT.templates.find((x) => x.id === st.dataset.tpl);
      const L = gfxTplPreview(t);
      if (!L) return;
      const v = GFX.mount(st, { still: true });
      const box = st.parentNode;
      st.style.transform = 'scale(' + box.clientWidth / GFX.W + ')';
      v.update({ ...gfxState, layers: [L] });
    });
  });
}
function gfxTplPreview(t) {
  const b = gfxBrand();
  const brand = { ...b, logo: b.logo || '' };
  const L = { ...gfxTplBase(t.kind), ...window.GFXT.fill(t.patch, brand), id: 'tpl-' + t.id, on: true, anim: 'none' };
  ['style', 'cd', 'clock', 'ticker', 'shape', 'qr', 'poll', 'score', 'shape3d', 'warp', 'text', 'repeat', 'sched', 'sheet', 'lyrics'].forEach((k) => { L[k] = { ...gfxTplBase(t.kind)[k], ...((window.GFXT.fill(t.patch, brand) || {})[k] || {}) }; });
  if (t.kind === 'countdown' && L.cd.mode !== 'up') { L.cd.left = L.cd.mode === 'to' ? 25 * 60000 : 298000; L.cd.total = 300000; }
  if (t.kind === 'image' && !L.image && !L.items.length) { L.kind = 'shape'; L.shape = { t: 'icon', icon: t.id === 'x-flag' ? 'globe' : 'star' }; L.style = { ...L.style, bg: b.primary, bgAlpha: 1 }; }
  return L;
}
// the same starting values the booth computer uses (kept in step with src/graphics.js defaults)
function gfxTplBase(kind) {
  const S = { font: 'Inter, Segoe UI, Roboto, Arial, sans-serif', size: 54, color: '#ffffff', size2: 32, color2: '#fac775', bold: true, italic: false, upper: false, spacing: 0, align: 'left', shadow: false, textFx: 'none', fxColor: '#000000', fxSize: 4, fitText: true, bg: '#0c0f16', bgAlpha: 0.88, bg2: '', gradAngle: 90, border: 0, borderColor: '#ef9f27', boxShadow: false, accent: '#ef9f27', accentW: 10, accentSide: 'left', r: [0, 0, 0, 0], pad: 22, fill: false, fixed: false, valign: 'middle', slant: 0, slantSide: 'right', tab: '', tabBg: '#d8452f', tabColor: '#ffffff', tier2: 'none', tier2Bg: '#1b2a4a', logoTile: false, logoRound: false, logoSize: 0 };
  const L = { kind, on: true, group: '', out: 'main', locked: false, hotkey: '', layout: '', x: 96, y: 96, w: 800, h: 160, rot: 0, flipX: false, flipY: false, opacity: 1, anim: 'none', animMs: 0, autoHide: 0, repeat: { every: 0, dur: 8 }, sched: { at: '', days: '0123456', act: 'show' }, style: S, text: { line1: 'Pastor John Smith', line2: 'Lead pastor' }, items: [], idx: 0, listMode: 'one', cycleSec: 6, image: '', fit: 'contain', bgImage: '', bgFit: 'cover', bgPlace: 'behind', bgSize: 220, bgX: 0, bgY: -60, bgFront: true, video: '', videoFit: 'cover', fx: [], shape3d: { t: 'none', speed: 8, tilt: 10, wraps: 1, back: '', faces: ['', '', '', ''] }, warp: { t: 'none', speed: 5, size: 5, pole: 'left', shade: 5 }, clock: { h24: false, seconds: false, date: false, layout: 'box' }, cd: { mode: 'down', seconds: 300, to: '10:30', running: false, endAt: 0, startAt: 0, left: 300000, total: 300000, label: '', zeroText: '', hideAtZero: true, hold: 2, layout: 'plain', final: true, finalColor: '#ff4d4d', zeroAt: 0 }, ticker: { speed: 120, label: 'NEWS', labelBg: '#d8452f', labelColor: '#ffffff', sep: '•', clock: false, temp: false }, shape: { t: 'rect', icon: 'star', emoji: '⭐' }, qr: { text: 'https://example.com', dark: '#000000', light: '#ffffff' }, poll: { question: 'What do you think?' }, score: { a: 'HOME', b: 'AWAY', sa: 0, sb: 0, ca: '#d8452f', cb: '#2f6fe0', period: '1st' }, sheet: { url: '', every: 60 } };
  const P = {
    lower: { x: 96, y: 800, w: 1100, h: 160 },
    clock: { x: 1560, y: 48, w: 300, h: 90, style: { ...S, size: 48, r: [10, 10, 10, 10], pad: 16, align: 'center', accentW: 0 } },
    countdown: { x: 1460, y: 48, w: 400, h: 120, text: { line1: '', line2: '' }, style: { ...S, size: 64, size2: 26, r: [10, 10, 10, 10], pad: 16, align: 'center', accentW: 0 } },
    image: { x: 1640, y: 40, w: 240, h: 140, style: { ...S, bgAlpha: 0, accentW: 0, pad: 0 } },
    full: { x: 0, y: 0, w: 1920, h: 1080, style: { ...S, size: 96, size2: 44, bgAlpha: 1, align: 'center', accentW: 0, pad: 80, color2: '#d3d1c7' } },
    ticker: { x: 0, y: 1010, w: 1920, h: 70, items: [{ a: 'Welcome to our live stream' }, { a: 'Type your headlines here' }], style: { ...S, size: 34, size2: 30, accentW: 0, pad: 14, bgAlpha: 0.92 } },
    shape: { x: 860, y: 440, w: 200, h: 200, style: { ...S, bg: '#f5b942', bgAlpha: 1, accentW: 0, pad: 0 } },
    qr: { x: 1600, y: 700, w: 260, h: 300, text: { line1: 'Scan to give', line2: '' }, style: { ...S, size: 28, bg: '#ffffff', bgAlpha: 1, color: '#111111', accentW: 0, pad: 16, r: [14, 14, 14, 14], align: 'center' } },
    poll: { x: 96, y: 560, w: 760, h: 360, items: [{ a: 'Yes', n: 60 }, { a: 'No', n: 40 }], style: { ...S, size: 40, size2: 30, accentW: 0, r: [12, 12, 12, 12], pad: 24 } },
    score: { x: 64, y: 48, w: 520, h: 110, style: { ...S, size: 40, size2: 26, accentW: 0, r: [8, 8, 8, 8], pad: 12 } },
    weather: { x: 1560, y: 150, w: 300, h: 90, style: { ...S, size: 44, r: [10, 10, 10, 10], pad: 14, align: 'center', accentW: 0 } },
  }[kind] || {};
  return JSON.parse(JSON.stringify({ ...L, ...P }));
}
function gfxAddTpl(id) {
  const t = window.GFXT.templates.find((x) => x.id === id);
  if (!t) return;
  const patch = window.GFXT.fill(t.patch, gfxBrand());
  if (!patch.name) patch.name = t.name;
  gfxCmd({ op: 'add', kind: t.kind, patch }).then((r) => { if (r && r.ok) { gfxSel = r.id; gfxMsg = t.id === 'x-flag' ? 'Pick your flag picture under Pictures.' : ''; setTimeout(gfxRender, 60); } });
}
function gfxAddPkg(id) {
  const p = window.GFXT.packages.find((x) => x.id === id);
  if (!p) return;
  const b = gfxBrand();
  const items = p.items.map((tid) => window.GFXT.templates.find((x) => x.id === tid)).filter(Boolean).map((t) => ({ kind: t.kind, patch: { ...window.GFXT.fill(t.patch, b), name: t.name } }));
  gfxCmd({ op: 'addMany', items }).then((r) => { if (r && r.ok) { gfxMsg = p.name + ': ' + items.length + ' graphics added. Show each with its On button, or tick some and put them in a group.'; setTimeout(gfxRender, 60); } });
}
function gfxApplyLook(id) {
  const lk = window.GFXT.looks[id];
  if (!lk || !gfxState) return;
  const b = gfxBrand();
  gfxCmd({ op: 'brand', brand: { font: lk.style.font } });
  const list = gfxState.layers.map((L) => {
    const st = { ...lk.style };
    if (L.style.r.every((v) => v >= 200)) delete st.r; // keep pills and circles
    if (lk.useBrandFx) { st.fxColor = b.primary; st.borderColor = b.primary; }
    if (L.kind === 'image' || L.kind === 'shape') { delete st.bg; delete st.border; }
    if (L.kind === 'full' || (L.kind === 'countdown' && L.style.fixed)) { delete st.slant; delete st.r; }
    return { id: L.id, patch: { style: st, anim: L.kind === 'full' ? 'fade' : lk.anim } };
  });
  gfxPatchMany(list);
  gfxMsg = lk.name + ' look applied to every graphic (Undo puts it back).';
  gfxHead();
}

/* ---------- the "More" tabs: brand and looks, show files, sequences, rundown, comments, switcher, weather ---------- */
const GFX_TABS = [['pro', 'ProPresenter'], ['brand', 'Brand & looks'], ['shows', 'Show files'], ['seq', 'Sequences'], ['rundown', 'Rundown'], ['comments', 'Comments'], ['switcher', 'Switcher'], ['weather', 'Weather'], ['keys', 'Keys']];
function gfxMore() {
  const box = $('gfxmore');
  if (!box || !gfxState) return;
  if (box.contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
  const tabs = `<div class="gtcats">${GFX_TABS.map(([v, l]) => `<button class="${gfxTab === v ? 'on-green' : ''}" data-a="tab" data-v="${v}">${l}</button>`).join('')}${gfxTab ? '<button data-a="tab" data-v="">Close</button>' : ''}</div>`;
  let h = '';
  const P = gfxState.page;
  const layers = gfxState.layers;
  const groups = [...new Set(layers.map((x) => x.group).filter(Boolean))];
  if (gfxTab === 'pro') {
    h = `<p class="hint">The words on the live ProPresenter slide, on the stream. Whoever clicks slides for the room runs these too. It only brings the words, not ProPresenter's moving backgrounds.</p>
      <div class="hint">On the ProPresenter computer: open Settings, Network, and turn on Network. The address and port are shown there. Needs ProPresenter 7.9 or newer.</div>
      ${gfxProForm ? `<div class="rrow"><input type="text" id="gfxpphost" placeholder="Address, like 192.168.1.50" value="${esc(gfxProForm.host)}" style="max-width:240px"><input type="text" id="gfxppport" inputmode="numeric" placeholder="Port" value="${esc(gfxProForm.port)}" style="max-width:110px"><button class="on-green" data-a="ppsave">Connect</button><button data-a="ppcancel">Cancel</button></div>` : `<div class="rrow"><button data-a="ppedit">${gfxState.pp && gfxState.pp.set ? 'Change the ProPresenter address' : 'Set up ProPresenter'}</button></div>`}<div class="rrow"><span id="gfxppsay" class="gconn"></span></div>`;
  } else if (gfxTab === 'brand') {
    const b = P.brand;
    const fonts = (gfxState.fontsList || []).map((x) => [x, x.split(',')[0]]);
    h = `<div class="gmore2"><div><div class="gsub">Brand kit</div><p class="hint">Set your colors, font and logo once: templates use them, and changing one here changes every graphic that uses it.</p>
      <div class="g4">${['primary', 'secondary', 'dark', 'light'].map((k) => `<label class="gf"><span>${{ primary: 'Main color', secondary: 'Second color', dark: 'Dark (boxes)', light: 'Light (text)' }[k]}</span><input type="color" data-brand="${k}" value="${b[k]}"></label>`).join('')}</div>
      <label class="gf"><span>Font</span><select data-brand="font">${gfxOpt(fonts, b.font)}</select></label>${gfxPicker('Logo', 'brand.logo', b.logo, ['image'])}</div>
      <div><div class="gsub">Looks</div><p class="hint">One click restyles every graphic (Undo puts it back).</p><div class="rrow">${Object.entries(window.GFXT.looks).map(([k, l]) => `<button data-a="look" data-v="${k}">${l.name}</button>`).join('')}</div>
      <div class="gsub">Show packages</div><div class="rrow">${window.GFXT.packages.map((p) => `<button data-a="pkg" data-v="${p.id}">${esc(p.name)}</button>`).join('')}</div>
      <div class="rrow"><button data-a="wizard">First-time setup again</button></div></div></div>`;
  } else if (gfxTab === 'shows') {
    h = `<p class="hint">Save everything as a show (“Sunday”, “Wednesday”, “Podcast”) and switch between them in one click. Export makes a file to back up or share with another church or creator.</p>
      <div class="rrow"><input type="text" id="gfxshowname" placeholder="Show name" style="max-width:240px"><button class="on-green" data-a="showsave">Save current as a show</button><button data-a="export">Export to a file…</button><button data-a="import">Import a file…</button></div>
      <div class="glist">${(gfxState.shows || []).map((n) => `<div class="gitem"><b style="flex:1">${esc(n)}</b><button data-a="showload" data-v="${esc(n)}">Load</button><button data-a="showsave2" data-v="${esc(n)}">Save over</button><button class="gsm" data-a="showdel" data-v="${esc(n)}">✕</button></div>`).join('') || '<p class="hint">No saved shows yet.</p>'}</div>`;
  } else if (gfxTab === 'seq') {
    const seqs = gfxState.seqs || [];
    const ed = gfxSeqEdit;
    h = `<p class="hint">A sequence runs steps in order from one button (here, on the Stream Deck or the quick-fire panel): show a lower third, wait 6 seconds, hide it, show the social bar…</p><div class="rrow">${seqs.map((s) => `<span class="gchip"><button class="on-green" data-a="seqrun" data-v="${s.id}">▶ ${esc(s.name)}</button><button class="gsm" data-a="seqedit" data-v="${s.id}">Edit</button></span>`).join('')}<button data-a="seqnew">New sequence</button></div>`;
    if (ed) {
      const tgt = (st, i) => (st.a === 'wait' ? `<input type="number" min="0" max="3600" step="0.5" value="${st.s}" data-seq="${i}" data-sk="s" style="width:90px"> s` : st.a === 'hideAll' ? '' : st.a === 'groupOn' || st.a === 'groupOff' ? `<select data-seq="${i}" data-sk="group">${gfxOpt(groups.map((g) => [g, g]), st.group)}</select>` : `<select data-seq="${i}" data-sk="id">${gfxOpt(layers.map((l) => [l.id, l.name]), st.id)}</select>`);
      h += `<div class="gseq"><label class="gf"><span>Name</span><input type="text" id="gfxseqname" value="${esc(ed.name)}"></label>${ed.steps.map((st, i) => `<div class="gitem"><span class="gin">${i + 1}</span><select data-seq="${i}" data-sk="a">${gfxOpt([['show', 'Show'], ['hide', 'Hide'], ['toggle', 'Show / hide'], ['groupOn', 'Show group'], ['groupOff', 'Hide group'], ['cdStart', 'Start countdown'], ['wait', 'Wait'], ['hideAll', 'Hide everything']], st.a)}</select>${tgt(st, i)}<button class="gsm" data-a="seqdelstep" data-v="${i}">✕</button></div>`).join('')}<div class="rrow"><button data-a="seqaddstep">Add step</button><button class="on-green" data-a="seqsave">Save</button>${ed.id ? '<button data-a="seqdel">Delete</button>' : ''}<button data-a="seqcancel">Cancel</button></div></div>`;
    }
  } else if (gfxTab === 'rundown') {
    const rd = gfxState.rundown;
    h = `<p class="hint">The show in order. Next takes off what's up and brings on the next segment's graphics (and runs its sequence).</p><div class="rrow"><button data-a="rd" data-v="prev">◀ Previous</button><button class="on-green" data-a="rd" data-v="next">Next ▶</button><span class="hint">Now: <b>${rd.cur >= 0 && rd.items[rd.cur] ? esc(rd.items[rd.cur].name) : '—'}</b></span></div>
     ${rd.items.map((it, i) => `<div class="grd ${i === rd.cur ? 'cur' : ''}"><div class="rrow"><span class="gin">${i + 1}</span><input type="text" data-rd="${i}" data-rk="name" value="${esc(it.name)}"><button data-a="rdgo" data-v="${i}">Go</button><button class="gsm" data-a="rddel" data-v="${i}">✕</button></div><div class="grdpick">${layers.map((l) => `<label class="gchk"><input type="checkbox" data-rd="${i}" data-rk="show" data-v="${l.id}" ${it.show.includes(l.id) ? 'checked' : ''}> ${esc(l.name)}</label>`).join('')}${groups.map((g) => `<label class="gchk"><input type="checkbox" data-rd="${i}" data-rk="groups" data-v="${esc(g)}" ${it.groups.includes(g) ? 'checked' : ''}> <i>group</i> ${esc(g)}</label>`).join('')}</div><div class="rrow"><label class="gchk"><input type="checkbox" data-rd="${i}" data-rk="hideOthers" ${it.hideOthers ? 'checked' : ''}> Take everything else off</label><label>Sequence <select data-rd="${i}" data-rk="seq">${gfxOpt([['', '(none)']].concat((gfxState.seqs || []).map((s) => [s.id, s.name])), it.seq)}</select></label></div></div>`).join('')}<div class="rrow"><button data-a="rdadd">Add segment</button></div>`;
  } else if (gfxTab === 'comments') {
    h = `<p class="hint">Paste viewer comments here; Show puts one on the comment card (add one from Templates → Lower thirds → Comment card).</p><div class="rrow"><input type="text" id="gfxcname" placeholder="Name" style="max-width:160px"><input type="text" id="gfxcfrom" placeholder="From (YouTube…)" style="max-width:140px"><input type="text" id="gfxctext" placeholder="Comment" style="flex:1"><button class="on-green" data-a="cadd">Add</button></div><div class="glist">${(gfxState.comments || []).map((c) => `<div class="gitem"><b>${esc(c.name)}</b>${c.from ? `<span class="hint">${esc(c.from)}</span>` : ''}<span style="flex:1">${esc(c.text)}</span><button class="on-green" data-a="cshow" data-v="${c.id}">Show</button><button class="gsm" data-a="cdel" data-v="${c.id}">✕</button></div>`).join('') || '<p class="hint">No comments waiting.</p>'}</div>`;
  } else if (gfxTab === 'switcher') {
    const srcs = GSR.sw && GSR.sw.s && GSR.sw.s.inputs ? GSR.sw.s.inputs : null;
    const inName = (n) => (srcs && srcs[n] && (srcs[n].name || srcs[n].label)) || 'Input ' + (n + 1);
    h = `<label class="gchk"><input type="checkbox" data-page="hideOnFtb" ${P.hideOnFtb ? 'checked' : ''}> Take all graphics off when you fade to black</label>
      <div class="gsub">Show a name when a camera goes live</div><p class="hint">The first time the camera goes to program, its lower third comes on (and leaves by itself if it has a time set).</p>
      ${P.autoNames.map((a, i) => `<div class="gitem"><select data-an="${i}" data-ak="input">${gfxOpt(Array.from({ length: 12 }, (_, n) => [n, inName(n)]), a.input)}</select> → <select data-an="${i}" data-ak="id">${gfxOpt(layers.filter((l) => l.kind === 'lower' || l.kind === 'text').map((l) => [l.id, l.name]), a.id)}</select><label class="gchk"><input type="checkbox" data-an="${i}" data-ak="once" ${a.once ? 'checked' : ''}> first time only</label><button class="gsm" data-a="andel" data-v="${i}">✕</button></div>`).join('')}
      <div class="rrow"><button data-a="anadd">Add camera</button><button data-a="anreset">Start over (next time counts as first)</button></div>`;
  } else if (gfxTab === 'weather') {
    const w = P.weather;
    const now = gfxState.weatherNow;
    h = `<p class="hint">Weather comes from Open-Meteo (free, no sign-up) through the booth computer, every 10 minutes.</p><div class="rrow"><input type="text" id="gfxwq" placeholder="Town or city" value="${esc(w.place)}" style="max-width:260px"><button data-a="geo">Find</button><select data-page="wunit">${gfxOpt([['F', '°F'], ['C', '°C']], w.unit)}</select></div><div id="gfxgeo"></div><p class="hint">${w.place ? 'Now: <b>' + esc(w.place) + '</b>' + (now ? ' · ' + now.temp + '°' + now.unit : ' · waiting for the first reading') : 'No town set yet.'}</p>`;
  } else if (gfxTab === 'keys') {
    h = `<p class="hint">Press these keys in the app (not while typing) to show or hide. Give single graphics a key under Timing, group and key.</p>${groups.map((g) => `<div class="gitem"><b style="flex:1">${esc(g)}</b><select data-gkey="${esc(g)}">${gfxOpt(GFX_KEYS.map((x) => [x, x || '(none)']), (P.groupKeys || {})[g] || '')}</select></div>`).join('') || '<p class="hint">No groups yet.</p>'}<div class="gsub">Single graphics</div>${layers.filter((l) => l.hotkey).map((l) => `<div class="gitem"><b style="flex:1">${esc(l.name)}</b><kbd>${esc(l.hotkey)}</kbd></div>`).join('') || '<p class="hint">None yet.</p>'}`;
  }
  box.innerHTML = tabs + (h ? `<div class="gmorebody">${h}</div>` : '');
  gfxProRow();
}

/* ---------- first-time setup ---------- */
function gfxWizardHtml() {
  return `<div class="gwiz"><div class="gwbox"><h2>Set up Graphics in a minute</h2>
   <div class="gsub">1 · Pick a look</div><div class="rrow">${Object.entries(window.GFXT.looks).map(([k, l]) => `<label class="gchk gwl"><input type="radio" name="gwlook" value="${k}" ${k === 'clean' ? 'checked' : ''}> ${l.name}</label>`).join('')}</div>
   <div class="gsub">2 · Your colors and logo</div><div class="g4">${[['primary', 'Main color'], ['secondary', 'Second color'], ['dark', 'Dark'], ['light', 'Light']].map(([k, l]) => `<label class="gf"><span>${l}</span><input type="color" id="gw-${k}" value="${gfxBrand()[k]}"></label>`).join('')}</div>${gfxPicker('Logo (optional)', 'brand.logo', gfxBrand().logo, ['image'])}
   <div class="gsub">3 · Start with</div><div class="rrow">${window.GFXT.packages.map((p, i) => `<label class="gchk gwl"><input type="radio" name="gwpkg" value="${p.id}" ${i === 0 ? 'checked' : ''}> ${esc(p.name)}</label>`).join('')}<label class="gchk gwl"><input type="radio" name="gwpkg" value=""> Nothing (empty)</label></div>
   <div class="rrow" style="justify-content:flex-end"><button data-a="wizskip">Skip</button><button class="on-green gbig" data-a="wizgo" style="flex:0 0 auto">Set it up</button></div></div></div>`;
}
function gfxWizardGo() {
  const look = (document.querySelector('input[name=gwlook]:checked') || {}).value || 'clean';
  const pkg = (document.querySelector('input[name=gwpkg]:checked') || {}).value || '';
  const brand = {};
  ['primary', 'secondary', 'dark', 'light'].forEach((k) => { const i = $('gw-' + k); if (i) brand[k] = i.value; });
  brand.font = window.GFXT.looks[look].style.font;
  try { localStorage.setItem('gsr-gfx-wizard', '1'); } catch (e) {}
  gfxWizard = false;
  gfxCmd({ op: 'brand', brand }).then(() => {
    gfxState.page.brand = { ...gfxState.page.brand, ...brand };
    if (pkg) gfxAddPkg(pkg);
    setTimeout(() => gfxApplyLook(look), 500);
    gfxRender();
  });
}

/* ---------- the window ---------- */
// the ProPresenter row: is it connected, what is live, and the lyrics buttons
function gfxProRow() {
  const el = $('gfxpro');
  if (!el || !gfxState) return;
  const pp = gfxState.pp || {};
  const say = pp.state === 'ok' ? (pp.text ? 'Live: ' + pp.text.replace(/\n/g, ' / ').slice(0, 90) : 'Connected. No words on the live slide.') : pp.state === 'error' ? pp.error : pp.state === 'connecting' ? 'Connecting…' : 'Not set up yet.';
  // the same line next to the Connect button, on the ProPresenter tab
  const near = $('gfxppsay');
  if (near) { near.textContent = (pp.state === 'ok' && pp.text ? 'Connected. ' : pp.state === 'error' ? 'Not connected. ' : '') + say; near.className = 'gconn ' + (pp.state === 'ok' ? 'ok' : pp.state === 'error' ? 'bad' : ''); }
  const ls = gfxState.layers.filter((l) => l.lyrics && l.lyrics.on);
  if (!pp.set && !ls.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<b>ProPresenter</b>${ls.map((l) => `<button class="${l.on ? 'on-red' : 'on-green'}" data-gtog="${l.id}">${l.on ? 'Stop' : 'Run'}: ${esc(l.name)}</button>`).join('')}${ls.length ? '' : '<button class="on-green" data-a="tpl" data-v="ly-clear">Add lyrics lower third</button>'}<span class="gconn ${pp.state === 'ok' ? 'ok' : ''}">${esc(say)}</span>${pp.set ? '' : '<button class="gsm" data-a="tab" data-v="pro">Set up</button>'}`;
}
function gfxHead() {
  gfxProRow();
  const m = $('gfxmsg');
  if (m) m.textContent = gfxMsg;
  const c = $('gfxconn');
  if (c && gfxState) {
    const n = (gfxState.clients && gfxState.clients.main) || 0, n2 = (gfxState.clients && gfxState.clients.second) || 0;
    c.className = 'gconn ' + (n ? 'ok' : '');
    c.textContent = n ? `Graphics page open (${n})${n2 ? ' · second page (' + n2 + ')' : ''}` : 'Graphics page not open anywhere yet';
  }
  const al = $('gfxalert');
  if (al && gfxState) {
    const P = gfxState.page, pr = gfxState.problems || {};
    const run = Object.entries(gfxState.seqRun || {});
    let h = '';
    if (P.paused) h += `<div class="galert red"><b>Automation is paused</b><span>${P.pausedWhy === 'ftb' ? 'You faded to black.' : 'Clear All was pressed.'} Sequences, repeats, schedules and camera names won't bring graphics back until you resume. You can still show graphics yourself.</span><button class="on-green" data-a="resume">Resume</button></div>`;
    if (run.length) h += `<div class="galert"><b>Running:</b>${run.map(([id, st]) => { const q = (gfxState.seqs || []).find((x) => x.id === id); return `<span class="gchip">${esc(q ? q.name : 'Sequence')}${st === 'paused' ? ' (paused)' : ''} <button class="gsm" data-a="${st === 'paused' ? 'seqresume' : 'seqpause'}" data-v="${id}">${st === 'paused' ? 'Resume' : 'Pause'}</button><button class="gsm" data-a="seqstop" data-v="${id}">Stop</button></span>`; }).join('')}</div>`;
    if (pr.save) h += `<div class="galert red"><b>Not saved</b><span>${esc(pr.save)}</span></div>`;
    if (gfxMissing.size) h += [...gfxMissing].map((id) => {
      const l = (gfxState.links || []).find((x) => x.id === id);
      const users = gfxUsersOf(id);
      const where = users.length ? 'Used by: ' + users.map((x) => esc(x.name)).join(', ') + '.' : 'No graphic uses it, so you can forget it.';
      const find = users.length ? `<button class="gsm" data-a="missfind" data-v="${esc(id)}">Show me</button>` : '';
      return `<div class="galert"><b>File not found</b><span>${esc(l ? l.name : id)} was moved or renamed on this computer. ${where}</span>${find}<button class="gsm" data-a="missforget" data-v="${esc(id)}">Forget it</button></div>`;
    }).join('');
    const recent = (pr.reports || []).filter((r) => gfxState.now - r.at < 15 * 60000);
    if (recent.length) h += `<div class="galert"><b>The graphics page had a problem</b><span>${esc(recent[recent.length - 1].msg)}${recent.length > 1 ? ' (and ' + (recent.length - 1) + ' more)' : ''}</span></div>`;
    al.innerHTML = h;
  }
  const db = $('gfxdraftall');
  if (db) db.hidden = !Object.keys(gfxDrafts).length;
}
function gfxTools() {
  const t = $('gfxtools');
  if (!t) return;
  const n = new Set([...gfxMsel, gfxSel].filter(Boolean)).size;
  const st = $('gfxstage');
  if (st) st.classList.toggle('gx-only', !gfxShowAll);
  t.innerHTML = `<label class="gchk" title="Off graphics show faded in the preview"><input type="checkbox" data-a="showall" ${gfxShowAll ? 'checked' : ''}> Show all (faded)</label><label class="gchk" title="Changes to a graphic that's on screen wait until you press Update"><input type="checkbox" data-a="offair" ${gfxOffAir ? 'checked' : ''}> Edit off air</label><button id="gfxdraftall" class="on-green" data-a="sendDraft" hidden>Update all</button>
   <button data-a="copystyle" ${gfxSel ? '' : 'disabled'}>Copy style</button><button data-a="pastestyle" ${gfxStyleClip && n ? '' : 'disabled'}>Paste style${n > 1 ? ' (' + n + ')' : ''}</button>
   ${n > 1 ? `<span class="gsep"></span><span class="hint">Line up ${n}:</span>${[['left', '⇤'], ['hcenter', '↔'], ['right', '⇥'], ['top', '⤒'], ['vcenter', '↕'], ['bottom', '⤓']].map(([v, l]) => `<button class="gsm" data-a="align" data-v="${v}" title="Line up: ${v}">${l}</button>`).join('')}` : ''}`;
  gfxHead();
}
/* ---------- HDMI output: the graphics full screen on a second screen, into a switcher input (desktop app only) ---------- */
let gfxHdmi = null, gfxHdmiErr = '', gfxHdmiSig = '';
const gfxHdmiApi = () => (window.gsapp && window.gsapp.getHdmi ? window.gsapp : null);
if (gfxHdmiApi()) {
  gfxHdmiApi().onHdmi((s) => { gfxHdmi = s; gfxHdmiRow(); });
  gfxHdmiApi().getHdmi().then((s) => { gfxHdmi = s; gfxHdmiRow(); }).catch(() => {});
}
function gfxHdmiSet(p) { gfxHdmiErr = ''; return gfxHdmiApi().setHdmi(p).then((r) => { gfxHdmiErr = r && r.ok === false ? r.error || 'That didn’t work.' : ''; gfxHdmiRow(); return r; }); }
function gfxHdmiHelp(H) {
  const w = gfxWeb();
  return (H.bg === 'green' ? 'On the switcher (Key): Type Chroma · Fill source = the HDMI input · pick the green.' : 'On the switcher (Key): Type Luma · Fill source and Key source = the HDMI input · Shaped Key off · start with Clip 1, Gain 99. Very dark parts get cut out; if your boxes are dark, use Green.')
    + (w === 'yes' ? ' On a Duet 8 ISO, Send to switcher needs no cable and keeps the see-through parts.' : '');
}
function gfxHdmiRow() {
  const el = $('gfxhdmi'), H = gfxHdmi;
  if (!el) return;
  if (!H || !gfxHdmiApi()) { el.innerHTML = ''; el.style.display = 'none'; gfxHdmiSig = ''; return; }
  const sig = JSON.stringify([H, gfxHdmiErr, gfxWeb()]);
  if (sig === gfxHdmiSig && el.innerHTML) return;
  if (el.contains(document.activeElement) && document.activeElement.id === 'gfxhurl' && !gfxHdmiErr && el.innerHTML) return; // don't wipe what's being typed
  gfxHdmiSig = sig; el.style.display = '';
  const others = H.screens.filter((s) => !s.here), cur = H.display && H.screens.find((s) => s.id === H.display.id);
  const st = H.showing ? 'On: ' + (cur ? cur.label : '') : H.waiting ? 'Waiting for the HDMI screen to be plugged in' : 'Off';
  el.innerHTML = `<b>HDMI output</b><select data-ghdmi="src" aria-label="What to show">${gfxOpt([['gfx', 'My graphics'], ['web', 'Web page']], H.src)}</select>
   ${H.src === 'web' ? `<input type="text" id="gfxhurl" data-ghdmi="url" value="${esc(H.url)}" placeholder="https://… web page address" style="flex:1 1 220px;max-width:420px" aria-label="Web page address">` : ''}
   ${H.screens.length > 1 ? `<select data-ghdmi="screen" aria-label="Which screen is the switcher"><option value="">Which screen is the switcher?</option>${H.screens.map((s) => `<option value="${s.id}" ${H.display && H.display.id === s.id ? 'selected' : ''}>${esc(s.label)} · ${s.width} x ${s.height}${s.here ? ' (this screen)' : ''}</option>`).join('')}</select>` : '<span class="hint">Only one screen found. Plug this computer’s HDMI into the switcher and set it to Extend.</span>'}
   <select data-ghdmi="bg" aria-label="Color behind the graphics">${gfxOpt([['black', 'Black (Luma key)'], ['green', 'Green (Chroma key)']], H.bg)}</select>
   <button data-ghd="${H.on ? 'stop' : 'start'}" class="${H.on ? 'on-red' : 'on-green'}" ${!H.on && !others.length ? 'disabled' : ''}>${H.on ? 'Stop HDMI output' : 'Start HDMI output'}</button><button data-ghd="preview">See it in a window</button><span class="hint">${esc(st)}</span>
   ${gfxHdmiErr || H.problem ? `<div class="gkeyhelp" style="text-align:left;opacity:1;color:var(--pgm)">${esc(gfxHdmiErr || H.problem)}</div>` : ''}<div class="gkeyhelp" style="text-align:left">${esc(gfxHdmiHelp(H))}</div>`;
}
document.addEventListener('change', (e) => {
  const k = e.target && e.target.dataset && e.target.dataset.ghdmi;
  if (!k) return;
  if (k === 'screen' && !e.target.value) return;
  if (k === 'screen' && gfxHdmi && gfxHdmi.on && ((gfxHdmi.screens.find((s) => String(s.id) === e.target.value) || {}).here) && !confirm('That’s the screen you’re looking at. The graphics would cover it. Use it anyway?')) { gfxHdmiSig = ''; gfxHdmiRow(); return; }
  gfxHdmiSet({ [k]: e.target.value });
});
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-ghd]');
  if (!b || !gfxHdmiApi() || !gfxHdmi) return;
  if (b.dataset.ghd === 'preview') { gfxHdmiErr = ''; gfxHdmiApi().previewHdmi().then((r) => { gfxHdmiErr = r && r.ok === false ? r.error : ''; gfxHdmiRow(); }); return; }
  if (b.dataset.ghd === 'stop') { gfxHdmiSet({ on: false }); return; }
  const on = { on: true }, u = $('gfxhurl');
  if (u) on.url = u.value.trim();
  const s = gfxHdmi.display && gfxHdmi.screens.find((x) => x.id === gfxHdmi.display.id), others = gfxHdmi.screens.filter((x) => !x.here);
  if (!s && others.length === 1) on.screen = others[0].id; // only one it could be
  if (s && s.here && !confirm('That’s the screen you’re looking at. The graphics would cover it. Use it anyway?')) return;
  gfxHdmiSet(on);
});
function gfxRender() {
  let d = $('gfxdlg');
  if (!gfxOpen) { if (d) d.remove(); gfxView = null; gfxLiveView = null; return; }
  if (!d) {
    d = document.createElement('div');
    d.id = 'gfxdlg'; d.className = 'recdlg gfxdlg'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Graphics');
    document.body.appendChild(d);
    d.innerHTML = `<div class="rbox"><div class="rrow"><h2 style="flex:1">Graphics</h2><span id="gfxmsg" class="hint"></span><button data-a="undo" title="Undo the last design change">Undo</button><button data-a="retake" title="Bring back what you just took off">Bring back</button><button data-gall="1">Hide all</button><button class="on-red" data-a="clearall" title="Takes every graphic off and pauses sequences, repeats and schedules until you press Resume">CLEAR ALL</button><button data-a="quick">Quick-fire panel</button><button data-a="hostview">Host view</button><button data-gclose="1">Close</button></div>
     <div id="gfxalert"></div>
     <div class="rrow" id="gfxout"></div>
     <div class="rrow" id="gfxhdmi"></div>
     <div class="rrow" id="gfxpro"></div>
     <div class="gfxgrid"><div class="gfxleft"><div class="gadd">${GFX_KINDS.map(([k, l, ic]) => `<button data-gadd="${k}"><i class="ti ${ic}" aria-hidden="true"></i> ${l}</button>`).join('')}</div><div id="gfxlist"></div></div>
     <div class="gfxmid"><div id="gfxprev"><div id="gfxstage"></div><div id="gfxguide"></div><div id="gfxrs" title="Drag to resize"></div><div id="gfxrs2" title="Drag to make the picture bigger or smaller"></div></div>
      <div class="rrow" id="gfxtools"></div>
      <div id="gfxtpl"></div>
      <div class="gliverow"><div><div class="gsub">Live (what the graphics page shows)</div><div id="gfxlivebox"><div id="gfxlive"></div></div></div><p class="hint">Preview: what's on, plus the graphic you picked (faded if it's off). Back of the list = front on screen. Ctrl-click to pick several; Shift while dragging for fine steps.</p></div></div>
     <div class="gfxright" id="gfxed"></div></div>
     <div id="gfxmore"></div><div id="gfxwiz"></div></div>`;
    gfxView = GFX.mount($('gfxstage'), { ghosts: true, onPick: gfxPick });
    gfxLiveView = GFX.mount($('gfxlive'), { out: 'main', base: '' });
    $('gfxrs').addEventListener('pointerdown', gfxResizeStart);
    $('gfxrs2').addEventListener('pointerdown', gfxPicStart);
    d.addEventListener('click', gfxClick);
    d.addEventListener('input', gfxInput);
    d.addEventListener('change', gfxInput);
    d.addEventListener('toggle', (e) => { const s = e.target.closest && e.target.closest('details[data-sec]'); if (s) { if (s.open) gfxSecs.add(s.dataset.sec); else gfxSecs.delete(s.dataset.sec); } }, true);
    new ResizeObserver(gfxFit).observe($('gfxprev'));
    gfxTemplates();
  }
  const noWeb = ['hdmi', 'overlay'].includes(gfxWeb());
  const urls = gfxUrls(), bg = (gfxState && gfxState.page && gfxState.page.bg) || 'transparent';
  $('gfxout').innerHTML = `<span class="hint">${noWeb ? 'Graphics page address:' : 'Switcher web page address:'}</span><b style="user-select:all">${esc(urls[0])}</b>${noWeb ? '<span class="gchip">Send to switcher: Duet 8 ISO only</span>' : `<button data-gsend="${esc(urls[0])}" ${GSR.sw && GSR.sw.real ? '' : 'title="Connect to the switcher first"'}>Send to switcher</button>`}<a href="${esc(urls[0].replace(/^http:\/\/[^/]+/, location.origin))}" target="_blank" rel="noopener">Open in browser</a><a href="${esc(gfxUrls(2)[0].replace(/^http:\/\/[^/]+/, location.origin))}" target="_blank" rel="noopener" title="${esc(gfxUrls(2)[0])}">Second page</a><span id="gfxconn" class="gconn"></span>
   <span class="hint" style="margin-left:auto">Behind the graphics:</span><select data-gpage="bg">${gfxOpt([['transparent', noWeb ? 'Transparent' : 'Transparent (MP2K key)'], ['green', 'Green (chroma key)'], ['blue', 'Blue (chroma key)'], ['black', 'Black'], ['custom', 'Pick a color…']], bg)}</select>${bg === 'custom' ? `<input type="color" data-gpage="key" value="${esc((gfxState && gfxState.page && gfxState.page.key) || '#00b140')}" title="Color behind the graphics">` : ''}<div class="gkeyhelp">${esc(gfxKeyHelp(bg))}</div>`;
  if (gfxState) {
    gfxView.update(gfxShown(gfxState));
    gfxLiveView.update(gfxState);
    if (gfxSel && !gfxFind(gfxSel)) gfxSel = null;
    [...gfxMsel].forEach((id) => { if (!gfxFind(id)) gfxMsel.delete(id); });
    gfxView.select(gfxSel, gfxMsel);
  }
  gfxList(); gfxEditor(); gfxTools(); gfxMore(); gfxFit(); gfxHdmiRow();
  $('gfxwiz').innerHTML = gfxWizard && window.GFXT ? gfxWizardHtml() : '';
  setTimeout(gfxHandle, 200);
}

/* ---------- typing and picking in the window ---------- */
function gfxInput(e) {
  const t = e.target;
  const L = gfxCur();
  if (t.id === 'gfxgname') { gfxGName = t.value; return; }
  if (t.id === 'gfxpphost' || t.id === 'gfxppport') { if (gfxProForm) gfxProForm[t.id === 'gfxpphost' ? 'host' : 'port'] = t.value; return; }
  if (t.dataset.gpage) { if (e.type === 'input') return; gfxCmd({ op: 'page', page: { [t.dataset.gpage]: t.value } }); return; }
  if (t.dataset.brand) { if (e.type === 'input' && t.tagName === 'SELECT') return; if (e.type === 'input' && t.type === 'color') return; gfxCmd({ op: 'brand', brand: { [t.dataset.brand]: t.value } }); return; }
  if (t.dataset.page) { if (e.type === 'input') return; if (t.dataset.page === 'wunit') gfxCmd({ op: 'page', page: { weather: { unit: t.value } } }); else gfxCmd({ op: 'page', page: { [t.dataset.page]: t.checked } }); return; }
  if (t.dataset.gkey !== undefined) { if (e.type !== 'change') return; const gk = { ...(gfxState.page.groupKeys || {}) }; if (t.value) gk[t.dataset.gkey] = t.value; else delete gk[t.dataset.gkey]; gfxCmd({ op: 'page', page: { groupKeys: gk } }); return; }
  if (t.dataset.an !== undefined) { if (e.type !== 'change') return; const an = JSON.parse(JSON.stringify(gfxState.page.autoNames)); const a = an[+t.dataset.an]; if (!a) return; a[t.dataset.ak] = t.type === 'checkbox' ? t.checked : t.dataset.ak === 'input' ? +t.value : t.value; gfxCmd({ op: 'page', page: { autoNames: an } }); return; }
  if (t.dataset.rd !== undefined) { if (e.type !== 'change') return; gfxRdEdit(+t.dataset.rd, t.dataset.rk, t); return; }
  if (t.dataset.seq !== undefined) { if (!gfxSeqEdit) return; const st = gfxSeqEdit.steps[+t.dataset.seq]; if (!st) return; st[t.dataset.sk] = t.dataset.sk === 's' ? +t.value : t.value; if (t.dataset.sk === 'a' && e.type === 'change') gfxMore(); return; }
  if (t.id === 'gfxseqname') { if (gfxSeqEdit) gfxSeqEdit.name = t.value; return; }
  if (t.dataset.a === 'fxadd') { if (e.type !== 'change' || !t.value || !L) return; gfxPatch(L.id, { fx: [...L.fx, { t: t.value, speed: 5, size: 5 }] }, true); setTimeout(gfxEditor, 30); return; }
  if (t.dataset.a === 'layout') { if (e.type !== 'change' || !t.value || !L) return; const tp = window.GFXT.templates.find((x) => x.id === t.value); if (!tp) return; const p = window.GFXT.fill(tp.patch, gfxBrand()); delete p.text; delete p.name; delete p.items; delete p.x; delete p.y; if (!p.image) delete p.image; gfxPatch(L.id, { ...p, style: { ...gfxTplBase('lower').style, font: L.style.font, ...p.style } }, true); setTimeout(gfxEditor, 30); return; }
  if (t.dataset.a === 'grad') { if (e.type !== 'change' || !L) return; gfxPatch(L.id, { style: { bg2: t.checked ? L.style.accent || '#1b2a4a' : '' } }, true); setTimeout(gfxEditor, 30); return; }
  if (t.dataset.a === 'rlink') { if (e.type !== 'change' || !L) return; if (t.checked) gfxPatch(L.id, { style: { r: [L.style.r[0], L.style.r[0], L.style.r[0], L.style.r[0]] } }, true); else gfxPatch(L.id, { style: { r: [L.style.r[0], L.style.r[1] + 1, L.style.r[2], L.style.r[3]] } }, true); setTimeout(gfxEditor, 30); return; }
  if (t.dataset.a === 'day') { if (e.type !== 'change' || !L) return; const days = new Set(L.sched.days.split('')); if (t.checked) days.add(t.dataset.v); else days.delete(t.dataset.v); gfxPatch(L.id, { sched: { days: [...days].sort().join('') } }, true); return; }
  if (t.dataset.a === 'showall') { gfxShowAll = t.checked; try { localStorage.setItem('gsr-gfx-all', gfxShowAll ? '1' : '0'); } catch (x) {} gfxTools(); return; }
  if (t.dataset.a === 'offair') { gfxOffAir = t.checked; try { localStorage.setItem('gsr-gfx-offair', gfxOffAir ? '1' : '0'); } catch (x) {} if (!gfxOffAir && Object.keys(gfxDrafts).length) gfxSendDrafts(); return; }
  if (!L) return;
  if (t.dataset.r !== undefined) {
    const v = +t.value;
    const r = t.dataset.r === 'all' ? [v, v, v, v] : L.style.r.map((x, i) => (i === +t.dataset.r ? v : x));
    gfxPatch(L.id, { style: { r } }, e.type === 'change');
    const lb = t.closest('.gf') && t.closest('.gf').querySelector('b'); if (lb) lb.textContent = v;
    return;
  }
  if (t.dataset.fx !== undefined) { const fx = JSON.parse(JSON.stringify(L.fx)); const x = fx[+t.dataset.fx]; if (!x) return; x[t.dataset.fk] = +t.value; gfxPatch(L.id, { fx }, e.type === 'change'); return; }
  if (t.dataset.gitem !== undefined) {
    const items = JSON.parse(JSON.stringify(L.items)); const it = items[+t.dataset.gitem]; if (!it) return;
    const fk = t.dataset.gf; it[fk] = fk === 'n' ? +t.value || 0 : t.value; if (fk === 'icon' && !t.value) delete it.icon; if (fk === 'img' && !t.value) delete it.img;
    gfxPatch(L.id, { items }, e.type === 'change'); return;
  }
  if (t.dataset.gfile) { if (e.type !== 'change') return; gfxSetFile(t.dataset.gfile, t.value); return; }
  const key = t.dataset.gk;
  if (!key) return;
  if (e.type === 'input' && (t.type === 'checkbox' || t.tagName === 'SELECT' || t.type === 'time')) return;
  if (e.type === 'input' && t.type === 'color') { gfxPatch(L.id, gfxPath(key, t.value), false); return; }
  let v = t.type === 'checkbox' ? t.checked : t.type === 'number' || t.type === 'range' ? +t.value : t.value;
  if (t.type === 'number' && !Number.isFinite(v)) return;
  if (key === 'image' && L.kind === 'image' && /\.(mp4|webm|mov)$/.test(String(v))) { gfxPatch(L.id, { video: v, image: '' }, true); setTimeout(gfxEditor, 30); return; }
  gfxPatch(L.id, gfxPath(key, v), e.type === 'change');
  if (key === 'name' || key === 'group' || key === 'hotkey') gfxList();
  if (t.type === 'range') { const lb = t.closest('.gf') && t.closest('.gf').querySelector('b'); if (lb) lb.textContent = v; }
  if (e.type === 'change' && ['build', 'buildOut', 'animMs', 'stagger', 'energy', 'anim'].includes(key)) { const id = L.id; setTimeout(() => gfxView && gfxView.replay(id), 250); }
  if (e.type === 'change' && (t.tagName === 'SELECT' || t.type === 'checkbox')) setTimeout(gfxEditor, 30);
}
function gfxRdEdit(i, k, t) {
  const items = JSON.parse(JSON.stringify(gfxState.rundown.items));
  const it = items[i];
  if (!it) return;
  if (k === 'show' || k === 'groups') { const s = new Set(it[k]); if (t.checked) s.add(t.dataset.v); else s.delete(t.dataset.v); it[k] = [...s]; }
  else it[k] = t.type === 'checkbox' ? t.checked : t.value;
  gfxCmd({ op: 'rdSave', items });
}
function gfxAlign(v) {
  const ids = [...new Set([...gfxMsel, gfxSel].filter(Boolean))];
  const ls = ids.map(gfxFind).filter(Boolean);
  if (ls.length < 2) return;
  const hOf = (L) => { const el = gfxView.layerEl(L.id); return el ? Math.round(el.getBoundingClientRect().height / ($('gfxprev').clientWidth / GFX.W)) : L.h; };
  const minX = Math.min(...ls.map((L) => L.x)), maxX = Math.max(...ls.map((L) => L.x + L.w)), minY = Math.min(...ls.map((L) => L.y)), maxY = Math.max(...ls.map((L) => L.y + hOf(L)));
  const list = ls.map((L) => {
    const h = hOf(L);
    const p = v === 'left' ? { x: minX } : v === 'right' ? { x: maxX - L.w } : v === 'hcenter' ? { x: Math.round((minX + maxX) / 2 - L.w / 2) } : v === 'top' ? { y: minY } : v === 'bottom' ? { y: maxY - h } : { y: Math.round((minY + maxY) / 2 - h / 2) };
    return { id: L.id, patch: p };
  });
  gfxPatchMany(list);
}
// a CSV or Excel file -> list items (first column, second column)
async function gfxImportList(file) {
  const L = gfxCur();
  if (!L || !file) return;
  let rows = [];
  try {
    if (/\.xlsx$/i.test(file.name)) rows = await gfxReadXlsx(await file.arrayBuffer());
    else rows = gfxCsv(await file.text());
  } catch (e) { gfxMsg = 'Could not read that file. Save it as CSV and try again.'; gfxHead(); return; }
  rows = rows.filter((r) => r.some((c) => String(c).trim()));
  if (rows.length > 1 && /name|title|line|headline|text/i.test(rows[0].join(' '))) rows.shift();
  const items = rows.slice(0, 200).map((r) => ({ a: String(r[0] || ''), b: String(r[1] || '') }));
  gfxPatch(L.id, { items, idx: 0 }, true);
  gfxMsg = items.length + ' lines read from ' + file.name + '.';
  setTimeout(gfxRender, 60);
}
function gfxCsv(txt) { const rows = []; let row = [], cur = '', q = false; const s = String(txt).replace(/^﻿/, ''); const sep = (s.split('\n')[0].match(/;/g) || []).length > (s.split('\n')[0].match(/,/g) || []).length ? ';' : ','; for (let i = 0; i < s.length; i++) { const ch = s[i]; if (q) { if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === sep) { row.push(cur); cur = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += ch; } if (cur || row.length) { row.push(cur); rows.push(row); } return rows; }
// a small reader for .xlsx (a zip of XML files): the first sheet's first two columns
async function gfxReadXlsx(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip');
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = {};
  for (let k = 0; k < n; k++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
    files[name] = { method, csize, off };
    p += 46 + nl + xl + cl;
  }
  async function read(name) {
    const f = files[name];
    if (!f) return '';
    const lnl = dv.getUint16(f.off + 26, true), lxl = dv.getUint16(f.off + 28, true);
    const data = u8.subarray(f.off + 30 + lnl + lxl, f.off + 30 + lnl + lxl + f.csize);
    if (f.method === 0) return new TextDecoder().decode(data);
    const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new TextDecoder().decode(await new Response(ds).arrayBuffer());
  }
  const parser = new DOMParser();
  const ss = parser.parseFromString(await read('xl/sharedStrings.xml') || '<sst/>', 'application/xml');
  const shared = [...ss.getElementsByTagName('si')].map((si) => [...si.getElementsByTagName('t')].map((t) => t.textContent).join(''));
  const sheetName = Object.keys(files).filter((x) => /^xl\/worksheets\/sheet\d+\.xml$/.test(x)).sort()[0];
  const sh = parser.parseFromString(await read(sheetName), 'application/xml');
  return [...sh.getElementsByTagName('row')].map((r) => {
    const out = [];
    [...r.getElementsByTagName('c')].forEach((c) => {
      const ref = c.getAttribute('r') || '';
      const col = (ref.match(/^[A-Z]+/) || ['A'])[0].split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const v = c.getElementsByTagName('v')[0], is = c.getElementsByTagName('t')[0];
      const val = c.getAttribute('t') === 's' ? shared[+(v && v.textContent)] : c.getAttribute('t') === 'inlineStr' ? is && is.textContent : v && v.textContent;
      out[col] = val == null ? '' : val;
    });
    return out;
  });
}
function gfxClick(e) {
  const tgt = e.target;
  if (tgt.dataset && tgt.dataset.gck) { e.stopPropagation(); const id = tgt.dataset.gck; if (tgt.checked) gfxMsel.add(id); else gfxMsel.delete(id); if (gfxView) gfxView.select(gfxSel, gfxMsel); gfxList(); gfxTools(); return; }
  if (tgt.dataset && tgt.dataset.gckgrp != null) { e.stopPropagation(); const ids = gfxState.layers.filter((x) => x.group === tgt.dataset.gckgrp).map((x) => x.id); ids.forEach((id) => tgt.checked ? gfxMsel.add(id) : gfxMsel.delete(id)); if (gfxView) gfxView.select(gfxSel, gfxMsel); gfxList(); gfxTools(); return; }
  if (tgt.dataset && tgt.dataset.a === 'tickall') { e.stopPropagation(); const ids = gfxState.layers.map((x) => x.id); if (tgt.checked) ids.forEach((id) => gfxMsel.add(id)); else gfxMsel.clear(); if (gfxView) gfxView.select(gfxSel, gfxMsel); gfxList(); gfxTools(); return; }
  if (tgt.id === 'gfxgname' || (tgt.tagName === 'INPUT' && tgt.type !== 'checkbox' && tgt.type !== 'radio') || tgt.tagName === 'SELECT' || tgt.tagName === 'TEXTAREA') return;
  const b = tgt.closest('button,[data-gsel]');
  if (!b) return;
  const ds = b.dataset;
  const L = gfxCur();
  if (ds.gclose) { if (GSR.ownWindow) { GSR.closeWin(); return; } gfxOpen = false; gfxRender(); return; }
  if (ds.gtog) { e.stopPropagation(); const T = gfxFind(ds.gtog); if (T) { T.on = !T.on; if (!T.on && gfxDrafts[T.id]) gfxSendDrafts(T.id); gfxView && gfxView.update(gfxShown(gfxState)); gfxList(); gfxEditor(); } gfxCmd({ op: 'toggle', id: ds.gtog, start: true }); return; }
  if (ds.gup || ds.gdown) { e.stopPropagation(); const ids = gfxState.layers.map((l) => l.id), id = ds.gup || ds.gdown, i = ids.indexOf(id), j = ds.gup ? i + 1 : i - 1; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; gfxCmd({ op: 'order', ids }); return; }
  if (ds.gsel) { gfxSel = ds.gsel; gfxView && gfxView.select(gfxSel, gfxMsel); gfxList(); gfxEditor(); gfxTools(); gfxHandle(); return; }
  if (ds.gadd) { gfxCmd({ op: 'add', kind: ds.gadd, patch: gfxAddPatch(ds.gadd) }).then((r) => { if (r && r.ok) { gfxSel = r.id; setTimeout(gfxRender, 60); } }); return; }
  if (ds.ggrp) { e.stopPropagation(); const on = ds.gon === '1'; gfxState.layers.forEach((x) => { if (x.group === ds.ggrp) x.on = on; }); gfxView && gfxView.update(gfxShown(gfxState)); gfxList(); gfxEditor(); gfxCmd({ op: 'group', group: ds.ggrp, on, start: true }); return; }
  if (ds.gall) { gfxCmd({ op: 'hideAll' }); return; }
  if (ds.gdup) { gfxCmd({ op: 'duplicate', id: ds.gdup }).then((r) => { if (r && r.ok) { gfxSel = r.id; setTimeout(gfxRender, 60); } }); return; }
  if (ds.gdel) { const T = gfxFind(ds.gdel); if (T && confirm('Delete “' + T.name + '”?')) gfxCmd({ op: 'remove', id: ds.gdel }); return; }
  if (ds.gcd) { const a = ds.gcd; if (a === 'set') { const m = +($('gcdm') || {}).value || 0, s = +($('gcds') || {}).value || 0; gfxCmd({ op: 'cd', id: gfxSel, action: 'set', seconds: m * 60 + s }); } else gfxCmd({ op: 'cd', id: gfxSel, action: a, seconds: +ds.gsec || 0 }); return; }
  if (ds.gsend) { if (!GSR.sw || !GSR.sw.real) { gfxMsg = 'Connect to the switcher first.'; gfxHead(); return; } GSR.sw.send('browser', 'set', [0, ds.gsend]); gfxMsg = 'Sent to the switcher’s web page (MP2). ' + gfxKeyHelp((gfxState && gfxState.page && gfxState.page.bg) || 'transparent'); gfxHead(); return; }
  const a = ds.a, v = ds.v;
  switch (a) {
    case 'undo': gfxCmd({ op: 'undo' }); break;
    case 'clearall': gfxState.layers.forEach((x) => (x.on = false)); gfxView && gfxView.update(gfxShown(gfxState)); gfxCmd({ op: 'clearAll' }); break;
    case 'resume': gfxCmd({ op: 'resume' }); break;
    case 'seqstop': gfxCmd({ op: 'seqStop', id: v }); break;
    case 'seqpause': gfxCmd({ op: 'seqPause', id: v }); break;
    case 'seqresume': gfxCmd({ op: 'seqResume', id: v }); break;
    case 'retake': gfxCmd({ op: 'retake' }); break;
    case 'quick': window.open('/quick' + (GSR.pin ? '#pin=' + encodeURIComponent(GSR.pin) : ''), 'gsrquick', 'width=900,height=700'); break;
    case 'hostview': window.open('/host' + (GSR.pin ? '#pin=' + encodeURIComponent(GSR.pin) : ''), 'gsrhost', 'width=1100,height=700'); break;
    case 'tpl': gfxAddTpl(v); break;
    case 'tplcat': gfxTplCat = v; gfxTemplates(); break;
    case 'pkg': gfxAddPkg(v); break;
    case 'look': gfxApplyLook(v); break;
    case 'tab': gfxTab = v; gfxMore(); break;
    case 'wizard': gfxWizard = true; gfxRender(); break;
    case 'wizskip': gfxWizard = false; try { localStorage.setItem('gsr-gfx-wizard', '1'); } catch (x) {} gfxRender(); break;
    case 'wizgo': gfxWizardGo(); break;
    case 'upload': { const key = ds.key; gfxFile(GFX_ACCEPT[ds.kind] || GFX_ACCEPT.image, (r) => gfxSetFile(key, r.id)); break; }
    case 'browse': gfxBrowse(ds.key, ds.kind); break;
    case 'missfind': { const u = gfxUsersOf(v)[0]; if (u) gfxPick(u.id, {}); break; }
    case 'missforget': {
      const l = (gfxState.links || []).find((x) => x.id === v), users = gfxUsersOf(v);
      const msg = 'Forget “' + (l ? l.name : v) + '”?\n\nThe app stops looking for it. The file itself is not deleted.' + (users.length ? '\n\nThese graphics lose it (their other settings stay): ' + users.map((x) => x.name).join(', ') : '');
      if (confirm(msg)) gfxCmd({ op: 'linkRemove', id: v });
      break;
    }
    case 'sendDraft': gfxSendDrafts(ds.id); break;
    case 'dropDraft': delete gfxDrafts[ds.id]; gfxRender(); break;
    case 'copystyle': if (L) { gfxStyleClip = { style: JSON.parse(JSON.stringify(L.style)), fx: JSON.parse(JSON.stringify(L.fx)), anim: L.anim, animMs: L.animMs, build: L.build || '', buildOut: L.buildOut || 'reverse', energy: L.energy == null ? 1 : L.energy, stagger: L.stagger == null ? 90 : L.stagger, deco: { ...(L.deco || {}) } }; gfxMsg = 'Style copied: pick other graphics and press Paste style.'; gfxTools(); } break;
    case 'pastestyle': { if (!gfxStyleClip) break; const ids = [...new Set([...gfxMsel, gfxSel].filter(Boolean))]; gfxPatchMany(ids.map((id) => ({ id, patch: gfxStyleClip }))); break; }
    case 'align': gfxAlign(v); break;
    case 'groupit': case 'ungroup': {
      const name = a === 'ungroup' ? '' : (($('gfxgname') || {}).value || '').trim();
      if (a === 'groupit' && !name) { gfxMsg = 'Type a group name first.'; gfxHead(); break; }
      gfxCmd({ op: 'updateMany', list: [...gfxMsel].map((id) => ({ id, patch: { group: name } })) });
      gfxMsel.clear(); gfxGName = null; gfxMsg = ''; break;
    }
    case 'delpicked': {
      const picked = gfxState.layers.filter((x) => gfxMsel.has(x.id));
      if (!picked.length) break;
      const locked = picked.filter((x) => x.locked).length, live = picked.filter((x) => x.on).length;
      const msg = 'Delete ' + picked.length + ' graphic' + (picked.length > 1 ? 's' : '') + '?' +
        (live ? '\n\n' + live + ' of them ' + (live > 1 ? 'are' : 'is') + ' ON AIR and will disappear now.' : '') +
        (locked ? '\n\n' + locked + ' locked one' + (locked > 1 ? 's are' : ' is') + ' kept.' : '') +
        '\n\nUndo brings them back.';
      if (!confirm(msg)) break;
      gfxCmd({ op: 'removeMany', ids: picked.map((x) => x.id) });
      picked.forEach((x) => { gfxMsel.delete(x.id); delete gfxDrafts[x.id]; });
      if (picked.some((x) => x.id === gfxSel && !x.locked)) gfxSel = null;
      gfxMsg = ''; break;
    }
    case 'replay': if (L && gfxView) gfxView.replay(L.id); break;
    case 'untick': gfxMsel.clear(); gfxGName = null; gfxView && gfxView.select(gfxSel, gfxMsel); gfxList(); gfxTools(); break;
    case 'fullwidth': if (L) { gfxPatch(L.id, { x: 0, w: 1920, style: { fill: true } }, true); setTimeout(gfxRender, 60); } break;
    case 'fullscreen': if (L) { gfxPatch(L.id, { x: 0, y: 0, w: 1920, h: 1080, style: { fixed: true, fill: true, size: Math.max(L.style.size, 200), size2: Math.max(L.style.size2, 40), bgAlpha: 1, align: 'center' } }, true); setTimeout(gfxRender, 60); } break;
    case 'center': if (L) { const el = gfxView.layerEl(L.id); const h = el ? Math.round(el.getBoundingClientRect().height / ($('gfxprev').clientWidth / GFX.W)) : L.h; gfxPatch(L.id, v === 'x' ? { x: Math.round((1920 - L.w) / 2) } : { y: Math.round((1080 - h) / 2) }, true); setTimeout(gfxPos, 40); } break;
    case 'rset': if (L) { gfxPatch(L.id, { style: { r: v.split(',').map(Number) } }, true); setTimeout(gfxEditor, 30); } break;
    case 'icon': if (L) { gfxPatch(L.id, { shape: { icon: v } }, true); setTimeout(gfxEditor, 30); } break;
    case 'emoji': if (L) { gfxPatch(L.id, { shape: { emoji: v } }, true); setTimeout(gfxEditor, 30); } break;
    case 'fxdel': if (L) { gfxPatch(L.id, { fx: L.fx.filter((x, i) => i !== +v) }, true); setTimeout(gfxEditor, 30); } break;
    case 'score': gfxCmd({ op: 'score', id: gfxSel, team: ds.t, add: +v }); break;
    case 'vote': gfxCmd({ op: 'vote', id: gfxSel, i: +v, add: 1 }); break;
    case 'itemadd': if (L) { gfxPatch(L.id, { items: [...L.items, L.kind === 'poll' ? { a: 'Answer', n: 0 } : { a: '' }] }, true); setTimeout(gfxEditor, 30); } break;
    case 'itemdel': if (L) { gfxPatch(L.id, { items: L.items.filter((x, i) => i !== +v) }, true); setTimeout(gfxEditor, 30); } break;
    case 'itemgo': gfxCmd({ op: 'item', id: gfxSel, action: 'go', idx: +v, show: true }); break;
    case 'item': gfxCmd({ op: 'item', id: gfxSel, action: v }); break;
    case 'itemimport': { const i = document.createElement('input'); i.type = 'file'; i.accept = '.csv,.txt,.xlsx'; i.onchange = () => gfxImportList(i.files[0]); i.click(); break; }
    case 'showsave': { const n = (($('gfxshowname') || {}).value || '').trim(); if (!n) { gfxMsg = 'Type a name for the show.'; gfxHead(); break; } gfxCmd({ op: 'showSave', name: n }).then((r) => { if (r && r.ok) { gfxMsg = 'Saved “' + n + '”.'; gfxHead(); } }); break; }
    case 'showsave2': gfxCmd({ op: 'showSave', name: v }).then((r) => { if (r && r.ok) { gfxMsg = 'Saved “' + v + '”.'; gfxHead(); } }); break;
    case 'showload': if (confirm('Load “' + v + '”? The graphics you have now are replaced (save them as a show first if you want them). Undo brings them back.')) gfxCmd({ op: 'showLoad', name: v }); break;
    case 'showdel': if (confirm('Delete the saved show “' + v + '”?')) gfxCmd({ op: 'showDelete', name: v }); break;
    case 'export': { const q = GSR.pin ? '?pin=' + encodeURIComponent(GSR.pin) : ''; const link = document.createElement('a'); link.href = '/api/gfx-export' + q; link.download = 'GoStream-Remote-graphics.gsrgfx'; document.body.appendChild(link); link.click(); link.remove(); break; }
    case 'import': { const i = document.createElement('input'); i.type = 'file'; i.accept = '.gsrgfx,.json'; i.onchange = async () => { const f = i.files[0]; if (!f) return; const mode = confirm('Replace the graphics you have now?\n\nOK = replace them, Cancel = add these next to them.') ? 'replace' : 'add'; const r = await (await fetch('/api/gfx-import?mode=' + mode, { method: 'POST', headers: { 'X-GSR': '1', 'X-PIN': GSR.pin, 'Content-Type': 'application/json' }, body: f })).json().catch(() => ({ ok: false })); gfxMsg = r.ok ? r.n + ' graphics added.' + (r.linked && r.linked.length ? ' Videos or pictures that were on the other computer need picking again: ' + r.linked.join(', ') : '') : r.error || 'Could not read that file.'; gfxHead(); }; i.click(); break; }
    case 'seqnew': gfxSeqEdit = { name: 'Sequence ' + ((gfxState.seqs || []).length + 1), steps: [{ a: 'show', id: (gfxState.layers[0] || {}).id || '', s: 1 }, { a: 'wait', s: 6 }, { a: 'hide', id: (gfxState.layers[0] || {}).id || '', s: 1 }] }; gfxMore(); break;
    case 'seqedit': { const s = (gfxState.seqs || []).find((x) => x.id === v); gfxSeqEdit = s ? JSON.parse(JSON.stringify(s)) : null; gfxMore(); break; }
    case 'seqaddstep': if (gfxSeqEdit) { gfxSeqEdit.steps.push({ a: 'wait', s: 2 }); gfxMore(); } break;
    case 'seqdelstep': if (gfxSeqEdit) { gfxSeqEdit.steps.splice(+v, 1); gfxMore(); } break;
    case 'seqsave': if (gfxSeqEdit) gfxCmd({ op: 'seqSave', seq: gfxSeqEdit }).then((r) => { if (r && r.ok) { gfxSeqEdit = null; gfxMore(); } }); break;
    case 'seqdel': if (gfxSeqEdit && confirm('Delete this sequence?')) gfxCmd({ op: 'seqDelete', id: gfxSeqEdit.id }).then(() => { gfxSeqEdit = null; gfxMore(); }); break;
    case 'seqcancel': gfxSeqEdit = null; gfxMore(); break;
    case 'seqrun': gfxCmd({ op: 'seqRun', id: v }); break;
    case 'rd': gfxCmd({ op: 'rd', action: v }); break;
    case 'rdgo': gfxCmd({ op: 'rd', action: 'go', idx: +v }); break;
    case 'rdadd': gfxCmd({ op: 'rdSave', items: [...gfxState.rundown.items, { name: 'Segment ' + (gfxState.rundown.items.length + 1), show: [], groups: [], seq: '', hideOthers: true }] }); break;
    case 'rddel': gfxCmd({ op: 'rdSave', items: gfxState.rundown.items.filter((x, i) => i !== +v) }); break;
    case 'cadd': { const text = (($('gfxctext') || {}).value || '').trim(); if (!text) break; gfxCmd({ op: 'comment', action: 'add', name: ($('gfxcname') || {}).value || '', from: ($('gfxcfrom') || {}).value || '', text }).then(() => { ['gfxctext'].forEach((id) => { const x = $(id); if (x) x.value = ''; }); }); break; }
    case 'cshow': gfxCmd({ op: 'comment', action: 'show', cid: v }); break;
    case 'cdel': gfxCmd({ op: 'comment', action: 'remove', cid: v }); break;
    case 'anadd': { const first = gfxState.layers.find((l) => l.kind === 'lower' || l.kind === 'text'); if (!first) { gfxMsg = 'Add a lower third first.'; gfxHead(); break; } gfxCmd({ op: 'page', page: { autoNames: [...gfxState.page.autoNames, { input: 0, id: first.id, once: true }] } }); break; }
    case 'andel': gfxCmd({ op: 'page', page: { autoNames: gfxState.page.autoNames.filter((x, i) => i !== +v) } }); break;
    case 'anreset': apiCmd({ type: 'gfx', op: 'autoNamesReset' }).then(() => { gfxMsg = 'Next time each camera goes live counts as the first time.'; gfxHead(); }); break;
    case 'ppedit': apiCmd({ type: 'gfx', op: 'ppGet' }).then((x) => { if (x && x.ok) gfxProForm = { host: x.host, port: x.port }; else gfxMsg = (x && x.error) || 'Could not open that.'; gfxRender(); }); return;
    case 'ppcancel': gfxProForm = null; gfxMore(); return;
    case 'ppsave': gfxProForm = { host: $('gfxpphost').value.trim(), port: $('gfxppport').value.trim() }; gfxMsg = ''; gfxCmd({ op: 'ppSet', ...gfxProForm }).then((x) => { if (x && x.ok) { gfxProForm = null; gfxRender(); } }); return;
    case 'geo': { const q = (($('gfxwq') || {}).value || '').trim(); apiCmd({ type: 'gfx', op: 'geocode', q }).then((r) => { const box = $('gfxgeo'); if (!box) return; box.innerHTML = r && r.ok ? (r.places.length ? r.places.map((p) => `<button data-a="geopick" data-lat="${p.lat}" data-lon="${p.lon}" data-name="${esc(p.name)}">${esc(p.name)}</button>`).join(' ') : '<p class="hint">Nothing found.</p>') : `<p class="hint">${esc((r && r.error) || 'Could not look that up.')}</p>`; }); break; }
    case 'geopick': gfxCmd({ op: 'page', page: { weather: { place: ds.name, lat: +ds.lat, lon: +ds.lon } } }); break;
  }
}
// sensible starting points for graphics added with the buttons on the left
function gfxAddPatch(kind) {
  const b = gfxBrand();
  const p = { style: { font: b.font } };
  if (['lower', 'clock', 'countdown', 'text', 'ticker', 'poll', 'weather'].includes(kind)) Object.assign(p.style, { bg: b.dark, color: b.light, accent: b.primary, color2: kind === 'lower' ? b.primary : p.style.color2 });
  if (p.style.color2 === undefined) delete p.style.color2;
  if (kind === 'image' && b.logo) p.image = b.logo;
  if (kind === 'ticker') p.ticker = { labelBg: b.secondary };
  return p;
}

/* ---------- keys: show / hide graphics and groups from the keyboard (not while typing) ---------- */
document.addEventListener('keydown', (e) => {
  if (!gfxState || e.ctrlKey || e.metaKey || e.altKey) return;
  const a = document.activeElement;
  if (a && (/INPUT|SELECT|TEXTAREA/.test(a.tagName) || a.isContentEditable)) return;
  const k = e.key;
  if (!/^(F([1-9]|1[0-2])|[0-9])$/.test(k)) return;
  const L = gfxState.layers.find((x) => x.hotkey === k);
  const g = Object.entries(gfxState.page.groupKeys || {}).find(([, v]) => v === k);
  if (!L && !g) return;
  e.preventDefault();
  if (L) apiCmd({ type: 'gfx', op: 'toggle', id: L.id, start: true });
  if (g) apiCmd({ type: 'gfx', op: 'group', group: g[0], start: true });
});

/* ---------- looks of the window ---------- */
(function () {
  const st = document.createElement('style');
  st.textContent = `
.gfxdlg .rbox{width:min(1680px,100%)}
.gfxgrid{display:grid;grid-template-columns:260px minmax(0,1fr) 340px;gap:14px;align-items:start}
@media (max-width:1100px){.gfxgrid{grid-template-columns:1fr}}
.gadd{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px}.gadd button{min-height:40px;font-size:13px;padding:6px 8px}
.gfxrow{display:flex;align-items:center;gap:6px;padding:6px;border:1px solid var(--line);border-radius:10px;margin-bottom:6px;cursor:pointer}
.gfxrow.sel{border-color:#378add;background:rgba(55,138,221,.12)}.gfxrow.msel{border-color:#1d9e75}.gfxrow .gname{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}
.gfxrow .gon{min-width:52px;padding:6px 8px;font-size:13px}.gfxrow .gsm,.gsm{padding:4px 7px;font-size:11px;min-width:0;min-height:0}
.gfxrow .gtick{width:20px;height:20px;flex:none;margin:0 2px 0 0;accent-color:#378add}
.gfxrow kbd,.gfxgh kbd,.gitem kbd{font-size:10px;border:1px solid var(--line);border-radius:4px;padding:0 4px;color:var(--muted,#9aa3ae)}
.gdraft{font-style:normal;font-size:11px;color:#f5b942}
.gkeyhelp{flex-basis:100%;font-size:12.5px;opacity:.8;text-align:right;margin-top:2px}.gfxsticky{position:sticky;top:0;z-index:5;background:var(--panel);padding-top:4px;box-shadow:0 6px 8px -6px rgba(0,0,0,.5)}.gfxtickall{display:flex;align-items:center;gap:8px;font-size:14px;margin:0 0 6px 4px;cursor:pointer}.gfxtickall input{width:20px;height:20px}.gfxgh .gtick{margin-right:6px}.gfxgbar{border:1px solid #378add;border-radius:12px;padding:8px;margin-bottom:8px;display:flex;flex-direction:column;gap:6px}.gfxgbar input[type=text]{width:100%;box-sizing:border-box;flex:none;height:38px;min-height:38px}.gfxgbar .rrow{flex-wrap:wrap;gap:6px}
.gfxgrp{border:1px solid var(--line);border-radius:12px;padding:6px;margin-bottom:8px;background:rgba(255,255,255,.02)}
.gfxgh{display:flex;align-items:center;gap:8px;padding:2px 2px 6px}.gfxgh .gname{flex:1;min-width:0;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gfxgh button{flex:none}
#gfxprev{position:relative;width:100%;border-radius:10px;overflow:hidden;background:#1c1f26 repeating-conic-gradient(#20242c 0 25%,#181b21 0 50%) 0 0/40px 40px;border:1px solid var(--line)}
#gfxstage{position:absolute;left:0;top:0}
#gfxguide{position:absolute;inset:0;pointer-events:none;z-index:4}#gfxguide.vx::before{content:"";position:absolute;left:50%;top:0;bottom:0;border-left:1px dashed #e24bd2}#gfxguide.vy::after{content:"";position:absolute;top:50%;left:0;right:0;border-top:1px dashed #e24bd2}
#gfxprev::after{content:"";position:absolute;left:5%;top:5%;right:5%;bottom:5%;border:1px dashed rgba(255,255,255,.12);pointer-events:none;z-index:3}
#gfxrs2{position:absolute;width:18px;height:18px;border-radius:50%;background:#1d9e75;border:2px solid #fff;cursor:nwse-resize;z-index:6;display:none}
#gfxrs{position:absolute;width:18px;height:18px;border-radius:50%;background:#378add;border:2px solid #fff;cursor:nwse-resize;z-index:5;display:none}
#gfxtools{margin:8px 0;flex-wrap:wrap;gap:6px;align-items:center}#gfxtools button{min-height:34px;font-size:13px;padding:4px 10px}.gsep{width:1px;height:24px;background:var(--line)}
#gfxtpl{border:1px solid var(--line);border-radius:12px;padding:8px}
.gtcats{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}.gtcats button{min-height:32px;font-size:13px;padding:4px 10px}
.gtrow{display:flex;gap:10px;overflow-x:auto;padding-bottom:6px}
.gtpl{flex:0 0 200px;display:flex;flex-direction:column;gap:4px;padding:6px;min-height:0;font-size:12px;text-align:left}
.gtv{position:relative;width:100%;aspect-ratio:16/9;border-radius:6px;overflow:hidden;background:radial-gradient(120% 90% at 30% 30%,#5b6b7d,#2a3340 55%,#151a21)}
.gtv::after{content:"";position:absolute;left:58%;top:18%;width:20%;height:70%;border-radius:45% 45% 10% 10%;background:linear-gradient(#8a7a6a,#4b4038);z-index:0}
.gts{position:absolute;left:0;top:0;transform-origin:0 0;z-index:1}
.gpkg{flex:0 0 220px;display:flex;flex-direction:column;gap:4px;padding:14px;text-align:left}.gpkg span{font-size:12px;color:var(--muted,#9aa3ae)}
.gliverow{display:grid;grid-template-columns:300px 1fr;gap:12px;align-items:start;margin-top:10px}
#gfxlivebox{position:relative;width:100%;border-radius:8px;overflow:hidden;border:1px solid var(--line);background:#000}#gfxlive{position:absolute;left:0;top:0}
.gconn{font-size:12px;color:var(--muted,#9aa3ae)}.gconn::before{content:"";display:inline-block;width:9px;height:9px;border-radius:50%;background:#888;margin-right:6px;vertical-align:middle}.gconn.ok{color:#5dcaa5}.gconn.ok::before{background:#1d9e75}.gconn.bad{color:var(--pgm)}.gconn.bad::before{background:#e5484d}#gfxppsay{font-size:14px;margin-top:6px}#gfxppsay::before{width:14px;height:14px}#gfxppsay.ok::before{background:#22c55e;box-shadow:0 0 6px #22c55e}
.gfxright{display:flex;flex-direction:column;gap:8px;max-height:80vh;overflow:auto;padding-right:4px}
.gfxright .gf{display:flex;flex-direction:column;gap:3px;font-size:13px}.gfxright .gf>*{flex:none}.gfxright .gf input,.gfxright .gf select{flex:none!important;height:36px;min-height:36px}.gfxright .gf>span{color:var(--muted,#9aa3ae)}
.gfxright input[type=text],.gfxright input[type=number],.gfxright input[type=url],.gfxright input[type=time],.gfxright select,.gfxright textarea{min-height:36px;width:100%;box-sizing:border-box}
.gfxright textarea{background:var(--btn,#1f242d);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:6px 10px;font:inherit;resize:vertical}
.gfxright input[type=number],.gfxright input[type=url],.gfxright input[type=time]{background:var(--btn,#1f242d);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:0 10px}
.gfxright input[type=color]{width:100%;height:36px;padding:2px}.gfxright .g2,.g2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.g4{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.gfxright .gchk,.gchk{display:flex;align-items:center;gap:8px;font-size:14px}.gfxright .gbig{flex:1;min-height:44px;font-size:16px}
.gchks{display:flex;flex-wrap:wrap;gap:4px 14px}.gdays{display:flex;flex-wrap:wrap;gap:4px 10px}.gdays .gchk{font-size:13px}
.gsecd{border:1px solid var(--line);border-radius:10px;padding:0 10px}.gsecd>summary{cursor:pointer;font-size:12px;letter-spacing:1.2px;text-transform:uppercase;color:var(--muted,#9aa3ae);font-weight:700;padding:10px 0}
.gsecb{display:flex;flex-direction:column;gap:8px;padding-bottom:10px}.gsub{font-size:12px;letter-spacing:1px;text-transform:uppercase;color:var(--muted,#9aa3ae);font-weight:700;margin-top:6px}
.gsmall{flex-wrap:wrap;gap:6px}.gsmall button{min-height:32px;font-size:13px;padding:4px 10px}.gtight{gap:6px;align-items:center}.gtight input[type=color]{flex:1}
.gicons{display:flex;flex-wrap:wrap;gap:4px}.gicons button{min-width:38px;min-height:38px;padding:4px;font-size:20px;display:flex;align-items:center;justify-content:center}
.gitem{display:flex;align-items:center;gap:6px;margin-bottom:4px}.gitem input[type=text]{flex:1;min-width:0}.gitem select{flex:1;min-width:0}.gitem.cur{outline:2px solid #1d9e75;border-radius:8px}.gin{font-size:11px;color:var(--muted,#9aa3ae);min-width:16px}
.gfxrowfx{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px}.gfxrowfx label{display:flex;align-items:center;gap:4px}.gfxrowfx input[type=range]{width:80px}
.gcorners{display:flex;flex-direction:column;gap:6px;border:1px solid var(--line);border-radius:10px;padding:8px}
.gscore{gap:6px;align-items:center;flex-wrap:wrap}.gscore button{min-height:34px;padding:4px 10px}
.gdraftbar{border:1px solid #f5b942;border-radius:10px;padding:8px;font-size:13px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.hint.warn{color:#f5b942}
#gfxpro{flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0;padding:8px 10px;border:1px solid var(--line);border-radius:12px}#gfxpro:empty{display:none}
#gfxalert{display:flex;flex-direction:column;gap:6px;margin-bottom:8px}#gfxalert:empty{display:none}.galert{display:flex;gap:10px;align-items:center;flex-wrap:wrap;border:1px solid #f5b942;background:rgba(245,185,66,.08);border-radius:10px;padding:8px 12px;font-size:14px}.galert.red{border-color:#e24b4a;background:rgba(226,75,74,.12)}.galert span{flex:1;min-width:200px}
#gfxmore{margin-top:12px}.gmorebody{border:1px solid var(--line);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px;max-height:46vh;overflow:auto}
.gmore2{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media (max-width:900px){.gmore2{grid-template-columns:1fr}}
.gmorebody .gf{display:flex;flex-direction:column;gap:3px;font-size:13px}.gmorebody input[type=color]{width:100%;height:36px;padding:2px}
.glist{display:flex;flex-direction:column;gap:4px}.gchip{display:inline-flex;gap:4px}
.grd{border:1px solid var(--line);border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px}.grd.cur{border-color:#1d9e75}.grdpick{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:13px}.grdpick .gchk{font-size:13px}
.gseq{border:1px solid #378add;border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px}
.gwiz{position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:50}.gwbox{background:var(--bg,#12151b);border:1px solid var(--line);border-radius:16px;padding:20px;width:min(720px,94vw);display:flex;flex-direction:column;gap:10px;max-height:92vh;overflow:auto}.gwl{border:1px solid var(--line);border-radius:10px;padding:8px 12px}.gwbox .gf{display:flex;flex-direction:column;gap:3px;font-size:13px}.gwbox input[type=color]{width:100%;height:36px}`;
  document.head.appendChild(st);
})();
