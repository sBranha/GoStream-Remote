
(function () {
  var CDN = 'https://cdn.jsdelivr.net/gh/sBranha/GoStream-Remote@5ed956d72481613d977063ad45fef7ace935f820/website/img/', FEED = 'https://raw.githubusercontent.com/sBranha/Software-Updates/main/';
  var APPS = [
    { name: 'GoStream Remote', ico: CDN + 'icon-gostream.png', page: '/gostream-remote', gh: 'sBranha/GoStream-Remote', only: /^v?\d/ },
    { name: 'V-8HD Controller', ico: CDN + 'icon-v8hd.png', page: '/v8hd-controller', gh: 'sBranha/V8HD-Controller' },
    { name: 'Hog Remote', ico: '/img/hog.svg', page: '/hog-remote', feed: 'hog-remote' },
    { name: 'WING Easy Mode', ico: '/img/wing.svg', page: '/wing-easy-mode', feed: 'wing-easy-mode' }
  ];
  function esc(x) { return String(x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function md(t) {
    var out = [], list = false;
    String(t || '').split(/\r?\n/).forEach(function (line) {
      var l = esc(line.trim()).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^#+\s*/, '');
      if (/^[-*] /.test(l)) { if (!list) { out.push('<ul>'); list = true; } out.push('<li>' + l.slice(2) + '</li>'); return; }
      if (list) { out.push('</ul>'); list = false; }
      if (l) out.push('<p>' + l + '</p>');
    });
    if (list) out.push('</ul>');
    return out.join('');
  }
  function day(d) { return d ? new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : ''; }
  function load(a) {
    if (a.gh) return fetch('https://api.github.com/repos/' + a.gh + '/releases?per_page=50').then(function (r) { return r.ok ? r.json() : []; }).then(function (rels) {
      return rels.filter(function (r) { return !r.draft && !r.prerelease; }).slice(0, 4).map(function (r) { return { v: String(r.tag_name).replace(/^v/, ''), d: r.published_at, body: md(r.body) }; });
    }).catch(function () { return []; });
    return fetch(FEED + a.feed + '/windows/latest.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (m) {
      return m ? [{ v: m.version, d: m.publishedAt, body: '<p>' + esc(m.notes || '') + '</p>', test: m.test }] : [];
    }).catch(function () { return []; });
  }
  var KEYS = { 'gostream-remote': 0, 'v8hd-controller': 1, 'hog-remote': 2, 'wing-easy-mode': 3 };
  document.querySelectorAll('[data-news]').forEach(function (box) {
    var a = APPS[KEYS[box.getAttribute('data-news')]];
    if (!a) return;
    load(a).then(function (rels) {
      if (!rels.length) { box.closest('section').remove(); return; }
      box.innerHTML = (function () {
      return '<article class="newsapp"><div class="newshead"><div><h2>Version ' + esc(rels[0].v) + '</h2><span>' + (rels[0].test ? 'Test build · ' : '') + day(rels[0].d) + '</span></div></div>' +
        '<div class="newsbody">' + rels[0].body + '</div>' +
        rels.slice(1).map(function (r) { return '<details><summary>Version ' + esc(r.v) + ' · ' + day(r.d) + '</summary><div class="newsbody">' + r.body + '</div></details>'; }).join('') + '</article>';
      })();
    });
  });
})();
