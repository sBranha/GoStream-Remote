// Point the download buttons at each app's newest release, and highlight the ones for this computer.
(function () {
  // Links on the page are this site's own addresses (/get/...); vercel.json sends each one on to where the file is kept.
  function own(u) {
    return String(u)
      .replace(/^https:\/\/github\.com\/sBranha\/GoStream-Remote\/releases\/download\//i, '/get/gostream/')
      .replace(/^https:\/\/github\.com\/sBranha\/V8HD-Controller\/releases\/download\//i, '/get/v8hd/')
        .replace(/^https:\/\/github\.com\/sBranha\/Software-Updates\/releases\/download\/(?=capturepace-v)/i, '/get/capturepace/')
      .replace(/^https:\/\/raw\.githubusercontent\.com\/sBranha\/Software-Updates\/main\//i, '/get/');
  }
  var ua = navigator.userAgent, pf = navigator.platform || ua;
  var os = /Android/i.test(ua) ? 'apk' : /Mac/i.test(pf) ? 'mac' : /Win/i.test(pf) ? 'win' : '';
  var names = { win: 'Windows', mac: 'Mac', apk: 'Android' };
  var apps = [
    { repo: 'sBranha/GoStream-Remote', pre: 'dl-', ver: ['ver', 'ver-gs'], hero: 'heroDl-gs', news: 'news-gs', name: 'GoStream Remote',
      pick: { win: /Setup-.*\.exe$/, mac: /\.dmg$/, apk: /^GoStream-Remote-Android-.*\.apk$/, sd: /\.streamDeckPlugin$/ } },
    { repo: 'sBranha/GoStream-Remote', pre: 'sw-', ver: ['ver-sw', 'ver-swb'], hero: 'heroDl-sw', name: 'GoStream Switch', stats: false,
      pick: { apk: /^GoStream-Switch-Android-.*\.apk$/ } },
    { repo: 'sBranha/V8HD-Controller', pre: 'v8-', ver: ['ver-v8b', 'ver-v8'], hero: 'heroDl-v8', news: 'news-v8', name: 'V-8HD Controller',
      pick: { win: /Setup-.*\.exe$/, mac: /\.dmg$/, apk: /\.apk$/ } }
  ];
  // Release notes, shown on this page: **bold**, "- " lists and paragraphs
  function md(t) {
    var esc = function (x) { return x.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var out = [], list = false;
    String(t).split(/\r?\n/).forEach(function (line) {
      var l = esc(line.trim()).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
      if (/^[-*] /.test(l)) { if (!list) { out.push('<ul>'); list = true; } out.push('<li>' + l.slice(2) + '</li>'); return; }
      if (list) { out.push('</ul>'); list = false; }
      if (l) out.push('<p>' + l + '</p>');
    });
    if (list) out.push('</ul>');
    return out.join('');
  }

  // Private download counts: open the site with #stats at the end of the address
  function showStats() {
    var box = document.getElementById('stats');
    if (!box) return;
    if (location.hash !== '#stats') { box.classList.remove('show'); return; }
    box.classList.add('show'); box.scrollIntoView();
    var kinds = [['Windows', /\.exe$/], ['Mac', /\.dmg$/], ['Android', /-(Remote|Controller)-Android-.*\.apk$/], ['GoStream Switch (Android)', /^GoStream-Switch-Android-.*\.apk$/], ['Stream Deck', /\.streamDeckPlugin$/]];
    var sapps = apps.filter(function (a) { return a.stats !== false; });
    Promise.all(sapps.map(function (a) {
      return fetch('https://api.github.com/repos/' + a.repo + '/releases?per_page=100').then(function (r) { return r.ok ? r.json() : []; }).then(function (l) { return l.filter(function (x) { return /^v\d/.test(x.tag_name || ''); }); });
    })).then(function (lists) {
      var html = '';
      lists.forEach(function (rels, i) {
        var a = sapps[i], latest = rels[0] || { assets: [] }, rows = '';
        kinds.forEach(function (k) {
          var tot = 0, now = 0, any = false;
          rels.forEach(function (rel, j) { rel.assets.forEach(function (f) { if (k[1].test(f.name)) { any = true; tot += f.download_count; if (j === 0) now += f.download_count; } }); });
          if (any) rows += '<tr><td>' + k[0] + '</td><td class="n">' + now + '</td><td class="n">' + tot + '</td></tr>';
        });
        html += '<h3 style="margin:28px 0 0">' + a.name + ' <span style="color:var(--muted);font-weight:500;font-size:15px">latest ' + String(latest.tag_name || '') + '</span></h3>' +
          '<table><tr><th></th><th style="text-align:right">Latest version</th><th style="text-align:right">All versions</th></tr>' + rows + '</table>';
      });
      document.getElementById('statsbody').innerHTML = html || 'Could not load the numbers right now.';
    }).catch(function () { document.getElementById('statsbody').textContent = 'Could not load the numbers right now.'; });
  }
  window.addEventListener('hashchange', showStats);
  setTimeout(showStats, 50);

  apps.forEach(function (a) {
    if (os && document.getElementById(a.pre + os)) {
      document.getElementById(a.pre + os).classList.add('mine');
      var hb = document.getElementById(a.hero); if (hb) hb.textContent = 'Download for ' + names[os];
    }
    fetch('https://api.github.com/repos/' + a.repo + '/releases/latest', { headers: { Accept: 'application/vnd.github+json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rel) {
        if (!rel || !rel.assets) return;
        Object.keys(a.pick).forEach(function (k) {
          var f = rel.assets.find(function (x) { return a.pick[k].test(x.name); });
          var el = document.getElementById(a.pre + k);
          if (f && el) el.href = own(f.browser_download_url);
        });
        // A version whose installer for one system isn't built yet: give that system the newest one there is
        var miss = Object.keys(a.pick).filter(function (k) { return document.getElementById(a.pre + k) && !rel.assets.some(function (x) { return a.pick[k].test(x.name); }); });
        if (miss.length) fetch('https://api.github.com/repos/' + a.repo + '/releases?per_page=30').then(function (r) { return r.ok ? r.json() : []; }).then(function (l) {
          miss.forEach(function (k) {
            var el = document.getElementById(a.pre + k), f = null, from = l.filter(function (x) { return /^v\d/.test(x.tag_name || '') && !x.draft && !x.prerelease; }).find(function (x) { return (f = x.assets.find(function (y) { return a.pick[k].test(y.name); })); });
            if (!f) return; el.href = own(f.browser_download_url); var em = el.querySelector('em'); if (em) em.textContent = 'Download ' + from.tag_name.replace(/^v/, '');
            var h = document.getElementById(a.hero); if (k === os && h) h.href = el.href;
          });
        }).catch(function () {});
        var v = String(rel.tag_name || '').replace(/^v/, '');
        var d = rel.published_at ? new Date(rel.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '';
        if (v) a.ver.forEach(function (id) { var e = document.getElementById(id); if (e) e.textContent = 'Version ' + v + (d ? ' · released ' + d : ''); });
        var news = document.getElementById(a.news);
        if (news && rel.body) { news.querySelector('div').innerHTML = md(rel.body); news.hidden = false; }
        var mine = os && document.getElementById(a.pre + os);
        var hb2 = document.getElementById(a.hero); if (mine && hb2) hb2.href = mine.href;
      })
      .catch(function () {
        // No answer: fall back to the newest release's page so downloads still work
        Object.keys(a.pick).forEach(function (k) { var el = document.getElementById(a.pre + k); if (el && el.getAttribute('href') === '#') el.href = /V8HD/.test(a.repo) ? '/get/v8hd/latest' : '/get/gostream/latest'; });
      });
  });

  // Stage Designer: its own releases in the GoStream-Remote repo, tagged stage-designer-v<version>
  if (document.getElementById('sdl-win')) fetch('https://api.github.com/repos/sBranha/GoStream-Remote/releases?per_page=100').then(function (r) { return r.ok ? r.json() : []; }).then(function (l) {
    var rel = l.filter(function (x) { return /^stage-designer-v\d/.test(x.tag_name || '') && !x.draft && !x.prerelease; })[0]; if (!rel) return;
    [['sdl-win', /\.exe$/], ['sdl-mac', /\.dmg$/]].forEach(function (q) { var f = rel.assets.find(function (x) { return q[1].test(x.name); }); if (f) document.getElementById(q[0]).href = own(f.browser_download_url); });
    document.getElementById('ver-sdl').textContent = 'Desktop version ' + rel.tag_name.replace('stage-designer-v', '');
  }).catch(function () {});

  // Pickup Caller: its own releases in the GoStream-Remote repo, tagged pickup-caller-v<version>
  if (document.getElementById('ver-pu')) {
    var puMine = os && document.getElementById('pu-' + os); if (puMine) puMine.classList.add('mine');
    fetch('https://api.github.com/repos/sBranha/GoStream-Remote/releases?per_page=100').then(function (r) { return r.ok ? r.json() : []; }).then(function (l) {
      var rel = l.filter(function (x) { return /^pickup-caller-v\d/.test(x.tag_name || '') && !x.draft && !x.prerelease; })[0]; if (!rel) return;
      [['pu-win', /\.exe$/], ['pu-mac', /\.dmg$/]].forEach(function (q) { var f = rel.assets.find(function (x) { return q[1].test(x.name); }), e = document.getElementById(q[0]); if (f) e.href = own(f.browser_download_url); else { e.classList.add('soon'); e.removeAttribute('href'); e.querySelector('em').textContent = 'Coming soon'; } });
      document.getElementById('ver-pu').textContent = 'Version ' + rel.tag_name.replace('pickup-caller-v', '');
      var n = document.getElementById('news-pu'); if (n && rel.body) { n.querySelector('div').innerHTML = md(rel.body); n.hidden = false; }
    }).catch(function () {});
  }

  // Slide Remote and Service Check: their own releases in the GoStream-Remote repo, tagged <app>-v<version>
  [['sr', 'slide-remote'], ['sc', 'service-check']].forEach(function (a) {
    var ver = document.getElementById('ver-' + a[0]); if (!ver) return; var pre = a[1] + '-v', mine = os && document.getElementById(a[0] + '-' + os); if (mine) mine.classList.add('mine');
    fetch('https://api.github.com/repos/sBranha/GoStream-Remote/releases?per_page=100').then(function (r) { return r.ok ? r.json() : []; }).then(function (l) {
      var rel = l.filter(function (x) { return (x.tag_name || '').indexOf(pre) === 0 && !x.draft && !x.prerelease; })[0]; if (!rel) return;
      [['win', /Setup-.*\.exe$/], ['mac', /Mac-Apple-Silicon-.*\.zip$/], ['maci', /Mac-Intel-.*\.zip$/], ['apk', /\.apk$/]].forEach(function (q) { var f = rel.assets.find(function (x) { return q[1].test(x.name); }), e = document.getElementById(a[0] + '-' + q[0]); if (f && e) e.href = own(f.browser_download_url); });
      ver.textContent = 'Version ' + rel.tag_name.slice(pre.length); var n = document.getElementById('news-' + a[0]); if (n && rel.body) { n.querySelector('div').innerHTML = md(rel.body); n.hidden = false; }
    }).catch(function () {});
  });

  // CapturePace: releases in the Software-Updates repo, tagged capturepace-v<version>
  if (document.getElementById('ver-cp') || document.getElementById('ver-cpb')) {
    var cpMine = os && document.getElementById('cp-' + os); if (cpMine) cpMine.classList.add('mine');
    fetch('https://api.github.com/repos/sBranha/Software-Updates/releases?per_page=100').then(function (r) { return r.ok ? r.json() : []; }).then(function (l) {
      var rel = l.filter(function (x) { return /^capturepace-v\d/.test(x.tag_name || '') && !x.draft && !x.prerelease; })[0]; if (!rel) return;
      [['cp-win', /\.exe$/], ['cp-mac', /\.dmg$/]].forEach(function (q) { var f = rel.assets.find(function (x) { return q[1].test(x.name); }), e = document.getElementById(q[0]); if (f && e) e.href = own(f.browser_download_url); });
      ['ver-cp', 'ver-cpb'].forEach(function (id) { var e = document.getElementById(id); if (e) e.textContent = 'Version ' + rel.tag_name.replace('capturepace-v', ''); });
      var n = document.getElementById('news-cp'); if (n && rel.body) { n.querySelector('div').innerHTML = md(rel.body); n.hidden = false; }
    }).catch(function () {});
  }

  // Hog Remote and WING Easy Mode publish their newest version to the Software-Updates feed
  function cmp(x, y) { x = String(x).split('.'); y = y.split('.'); for (var i = 0; i < 3; i++) if (+x[i] !== +y[i]) return x[i] - y[i]; return 0; }
  var FEED = 'https://raw.githubusercontent.com/sBranha/Software-Updates/main/';
  [{ app: 'hog-remote', pre: 'hog-', ver: ['ver-hog', 'ver-hogb'], hero: 'heroDl-hog', name: 'Hog Remote', parts: { win: 'windows', mac: 'macos', maci: 'macos-intel', apk: 'android', sd: 'streamdeck' } },
   { app: 'wing-easy-mode', pre: 'wing-', ver: ['ver-wing', 'ver-wingb'], hero: 'heroDl-wing', name: 'WING Easy Mode', min: { mac: '0.3.3', maci: '0.3.3', apk: '0.3.3' }, parts: { win: 'windows', mac: 'macos', maci: 'macos-intel', apk: 'android', sd: 'streamdeck' } },
   { app: 'mix-tag', pre: 'mix-', ver: ['ver-mix', 'ver-mixb'], hero: 'heroDl-mix', name: 'Mix Tag', parts: { win: 'windows', mac: 'macos', maci: 'macos-intel' } }
  ].forEach(function (a) {
    var any = false;
    Promise.all(Object.keys(a.parts).map(function (k) {
      return fetch(FEED + a.app + '/' + a.parts[k] + '/latest.json?t=' + Date.now(), { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
        .then(function (m) { return [k, m]; });
    })).then(function (list) {
      var v = '';
      list.forEach(function (x) {
        var k = x[0], m = x[1], el = document.getElementById(a.pre + k);
        if (!el) return;
        if (m && a.min && a.min[k] && cmp(m.version, a.min[k]) < 0) m = null;   // too old to hand out
        if (m && m.installerUrl) { el.href = own(m.installerUrl); v = v || m.version || ''; any = true; }
        else { el.classList.add('soon'); el.removeAttribute('href'); var em = el.querySelector('em'); if (em) em.textContent = 'Coming soon'; }
      });
      if (v) a.ver.forEach(function (id) { var e = document.getElementById(id); if (e) e.textContent = 'Version ' + v; });
      var maci = os === 'mac' && document.getElementById(a.pre + 'maci'); if (maci && !maci.classList.contains('soon')) maci.classList.add('mine');
      var mine = os && document.getElementById(a.pre + os), hb = document.getElementById(a.hero);
      if (mine && !mine.classList.contains('soon')) { mine.classList.add('mine'); if (hb) { hb.href = document.getElementById(a.pre + 'maci') && os === 'mac' ? '#download' : mine.href; hb.textContent = 'Download for ' + names[os]; } }
    });
  });
})();
