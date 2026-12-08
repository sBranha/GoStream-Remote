/* Key settings page shown by the Stream Deck app. The plugin sends the lists (sources, cameras,
   saved pages and layouts) it reads from the GoStream Remote booth computer. */
(function () {
  'use strict';
  let ws = null;
  let uuid = '';
  let action = '';
  let settings = {};
  let globals = {};
  const $ = (id) => document.getElementById(id);
  const short = (a) => String(a || '').replace('com.sbranha.gostreamremote.', '');

  function send(obj) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
  }
  function fill(sel, items, current) {
    const el = $(sel);
    el.innerHTML = '';
    (items || []).forEach((it) => {
      const o = document.createElement('option');
      o.value = String(it.v);
      o.textContent = it.l;
      el.appendChild(o);
    });
    if (current !== undefined && current !== null && [...el.options].some((o) => o.value === String(current))) el.value = String(current);
  }
  function showFor(a) {
    document.querySelectorAll('[data-for]').forEach((el) => (el.hidden = !el.dataset.for.split(' ').includes(a)));
  }
  function applyLists(L) {
    $('status').textContent = L.status;
    $('status').className = 'status' + (/^Connected/.test(L.status) ? ' ok' : '');
    fill('src', L.sources.length ? L.sources : Array.from({ length: 12 }, (_, i) => ({ v: i, l: 'Input ' + (i + 1) })), settings.src ?? 0);
    const kind = settings.kind || 'usk';
    const count = kind === 'dsk' ? L.dskCount : L.keyCount;
    fill('n', Array.from({ length: count }, (_, i) => ({ v: i, l: String(i + 1) })), settings.n ?? 0);
    fill('cam', L.cams.length ? L.cams : [{ v: '', l: 'No cameras yet: add them in GoStream Remote' }], settings.cam);
    fill('preset', Array.from({ length: 16 }, (_, i) => ({ v: i + 1, l: 'Preset ' + (i + 1) })), settings.preset ?? 1);
    fill('page', L.pages.length ? L.pages : [{ v: '', l: 'No pages yet: save them in GoStream Remote' }], settings.page ?? 0);
    fill('layout', L.layouts, settings.layout ?? 'q0');
    fill('scene', L.scenes && L.scenes.length ? L.scenes : [{ v: '', l: 'No scenes yet: make them in GoStream Remote' }], settings.scene ?? 0);
    const none = (l, msg) => (l && l.length ? l : [{ v: '', l: msg }]);
    fill('gfxgroup', none(L.gfxGroups, 'No groups yet: make them in Graphics'), settings.group);
    fill('gfx', none(action === 'gfxcd' ? L.gfxCds : L.gfxLayers, action === 'gfxcd' ? 'No countdowns yet' : 'No graphics yet'), settings.gfx);
    fill('gfxseq', none(L.gfxSeqs, 'No sequences yet: make them in Graphics'), settings.seq);
    fill('gfxtarget', L.gfxLists || [{ v: 'rundown', l: 'The rundown' }], settings.target || 'rundown');
    $('gfxmode').value = settings.mode || 'toggle';
    $('gfxclearmode').value = settings.mode === 'resume' ? 'resume' : 'clear';
    $('gfxdir').value = settings.dir || 'next';
    $('kind').value = kind;
    $('mode').value = settings.mode || 'pgm';
    $('label').value = settings.label || '';
    if (document.activeElement !== $('address')) $('address').value = (L.global && L.global.address) || globals.address || '';
    if (document.activeElement !== $('pin')) $('pin').value = (L.global && L.global.pin) || globals.pin || '';
    lastLists = L;
  }
  let lastLists = null;

  function saveSetting(key, value) {
    if (['src', 'n', 'cam', 'preset', 'page', 'scene'].includes(key) && value !== '') value = Number(value);
    settings[key] = value;
    send({ event: 'setSettings', context: uuid, payload: settings });
    if (key === 'kind' && lastLists) applyLists(lastLists);
  }
  document.querySelectorAll('[data-setting]').forEach((el) => {
    el.addEventListener(el.tagName === 'INPUT' ? 'change' : 'change', () => saveSetting(el.dataset.setting, el.value));
  });
  document.querySelectorAll('[data-global]').forEach((el) => {
    el.addEventListener('change', () => {
      globals[el.dataset.global] = el.value.trim();
      send({ event: 'setGlobalSettings', context: uuid, payload: globals });
    });
  });

  // Called by the Stream Deck app
  window.connectElgatoStreamDeckSocket = function (port, inUUID, registerEvent, info, actionInfo) {
    uuid = inUUID;
    try {
      const a = JSON.parse(actionInfo);
      action = short(a.action);
      settings = (a.payload && a.payload.settings) || {};
    } catch (e) {}
    showFor(action);
    ws = new WebSocket('ws://127.0.0.1:' + port);
    ws.onopen = () => {
      send({ event: registerEvent, uuid });
      send({ event: 'getGlobalSettings', context: uuid });
      send({ event: 'sendToPlugin', action: 'com.sbranha.gostreamremote.' + action, context: uuid, payload: { type: 'hello' } });
    };
    ws.onmessage = (e) => {
      let m;
      try {
        m = JSON.parse(e.data);
      } catch (x) {
        return;
      }
      if (m.event === 'sendToPropertyInspector' && m.payload && m.payload.type === 'lists') applyLists(m.payload.lists);
      if (m.event === 'didReceiveGlobalSettings') {
        globals = (m.payload && m.payload.settings) || {};
        if (document.activeElement !== $('address')) $('address').value = globals.address || '';
        if (document.activeElement !== $('pin')) $('pin').value = globals.pin || '';
      }
      if (m.event === 'didReceiveSettings') settings = (m.payload && m.payload.settings) || settings;
    };
  };
})();
