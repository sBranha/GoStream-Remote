(() => {
'use strict';
const $ = (id) => document.getElementById(id), esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const mem = { get: (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} } };
const own = /^#local=([0-9a-f]{64})$/.exec(location.hash); if (own) { history.replaceState(null, '', '/'); try { sessionStorage.setItem('local', own[1]); } catch (e) {} }
let key = own ? own[1] : (() => { try { return sessionStorage.getItem('local') || ''; } catch (e) { return ''; } })() || mem.get('pickupKey'), admin = '', st = null, es = null, view = null, found = null, dirty = false;
async function api(op, more = {}) {
  let r; try { r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Pickup': '1' }, body: JSON.stringify({ op, key, admin, ...more }) }); } catch (e) { throw new Error('Can’t reach Pickup Caller. Check that it’s running and you’re on the church Wi-Fi.'); }
  const j = await r.json().catch(() => ({ ok: false, error: 'Try again.' })); if (!j.ok) { const e = new Error(j.error); e.code = r.status; throw e; } return j;
}
function page(p) { for (const x of ['gate', 'call', 'set']) $(x).hidden = x !== p; $('toset').hidden = p !== 'call'; $('tocall').hidden = p !== 'set'; if (p === 'call') { $('code').focus(); if (key) api('relock').catch(() => {}); } }
function ask(h, p, yes) { return new Promise((ok) => { $('askh').textContent = h; $('askp').textContent = p; $('askyes').textContent = yes; const d = $('ask'); let a = false; $('askyes').onclick = () => { a = true; d.close(); }; $('askno').onclick = () => d.close(); d.onclose = () => ok(a); d.showModal(); $('askno').focus(); }); }
const pin = (id, l, extra = '') => `<label class="f">${l}<input id="${id}" type="password" inputmode="numeric" maxlength="8" autocomplete="off" ${extra}></label>`;
function gate(html, go) { $('gate').innerHTML = `<form class="card gate">${html}<p class="err" role="alert"></p></form>`; page('gate'); const f = $('gate').firstChild, i = f.querySelector('input'); if (i) i.focus(); f.onsubmit = async (e) => { e.preventDefault(); const er = f.querySelector('.err'), b = f.querySelector('.go'); er.textContent = ''; b.disabled = true; try { await go(); } catch (x) { er.textContent = x.message; } b.disabled = false; }; }

async function start() {
  let h; try { h = await api('hello'); } catch (e) { $('lost').hidden = false; return setTimeout(start, 2000); }
  $('lost').hidden = true; $('ver').textContent = h.version ? 'v' + h.version : '';
  if (!h.ready && h.local) return gate(`<h1>Set up Pickup Caller</h1><p class="muted">Make two PINs. The staff PIN lets another computer call numbers. The Admin PIN opens Settings.</p>${pin('p1', 'Staff PIN (4 to 8 numbers)')}${pin('p2', 'Admin PIN (a different one)')}<button class="go">Save PINs</button><p class="small muted">Write them down somewhere safe.</p>`, async () => { await api('setup', { staffPin: $('p1').value, adminPin: $('p2').value }); const p = $('p2').value; admin = (await api('unlock', { pin: p })).admin; feed(); await openSet(); });
  if (!h.ready) return gate('<h1>Not set up yet</h1><p class="muted">Finish setting up Pickup Caller on the computer it’s installed on. Then press Try again.</p><button class="go">Try again</button>', start);
  if (!h.staff) { mem.set('pickupKey', ''); return gate(`<h1>Sign in to call numbers</h1>${pin('p1', 'Staff PIN')}<label class="f">Name for this computer<input id="nm" type="text" maxlength="40" placeholder="Kids check-in"></label><button class="go">Sign in</button>`, async () => { key = (await api('signin', { pin: $('p1').value, name: $('nm').value })).key; mem.set('pickupKey', key); feed(); page('call'); }); }
  feed(); page('call');
}
function feed() { if (es) es.close(); es = new EventSource('/events?as=caller&key=' + encodeURIComponent(key)); es.onmessage = (e) => { $('lost').hidden = true; st = JSON.parse(e.data); draw(); }; es.onerror = () => { $('lost').hidden = false; if (es.readyState === 2) { es.close(); setTimeout(start, 1500); } }; }
function draw() {
  $('toset').textContent = st.locked ? 'Unlock' : st.update ? 'Settings (update ready)' : 'Settings';
  const p = st.pp, lt = (c, t) => `<span class="lt"><i class="dot ${c}"></i>${esc(t)}</span>`;
  $('lights').innerHTML = (p.on ? lt(p.state === 'ok' ? 'ok' : p.state === 'error' ? 'bad' : '', p.state === 'ok' ? 'ProPresenter connected' : p.state === 'error' ? 'ProPresenter: ' + p.error : 'ProPresenter: connecting') : lt('', 'ProPresenter not set up')) + (st.displays ? lt('ok', st.displays === 1 ? 'iPad connected' : st.displays + ' displays connected') : lt(st.paired ? 'bad' : '', st.paired ? 'iPad not connected' : 'No iPad paired'));
  $('code').maxLength = st.maxLen; $('clearall').hidden = st.calls.length < 2;
  $('list').innerHTML = st.calls.length ? st.calls.map((c) => `<div class="row"><span class="code">${esc(c.code)}</span><button data-r="${c.id}">Repeat</button><button data-c="${c.id}" class="stop">Clear</button></div>`).join('') : '<p class="muted">Nobody right now.</p>';
}
$('cf').onsubmit = async (e) => { e.preventDefault(); const i = $('code'), v = i.value.trim(); $('cerr').textContent = ''; if (!v) { i.focus(); return; } try { await api('call', { code: v }); i.value = ''; } catch (x) { $('cerr').textContent = x.message; if (x.code === 401) start(); } i.focus(); };
$('list').onclick = async (e) => { const b = e.target.closest('button'); if (!b) return; $('cerr').textContent = ''; try { await api(b.dataset.r ? 'repeat' : 'clear', { id: b.dataset.r || b.dataset.c }); } catch (x) { $('cerr').textContent = x.message; } $('code').focus(); };
$('clearall').onclick = async () => { try { await api('clear', { id: 'all' }); } catch (x) { $('cerr').textContent = x.message; } $('code').focus(); };

// ---------- Settings ----------
$('toset').onclick = () => admin ? openSet().catch(unlock) : unlock();
$('tocall').onclick = async () => { if (dirty && !(await ask('Leave without saving?', 'The changes you made in Settings will be lost.', 'Leave'))) return; dirty = false; api('lock').catch(() => {}); admin = ''; view = null; $('set').innerHTML = ''; page('call'); };
function unlock() { admin = ''; gate(`<h1>${st && st.locked ? 'Unlock' : 'Settings'}</h1>${pin('p1', 'Admin PIN')}<div class="btns"><button class="go">Open Settings</button><button type="button" id="nope">Cancel</button></div>`, async () => { admin = (await api('unlock', { pin: $('p1').value })).admin; await openSet(); }); $('nope').onclick = () => page('call'); }
async function openSet() { view = await api('view'); found = null; dirty = false; drawSet(); page('set'); }
const opt = (l, v) => l.map(([a, b]) => `<option value="${esc(a)}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join(''), chk = (id, on, t) => `<label class="c"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}>${t}</label>`;
function drawSet() {
  const s = view.settings, p = s.pp;
  $('set').innerHTML = `<h1>Settings</h1>
${view.update && st && 'locked' in st ? `<section class="card"><h2>Version ${esc(view.update)} is ready</h2><p class="muted">It closes for a minute, puts the new one in and opens again. Your settings stay.</p><div class="btns"><button class="go" id="upd">Restart and update</button></div><p class="small" id="umsg" role="status"></p></section>` : ''}
<section class="card"><h2>ProPresenter</h2>${chk('ppon', p.on, 'Show codes on the ProPresenter screens')}
<div class="two"><label class="f">ProPresenter computer’s address<input id="host" type="text" value="${esc(p.host)}" placeholder="192.168.1.50" autocomplete="off" spellcheck="false"></label><label class="f">Port<input id="port" type="number" value="${p.port || ''}" placeholder="From ProPresenter, Settings, Network"></label></div>
<div class="btns"><button id="find">Find messages</button></div><p class="small" id="fmsg" role="status"></p>
<div class="two"><label class="f">Message<select id="msg"></select></label><label class="f">Where the code goes<select id="tok"></select></label></div>
<label class="f">When more than one is being called<select id="tog">${opt([['1', 'Show them together'], ['0', 'Show only the newest']], p.together ? '1' : '0')}</select></label>
<label class="f">Take it off the ProPresenter screens after<select id="pa">${opt([[5, '5 seconds'], [10, '10 seconds'], [15, '15 seconds'], [20, '20 seconds'], [30, '30 seconds'], [45, '45 seconds'], [60, '1 minute'], [0, 'The same time as the iPad']], p.after)}</select></label></section>
<section class="card"><h2>iPad or other display</h2><p class="muted">On the iPad, go to this address in Safari. Tap Share, then Add to Home Screen. Open it from the new Pickup icon, then type the pairing code there.</p><div id="addr"></div><div class="btns"><button id="np">Get a pairing code</button></div><div id="pc"></div></section>
<section class="card"><h2>Phones and other computers</h2><p class="muted">Anyone with the staff PIN can call from a phone or another computer on this network. Go to this address, or point the phone’s camera at the square.</p><div id="addr2"></div><p class="muted">To keep it on a phone like an app, add that page to the Home Screen. Then open it from the new icon and type the staff PIN there.</p><div id="dev"></div></section>
<section class="card"><h2>Calling</h2><div class="two"><label class="f">Take it off the iPad and the list after<select id="ca">${opt([[10, '10 seconds'], [15, '15 seconds'], [20, '20 seconds'], [30, '30 seconds'], [45, '45 seconds'], [60, '1 minute'], [90, '1 and a half minutes'], [120, '2 minutes'], [0, 'Only when somebody clears it']], s.clearAfter)}</select></label><label class="f">Longest code allowed<select id="ml">${opt([...Array(12)].map((_, i) => [i + 1, i + 1]), s.maxLen)}</select></label>
<label class="f">Chime on the iPad<select id="ch">${opt([['bright', 'Bright'], ['double', 'Double ding'], ['bell', 'Bell'], ['soft', 'Soft'], ['none', 'No chime']], s.chime)}</select></label><label class="f">Chime loudness<select id="vol">${opt([[25, '25%'], [50, '50%'], [80, '80%'], [100, '100%']], s.volume)}</select></label></div>
${chk('fl', s.flash, 'Flash the iPad on a new call')}${chk('sp', s.speak, 'Say the code out loud on the iPad')}<label class="f">What it says, if that’s on<input id="ph" type="text" maxlength="120" value="${esc(s.phrase)}"></label>${chk('su', s.startup, 'Open by itself when this computer starts')}</section>
<section class="card"><h2>Lock the screen</h2>${chk('lk', s.lock, 'Keep this computer on Pickup Caller')}<p class="muted">It fills the screen, and it takes the Admin PIN to get out. Other computers aren’t locked.</p>${st && 'locked' in st ? '<div class="btns" id="lkb"><button id="free">Use this computer for something else</button><button id="shut" class="stop">Close Pickup Caller</button></div><p class="small muted">When you’re done, press Back to calling and it locks again.</p>' : ''}</section>
<section class="card"><h2>Change the PINs</h2><p class="muted">Leave one blank to keep it. A new staff PIN signs out the other computers.</p><div class="two">${pin('np1', 'New staff PIN')}${pin('np2', 'New Admin PIN')}</div><div class="btns"><button id="pins">Change PINs</button></div><p class="small" id="pmsg" role="status"></p></section>
<div class="savebar"><p id="smsg" role="status" class="small"></p><button id="test">Show 1234 as a test</button><button class="go" id="save">Save</button></div>`;
  const net = (end) => view.addresses.map((a) => `<div class="net"><span class="qr" aria-hidden="true">${QR.svg('http://' + a + end, '#000', '#fff')}</span><p class="addr">http://${esc(a + end)}</p></div>`).join('') || '<p class="err">This computer isn’t on a network.</p>';
  $('addr').innerHTML = net('/display'); $('addr2').innerHTML = net('');
  picks(); drawPair(); drawDev();
  $('set').querySelectorAll('input:not([type=password]),select').forEach((x) => x.addEventListener('change', () => { dirty = true; $('smsg').textContent = 'Not saved yet.'; }));
  $('msg').addEventListener('change', () => picks(true));
  $('find').onclick = async (e) => { const b = e.target; b.disabled = true; $('fmsg').textContent = 'Looking…'; try { found = (await api('messages', { host: $('host').value, port: $('port').value })).messages; const n = found.filter((m) => m.tokens.length).length; $('fmsg').textContent = !found.length ? 'Connected, but there are no messages in ProPresenter yet. Make one with a text token in it, then press Find messages again.' : !n ? 'Connected, but none of the messages has a text token. Add one in ProPresenter for the code to go in.' : 'Connected. Now pick the message.'; picks(); } catch (x) { fail(x, 'fmsg'); } b.disabled = false; };
  $('np').onclick = async () => { try { view = await api('newpair'); drawPair(); } catch (x) { fail(x, 'smsg'); } };
  $('pins').onclick = async () => { try { if (!$('np1').value && !$('np2').value) { $('pmsg').textContent = 'Type a new PIN first.'; return; } await api('pins', { staffPin: $('np1').value, adminPin: $('np2').value }); $('np1').value = $('np2').value = ''; $('pmsg').textContent = 'Changed.'; } catch (x) { fail(x, 'pmsg'); } };
  if ($('lkb')) { $('free').onclick = async () => { try { await api('free'); } catch (x) { fail(x, 'smsg'); } }; $('shut').onclick = async () => { if (!(await ask('Close Pickup Caller?', 'The iPad and the other computers stop working until it’s open again.', 'Close it'))) return; try { await api('shut'); } catch (x) { fail(x, 'smsg'); } }; }
  if ($('upd')) $('upd').onclick = async () => { try { await api('update'); $('umsg').textContent = 'Starting the update…'; } catch (x) { fail(x, 'umsg'); } };
  $('save').onclick = save; $('test').onclick = async () => { try { if (dirty && !(await save())) return; await api('test'); $('smsg').textContent = '1234 is up for about 6 seconds. Look at the screens and the iPad.'; } catch (x) { fail(x, 'smsg'); } };
}
function fail(x, id) { if (x.code === 403) return unlock(); $(id).textContent = x.message; }
function picks(fromUser) {
  const p = view.settings.pp, cur = fromUser ? $('msg').value : $('msg').value || p.messageId, l = found || (p.messageId ? [{ id: p.messageId, name: p.messageName, tokens: [p.token] }] : []);
  $('msg').innerHTML = l.length ? (l.some((m) => m.id === cur) ? '' : '<option value="">Pick one</option>') + opt(l.map((m) => [m.id, m.name + (m.tokens.length ? '' : ' (no text token)')]), cur) : '<option value="">Press Find messages first</option>';
  const m = l.find((x) => x.id === $('msg').value), t = m ? m.tokens : [], was = $('tok').value || p.token; $('tok').innerHTML = t.length ? opt(t.map((x) => [x, x]), t.includes(was) ? was : t[0]) : '<option value="">—</option>';
}
function drawPair() { $('pc').innerHTML = view.pair ? `<p class="muted">Type this on the iPad in the next 10 minutes. It works once.</p><p class="big">${esc(view.pair.code)}</p>` : ''; }
function drawDev() { $('dev').innerHTML = view.devices.map((d) => `<div class="row"><i class="dot ${d.online ? 'ok' : ''}"></i><span style="flex:1 1 160px"><b>${esc(d.name)}</b><br><span class="small muted">${d.kind === 'display' ? 'Display' : 'Can call numbers'}, ${d.online ? 'connected' : 'not connected'}</span></span><button class="stop" data-x="${esc(d.id)}">Remove</button></div>`).join('') || '<p class="muted">Nothing else is connected yet.</p>'; $('dev').onclick = async (e) => { const b = e.target.closest('[data-x]'); if (!b) return; const d = view.devices.find((x) => x.id === b.dataset.x); if (!(await ask('Remove ' + d.name + '?', d.kind === 'display' ? 'It stops showing codes until you pair it again.' : 'It needs the staff PIN to call numbers again.', 'Remove it'))) return; try { view = { ...view, devices: (await api('remove', { id: d.id })).devices }; drawDev(); } catch (x) { fail(x, 'smsg'); } }; }
async function save() {
  const m = $('msg'), v = (i) => $(i).value, c = (i) => $(i).checked;
  try { const r = await api('save', { settings: { pp: { on: c('ppon'), host: v('host'), port: v('port'), messageId: m.value, messageName: m.value ? m.selectedOptions[0].textContent : '', token: v('tok'), together: v('tog') === '1', after: v('pa') }, clearAfter: v('ca'), maxLen: v('ml'), chime: v('ch'), volume: v('vol'), flash: c('fl'), speak: c('sp'), phrase: v('ph'), startup: c('su'), lock: c('lk') } }); view.settings = r.settings; $('host').value = r.settings.pp.host; dirty = false; $('smsg').textContent = 'Saved.'; return true; } catch (x) { fail(x, 'smsg'); return false; }
}
setInterval(async () => { if (!view || $('set').hidden || $('ask').open) return; try { const n = await api('view', { quiet: true }); const was = view.pair; view = { ...view, devices: n.devices, pair: n.pair }; drawDev(); if (!!was !== !!n.pair) drawPair(); } catch (e) { if (e.code === 403) unlock(); } }, 4000);
start();
})();
