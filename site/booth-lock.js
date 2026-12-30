// The private pages lock when you leave them. This tab remembers that you typed the password, and forgets when it's closed.
(function () {
  var mine = false, away = 0, AWAY = 10 * 6e4; try { mine = sessionStorage.getItem('booth') === '1'; } catch (e) {}
  var post = function (op) { return fetch('/api/booth', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: op }) }); };
  var lock = function () { try { sessionStorage.removeItem('booth'); } catch (e) {} var go = function () { location.replace('/booth'); }; return post('logout').then(go, go); };
  if (location.pathname.indexOf('/api/booth/') === 0 && !mine) { document.documentElement.style.display = 'none'; lock(); return; }
  window.boothLock = { mine: mine, on: function () { try { sessionStorage.setItem('booth', '1'); } catch (e) {} mine = true; }, off: function () { try { sessionStorage.removeItem('booth'); } catch (e) {} mine = false; } };
  document.addEventListener('visibilitychange', function () { if (!mine) return; if (document.hidden) away = Date.now(); else if (away && Date.now() - away > AWAY) lock(); });
  setInterval(function () { if (mine && !document.hidden) post('stay').then(function (r) { if (r.status === 401) lock(); }, function () {}); }, 4 * 6e4);   // still looking at it
  setInterval(function () { if (mine && document.hidden && away && Date.now() - away > AWAY) lock(); }, 3e4);
})();
