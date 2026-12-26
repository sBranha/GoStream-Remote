(() => {
'use strict';
const $ = (id) => document.getElementById(id); let key = '', on = false, es = null, seen = new Map(), first = true, audio = null, lastTest = 0; try { key = localStorage.getItem('pickupDisplay') || ''; } catch (e) {}
const page = (p) => { for (const x of ['pair', 'tap', 'wall']) $(x).hidden = x !== p; };
const keep = (v) => { key = v; try { v ? localStorage.setItem('pickupDisplay', v) : localStorage.removeItem('pickupDisplay'); } catch (e) {} };
$('pf').onsubmit = async (e) => { e.preventDefault(); $('pe').textContent = ''; try { const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Pickup': '1' }, body: JSON.stringify({ op: 'pair', code: $('pc').value, name: $('nm').value || 'iPad' }) }), j = await r.json(); if (!j.ok) throw new Error(j.error); keep(j.key); page('tap'); } catch (x) { $('pe').textContent = x.message; } };
$('go').onclick = async () => { try { audio = new (window.AudioContext || window.webkitAudioContext)(); await audio.resume(); } catch (e) {} try { if ('speechSynthesis' in window) speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); } catch (e) {} try { if (navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch (e) {} try { if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen(); } catch (e) {} on = true; page('wall'); feed(); };
function tone(f, at, len, v) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + len + .05); }
const CH = { bright: [[1040, 0, .24], [1320, .18, .32]], double: [[820, 0, .25], [980, .28, .32]], bell: [[660, 0, .6], [990, .08, .6]], soft: [[520, 0, .45]] };
async function alarm(codes, l) {
  if (l.flash) { document.body.classList.remove('pulse'); void document.body.offsetWidth; document.body.classList.add('pulse'); setTimeout(() => document.body.classList.remove('pulse'), 1700); }
  if (audio && CH[l.chime]) { try { if (audio.state !== 'running') await audio.resume(); CH[l.chime].forEach(([f, a, d]) => tone(f, a, d, Math.max(.02, l.volume / 100 * .5))); } catch (e) {} }
  if (l.speak && 'speechSynthesis' in window) setTimeout(() => codes.forEach((c) => speechSynthesis.speak(new SpeechSynthesisUtterance(l.phrase.split('{number}').join(c.split('').join(' '))))), 700);
}
function draw(d) {
  const codes = d.test ? [{ id: 't' + d.test, code: '1234', seq: 1 }] : d.calls, n = $('nums'); n.textContent = '';
  const long = Math.max(3, ...codes.map((c) => c.code.length)), size = `min(${Math.floor(120 / long)}vw, ${Math.floor(76 / Math.max(1, codes.length))}vh)`;
  for (const c of codes) { const e = document.createElement('div'); e.textContent = c.code; e.style.fontSize = size; n.appendChild(e); }
  $('corner').hidden = codes.length > 0;
  const fresh = codes.filter((c) => seen.get(c.id) !== c.seq); seen = new Map(codes.map((c) => [c.id, c.seq])); if (fresh.length) alarm(fresh.map((c) => c.code), d.look);
}
function feed() { if (es) es.close(); es = new EventSource('/events?as=display&key=' + encodeURIComponent(key)); es.onmessage = (e) => { $('lost').hidden = true; draw(JSON.parse(e.data)); }; es.onerror = () => { $('lost').hidden = false; $('corner').hidden = true; if (es.readyState !== 2) return; es.close(); setTimeout(async () => { try { const r = await fetch('/events?as=display&key=' + encodeURIComponent(key), { headers: { Accept: 'text/event-stream' } }); const s = r.status; try { r.body.cancel(); } catch (x) {} if (s === 401) { keep(''); $('lost').hidden = true; return page('pair'); } } catch (x) {} feed(); }, 1500); }; }
document.addEventListener('visibilitychange', () => { if (!document.hidden && on) { feed(); try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); } catch (e) {} } });
page(key ? 'tap' : 'pair');
})();
