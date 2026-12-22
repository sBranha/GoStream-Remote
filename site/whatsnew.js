// "What's new" drop-down under the Hog Remote and WING Easy Mode downloads (GoStream and V-8HD get theirs from dl.js)
(function () {
  var FEED = 'https://raw.githubusercontent.com/sBranha/Software-Updates/main/';
  function esc(x) { return String(x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  document.querySelectorAll('details.news[data-news]').forEach(function (box) {
    fetch(FEED + box.getAttribute('data-news') + '/windows/latest.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (m) {
        if (!m || !m.notes) return;
        box.querySelector('div').innerHTML = '<p><b>Version ' + esc(m.version) + '</b></p><p>' + esc(m.notes) + '</p>';
        box.hidden = false;
      }).catch(function () {});
  });
})();
