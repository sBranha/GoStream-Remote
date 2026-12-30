'use strict';
const m = document.getElementById('m'), esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let at = 'home', me = {}, A = null, turn = 0, lastH = '';
async function api(b) {
  let r; try { r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Service-Check': '1' }, body: JSON.stringify(b) }); } catch (e) { throw Object.assign(new Error('Service Check was closed. Close this window and open it again.'), { gone: true }); }
  const j = await r.json(); if (j.error) throw new Error(j.error); return j;
}
const put = (n, h) => { at = n; turn++; lastH = h; m.innerHTML = h; scrollTo(0, 0); };
const say = (t) => { const w = document.getElementById('why'); if (w) w.textContent = t; };
const dot = (s) => `<svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true"><circle cx="19" cy="19" r="19" fill="${s === 'good' ? '#1F9A5F' : s === 'bad' ? '#D2343A' : '#4A525E'}"/><path d="${s === 'good' ? 'M11 20l6 6 11-13' : s === 'bad' ? 'M13 13l12 12M25 13L13 25' : 'M12 19h.1M19 19h.1M26 19h.1'}" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const groups = (l, g) => [...new Set(l.map(g))];

// ---- the front screen
function cols(n) { const w = innerWidth; if (w < 620) return 1; if (n === 4 && w < 1300) return 2; return Math.max(1, Math.min(n, w < 800 ? 2 : n > 4 || w > 1300 ? 4 : 3)); }
function draw(v) {
  const g = groups(v.items, (i) => i.group); let fix = '';
  if (!v.busy) {
    if (v.off) fix = '<b>None of the boards are answering</b><p>This computer may not be on the church network. Check its own network cable or Wi-Fi first, then press Check again.</p>';
    else fix = v.items.filter((i) => i.state === 'bad').map((i) => `<b>${esc(i.name)}${i.text === 'Not working' ? ' isn’t working' : i.text === 'Something else answered' ? ': something else answered' : ' isn’t answering'}</b><p>${esc(i.fix)}</p>`).join('');
  }
  return `<div class="top"><div><h1 role="status">${v.busy ? 'Checking…' : esc(v.head)}</h1><p>${v.busy ? 'Give it a few seconds.' : esc(v.sub)}</p></div>${v.items.length ? `<button class="main" data-do="again"${v.busy ? ' disabled' : ''}>${v.busy ? 'Checking…' : 'Check again'}</button>` : '<button class="main" data-do="gear">Set it up</button>'}</div>
  <div class="lists" style="grid-template-columns:repeat(${cols(g.length)},minmax(0,1fr))">${g.map((x) => `<section><h2>${esc(x)}</h2>${v.items.filter((i) => i.group === x).map((i) => `<div class="tile ${i.state}">${dot(i.state)}<div><b>${esc(i.name)}</b><span>${esc(i.text || 'Checking…')}</span></div></div>`).join('')}</section>`).join('')}</div>
  ${fix ? `<div class="fix">${fix}</div>` : ''}<div class="end"><button data-do="gear">Admin</button></div>`;
}
let last = null;
async function home(again) {
  put('home', last ? draw({ ...last, busy: true, items: last.items.map((i) => ({ ...i, state: '', text: '' })) }) : ''); const mine = turn; let n = again ? 1 : 0;
  for (;;) {
    let v; try { v = await api({ op: 'home', n }); } catch (e) { if (at === 'home') m.innerHTML = `<h1 class="s">${esc(e.message)}</h1>`; return; } n = 0; if (mine !== turn) return;
    me = last = v; const h = draw(v); if (h !== lastH) { m.innerHTML = lastH = h; } if (!v.busy) return; await wait(250);
  }
}
addEventListener('resize', () => { if (at === 'home' && last) { m.innerHTML = lastH = draw(last); } });
setInterval(() => { if (at === 'home' && last && !last.busy) api({ op: 'home' }).catch(() => {}); else if (at !== 'home') api({ op: 'home' }).catch(() => {}); }, 20000);   // still open
new EventSource('/open');   // it ends itself when this lets go

// ---- Admin. Nothing about addresses shows until the PIN is right.
const pin = (id, l) => `<label for="${id}">${l}</label><input id="${id}" type="password" inputmode="numeric" maxlength="8" autocomplete="off">`;
function ask() {
  const first = !me.pin; put('pin', `<form data-form="${first ? 'first' : 'login'}"><h1 class="s">${first ? 'Choose an Admin PIN' : 'Admin'}</h1><p>${first ? 'Pick 4 to 8 numbers you’ll remember. Only people with it can add, change or remove things.' : 'Type the Admin PIN. You stay logged in until you press Log out.'}</p>${pin('p1', 'PIN')}${first ? pin('p2', 'Type it again') : ''}<div class="row"><button class="main">${first ? 'Save PIN' : 'Open Admin'}</button><button type="button" data-do="home">Back</button></div><p id="why" class="bad-t" role="alert"></p></form>`); document.getElementById('p1').focus();
}
const port = (i, k) => (k.ID === 'internet' ? k.Label : i.Address === '' ? 'No address yet' : i.Address + (i.Port > 0 && i.Port !== k.Port ? ', port ' + i.Port : ''));
function admin(v, note = '') {
  A = v; const kind = (id) => v.kinds.find((k) => k.ID === id) || v.kinds.find((k) => k.ID === 'ping');
  put('admin', `<div class="a"><h1 class="s">Admin</h1><p>Add, change or remove what gets checked.</p><p id="why" class="bad-t" role="alert"></p><div class="row"><button class="main" data-do="add">Add something</button><button data-do="newpin">Change the PIN</button><button data-do="done">Done</button><button data-do="logout">Log out</button></div>
  ${groups(v.items, (i) => i.Group).map((g) => { const l = v.items.map((i, n) => ({ i, n })).filter((x) => x.i.Group === g); return `<h2>${esc(g)}</h2>` + l.map(({ i, n }, s) => `<div class="tile" data-row="${n}"><i class="grip" draggable="true" title="Drag to move" aria-hidden="true">≡</i><div><b>${esc(i.Name)}</b><span>${esc(port(i, kind(i.Kind)))}</span></div><div class="b"><button data-do="swap" data-n="${n}" data-by="${s ? l[s - 1].n : ''}"${s ? '' : ' disabled'} aria-label="Move ${esc(i.Name)} up">↑</button><button data-do="swap" data-n="${n}" data-by="${s < l.length - 1 ? l[s + 1].n : ''}"${s < l.length - 1 ? '' : ' disabled'} aria-label="Move ${esc(i.Name)} down">↓</button><button data-do="change" data-n="${n}">Change</button><button data-do="remove" data-n="${n}">Remove</button></div></div>`).join(''); }).join('')}
  <h2>Setup file</h2><p${v.said ? ' class="good-t"' : ''}>${esc(v.said || 'Set it up once, then load the same list on another computer. The PIN isn’t in the file.')}</p><div class="row">${v.items.length ? '<button data-do="savefile">Save my setup</button>' : ''}<button data-do="loadfile">Load a setup file</button></div><input type="file" id="setup" hidden aria-label="Setup file">
  <h2>Updates</h2><p id="up">${note || (v.ready ? `Version ${esc(v.ready)} is ready. It goes on when you close this.` : 'It updates itself when you close it.')}</p><button data-do="${v.ready ? 'update' : 'look'}">${v.ready ? 'Put it on now' : 'Check for an update'}</button>
  <p class="by">Service Check ${esc(v.version)}<br>Built by Steven Branham<br><a href="https://techboothapps.com" target="_blank" rel="noopener">techboothapps.com</a></p></div>`);
}
function edit(n) {
  const add = n === null, i = add ? { Name: '', Group: '', Kind: '', Address: '', Port: 0 } : A.items[n];
  put('edit', `<form data-form="save" data-n="${add ? '' : n}"><h1 class="s">${add ? 'Add something' : 'Change ' + esc(i.Name)}</h1><div class="l">What is it?</div><div class="picks">${A.kinds.map((k) => `<label class="pick"><input type="radio" name="kind" value="${k.ID}"${k.ID === i.Kind ? ' checked' : ''}>${esc(k.Label)}</label>`).join('')}</div>
  <label for="name">Name</label><input type="text" id="name" maxlength="40" value="${esc(i.Name)}" autocomplete="off"><label for="group">Which list?</label><input type="text" id="group" maxlength="40" value="${esc(i.Group)}" autocomplete="off"><div class="row" style="margin-top:8px">${(A.items.length ? groups(A.items, (x) => x.Group) : ['Sound', 'Video', 'Lights', 'Computers and internet']).map((g) => `<button type="button" data-do="group" data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div>
  <div class="net" id="net"><div><label for="addr">Its network address</label><input type="text" id="addr" maxlength="100" value="${esc(i.Address)}" autocomplete="off" autocapitalize="off" spellcheck="false"><small>Like 192.168.1.50. It’s in the board’s own network settings.</small></div><div><label for="port">Port</label><input type="text" id="port" maxlength="5" inputmode="numeric" value="${i.Port || ''}" autocomplete="off"><small id="hint"></small></div></div>
  <div class="row" style="margin-top:22px"><button class="main">Save</button><button type="button" data-do="admin">Cancel</button></div><p id="why" class="bad-t" role="alert"></p></form>`); hint();
}
const kindNow = () => { const c = m.querySelector('[name=kind]:checked'); return c && A.kinds.find((k) => k.ID === c.value); };
function hint() { const k = kindNow(); document.getElementById('net').hidden = !k || k.ID === 'internet'; if (k) document.getElementById('hint').textContent = k.Port ? 'Leave this alone unless you changed it on the device.' : 'Leave this empty to just see if it’s on the network.'; }
m.addEventListener('change', (e) => { if (e.target.name !== 'kind') return; const k = kindNow(), n = document.getElementById('name'); document.getElementById('port').value = k.Port || ''; if (k.ID === 'internet' && !n.value.trim()) n.value = 'Internet'; hint(); });
const val = (id) => document.getElementById(id).value;
const does = {
  again: () => home(true), home: () => home(), done: () => home(true),
  gear: async () => { if (me.in) admin(await api({ op: 'admin' })); else ask(); }, admin: async () => admin(await api({ op: 'admin' })),
  add: () => edit(null), change: (d) => edit(+d.n), group: (d) => { document.getElementById('group').value = d.g; },
  swap: async (d) => { const y = scrollY; admin(await api({ op: 'swap', n: +d.n, by: +d.by })); scrollTo(0, y); },
  remove: (d) => put('remove', `<h1 class="s">Remove ${esc(A.items[d.n].Name)}?</h1><p>It won’t be checked anymore. You can add it back later.</p><div class="row"><button data-do="admin">Keep it</button><button class="danger" data-do="gone" data-n="${d.n}">Yes, remove it</button></div>`),
  gone: async (d) => admin(await api({ op: 'remove', n: +d.n })), logout: async () => { await api({ op: 'logout' }); me.in = false; home(); },
  savefile: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'service-check', items: A.items }, null, 1)], { type: 'application/json' })); a.download = 'Service-Check-setup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); const y = scrollY; admin({ ...A, said: 'Saved to your Downloads. Copy that file to the other computer and load it there.' }); scrollTo(0, y); },
  loadfile: () => document.getElementById('setup').click(), take: async () => admin({ ...(await api({ op: 'loadsetup', items: waiting })), said: 'Your setup is loaded.' }),
  newpin: () => { put('newpin', `<form data-form="newpin"><h1 class="s">Change the PIN</h1>${pin('p1', 'New PIN, 4 to 8 numbers')}${pin('p2', 'Type it again')}<div class="row"><button class="main">Save PIN</button><button type="button" data-do="admin">Cancel</button></div><p id="why" class="bad-t" role="alert"></p></form>`); document.getElementById('p1').focus(); },
  look: async (d, b) => { b.disabled = true; b.textContent = 'Checking…'; const mine = turn; try { const r = await api({ op: 'look' }); if (mine === turn) admin({ ...A, ready: r.ready }, r.ready ? '' : 'You have the newest version.'); } catch (e) { if (mine === turn) { b.disabled = false; b.textContent = 'Check for an update'; document.getElementById('up').textContent = e.message; } } },
  update: async (d, b) => { b.disabled = true; const was = A.version; try { await api({ op: 'update' }); } catch (e) { if (!e.gone) { b.disabled = false; document.getElementById('up').textContent = e.message; return; } } put('updating', '<h1 class="s">Updating…</h1><p>Give it a few seconds. This comes back by itself.</p>'); for (let n = 0; n < 60; n++) { await wait(1000); try { if ((await api({ op: 'home' })).version !== was) return location.reload(); } catch (e) {} } put('updating', '<h1 class="s">That didn’t work</h1><p>Close this and open Service Check again.</p>'); },
};
let waiting = null;
m.addEventListener('change', async (e) => {
  if (e.target.id !== 'setup' || !e.target.files[0]) return; const f = e.target.files[0]; let j;
  try { if (f.size > 200000) throw 0; j = JSON.parse((await f.text()).replace(/^\uFEFF/, '')); if (j.app !== 'service-check' || !Array.isArray(j.items) || !j.items.length) throw 0; } catch (x) { say('That isn’t a Service Check setup file.'); scrollTo(0, 0); return; }
  waiting = j.items; if (!A.items.length) { try { await does.take(); } catch (x) { say(x.message); scrollTo(0, 0); } return; }
  put('load', `<h1 class="s">Load this setup?</h1><p>It has ${j.items.length === 1 ? '1 thing' : j.items.length + ' things'} in it, and takes the place of the list you have now.</p><div class="row"><button class="main" data-do="take">Load it</button><button data-do="admin">Keep mine</button></div><p id="why" class="bad-t" role="alert"></p>`);
});
// ---- drag a row by its handle to put it somewhere else, in its own list or another one
let drag = null; const rowAt = (e) => e.target.closest && e.target.closest('[data-row]'), clean = () => m.querySelectorAll('.over,.under,.moving').forEach((x) => x.classList.remove('over', 'under', 'moving')), low = (r, e) => { const b = r.getBoundingClientRect(); return e.clientY > b.top + b.height / 2; };
m.addEventListener('dragstart', (e) => { const r = rowAt(e); if (!r || !e.target.classList || !e.target.classList.contains('grip')) return; drag = +r.dataset.row; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); e.dataTransfer.setDragImage(r, 20, 20); r.classList.add('moving'); });
m.addEventListener('dragover', (e) => { const r = rowAt(e); if (drag === null || !r) return; e.preventDefault(); m.querySelectorAll('.over,.under').forEach((x) => x.classList.remove('over', 'under')); if (+r.dataset.row !== drag) r.classList.add(low(r, e) ? 'under' : 'over'); });
m.addEventListener('drop', async (e) => { const r = rowAt(e), n = drag; drag = null; if (n === null || !r) return; e.preventDefault(); const by = +r.dataset.row, under = low(r, e); clean(); if (by === n) return; const y = scrollY; try { admin(await api({ op: 'move', n, by, under })); scrollTo(0, y); } catch (x) { say(x.message); } });
m.addEventListener('dragend', () => { drag = null; clean(); });
m.addEventListener('click', async (e) => { const b = e.target.closest('[data-do]'); if (!b) return; try { await does[b.dataset.do](b.dataset, b); } catch (x) { say(x.message); } });
m.addEventListener('submit', async (e) => {
  e.preventDefault(); const f = e.target.dataset;
  try {
    if (f.form === 'login') { admin(await api({ op: 'login', pin: val('p1') })); me.in = true; }
    else if (f.form === 'first' || f.form === 'newpin') { if (!/^\d{4,8}$/.test(val('p1'))) return say('Use 4 to 8 numbers.'); if (val('p1') !== val('p2')) return say('Those two don’t match.'); admin(await api({ op: 'setpin', pin: val('p1') })); me.pin = me.in = true; }
    else { const k = kindNow(), p = val('port').trim(); if (!k) return say('Pick what it is first.'); if (k.ID !== 'internet' && p && !/^[1-9]\d{0,4}$/.test(p)) return say('The port should be a number.'); admin(await api({ op: 'save', add: f.n === '', n: +f.n, item: { Name: val('name'), Group: val('group'), Kind: k.ID, Address: val('addr'), Port: k.ID === 'internet' ? 0 : +p } })); }
  } catch (x) { say(x.message); if (f.form === 'login') { const p = document.getElementById('p1'); if (p) { p.value = ''; p.focus(); } } }
});
addEventListener('keydown', (e) => { if (e.key === 'F5' || (e.key === 'r' && e.metaKey)) { e.preventDefault(); if (at === 'home' && last && !last.busy) home(true); } else if (e.key === 'Escape' && at === 'pin') home(); });
home(true);
