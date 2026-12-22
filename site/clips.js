/* clips: play only while on screen, and never by themselves for people who ask for less motion */
(function () {
  var v = [].slice.call(document.querySelectorAll('video.clip')); if (!v.length) return;
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  v.forEach(function (x) { x.removeAttribute('autoplay'); if (calm) x.pause(); });
  if (calm || !('IntersectionObserver' in window)) return;
  var io = new IntersectionObserver(function (l) { l.forEach(function (e) { var x = e.target; if (e.isIntersecting) { if (!x.dataset.held) { var p = x.play(); if (p) p.catch(function () {}); } } else if (!x.paused) { x.dataset.auto = '1'; x.pause(); } }); }, { threshold: 0.35 });
  v.forEach(function (x) { x.addEventListener('pause', function () { if (x.dataset.auto) delete x.dataset.auto; else x.dataset.held = '1'; }); x.addEventListener('play', function () { delete x.dataset.held; }); io.observe(x); });
})();
