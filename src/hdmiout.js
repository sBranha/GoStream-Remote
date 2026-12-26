'use strict';
/**
 * HDMI output: shows the graphics page (or any web page, like overlays.uno) full screen on a second screen of this
 * computer, over black or green, so its HDMI can go into a switcher input and be keyed there. Made for the switchers
 * with no web browser built in (Deck, Duet, Omni 12 ISO); it works on any of them, the Duet 8 ISO too.
 */
const COLORS = { black: '#000000', green: '#00b140' };

/** What was saved or asked for, checked. */
function cleanOut(o) {
  o = o && typeof o === 'object' ? o : {};
  const d = o.display && typeof o.display === 'object' ? o.display : null;
  return {
    on: o.on === true,
    src: o.src === 'web' ? 'web' : 'gfx',
    url: validUrl(o.url) ? String(o.url).trim() : '',
    bg: o.bg === 'green' ? 'green' : 'black',
    display: d ? { id: Number(d.id) || 0, label: String(d.label || '').slice(0, 80), width: Number(d.width) || 0, height: Number(d.height) || 0 } : null,
  };
}
function validUrl(u) {
  try {
    const x = new URL(String(u || '').trim());
    return (x.protocol === 'http:' || x.protocol === 'https:') && String(u).length <= 1000;
  } catch (e) {
    return false;
  }
}
/** The screen that was picked. Windows can give a screen a new number after it's unplugged, so its name and size count too. */
function findDisplay(list, want) {
  if (!want) return null;
  const same = (d) => d.size.width === want.width && d.size.height === want.height;
  return list.find((d) => d.id === want.id) || (want.label && list.find((d) => d.label === want.label && same(d))) || null;
}
/** Where the window goes: our own graphics page, or the web page that was typed. */
function pageUrl(cfg, origin) {
  if (cfg.src === 'web') return cfg.url;
  return origin ? origin + '/graphics?bg=' + cfg.bg : '';
}

function createHdmiOut({ BrowserWindow, screen, session, getOrigin, getMain, load, save, onState }) {
  let cfg = cleanOut(load());
  let w = null; // the full-screen window
  let pv = null; // the "look at it in a window" one
  let shownOn = 0;
  let problem = '';
  let timer = null;

  function screens() {
    const list = screen.getAllDisplays();
    const main = getMain();
    const here = main && !main.isDestroyed() ? screen.getDisplayMatching(main.getBounds()).id : screen.getPrimaryDisplay().id;
    return list.map((d, i) => ({ id: d.id, label: d.label || 'Screen ' + (i + 1), width: d.size.width, height: d.size.height, scale: d.scaleFactor || 1, here: d.id === here }));
  }
  const state = () => ({ on: cfg.on, showing: !!w, waiting: cfg.on && !w, preview: !!pv, src: cfg.src, url: cfg.url, bg: cfg.bg, display: cfg.display, screens: screens(), problem });
  const tell = () => onState(state());

  function make(opts) {
    const ses = session.fromPartition('persist:hdmiout'); // kept apart from the app: a web page here can't reach anything
    ses.setPermissionRequestHandler((wc, p, cb) => cb(false));
    const x = new BrowserWindow(
      Object.assign({ backgroundColor: COLORS[cfg.bg], show: false, autoHideMenuBar: true, title: 'Graphics output · GoStream Remote' }, opts, {
        webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
      })
    );
    const wc = x.webContents;
    wc.setAudioMuted(true);
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    x.on('page-title-updated', (e) => e.preventDefault());
    wc.on('did-finish-load', () => {
      problem = '';
      wc.insertCSS('*{cursor:none!important}::-webkit-scrollbar{display:none}').catch(() => {});
      tell();
    });
    let again = null;
    const retry = () => {
      clearTimeout(again);
      again = setTimeout(() => !x.isDestroyed() && x.loadURL(pageUrl(cfg, getOrigin())).catch(() => {}), 3000);
    };
    wc.on('did-fail-load', (e, code, desc, url, isMain) => {
      if (!isMain || code === -3) return;
      problem = 'The page didn’t load (' + (desc || code) + '). Trying again.';
      tell();
      retry();
    });
    wc.on('render-process-gone', retry);
    x.on('closed', () => clearTimeout(again));
    x.loadURL(pageUrl(cfg, getOrigin())).catch(() => {});
    return x;
  }

  function closeOut() {
    const x = w;
    w = null;
    shownOn = 0;
    if (x && !x.isDestroyed()) x.destroy();
  }
  /** Put the window where it should be (or take it away) for what's set and what's plugged in. */
  function sync() {
    const all = screen.getAllDisplays();
    const d = cfg.on && all.length > 1 ? findDisplay(all, cfg.display) : null;
    if (!d || !pageUrl(cfg, getOrigin())) {
      closeOut();
      return tell();
    }
    if (w && shownOn === d.id) {
      w.setBounds(d.bounds);
      return tell();
    }
    closeOut();
    const x = make(Object.assign({}, d.bounds, { frame: false, resizable: false, movable: false, minimizable: false, focusable: false, skipTaskbar: true, hasShadow: false, enableLargerThanScreen: true }));
    w = x;
    shownOn = d.id;
    x.on('closed', () => {
      if (w === x) {
        w = null;
        shownOn = 0;
        tell();
      }
    });
    x.setAlwaysOnTop(true, 'screen-saver');
    x.showInactive();
    x.setBounds(d.bounds);
    tell();
  }
  const syncSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(sync, 800);
  };
  ['display-added', 'display-removed', 'display-metrics-changed'].forEach((n) => screen.on(n, syncSoon));

  function set(p) {
    p = p && typeof p === 'object' ? p : {};
    const next = cleanOut(Object.assign({}, cfg, p));
    if (p.screen !== undefined) {
      const s = screens().find((x) => x.id === Number(p.screen));
      if (s) next.display = { id: s.id, label: s.label, width: s.width, height: s.height };
    }
    if (p.url !== undefined && p.url !== '' && !validUrl(p.url)) return { ok: false, error: 'Type a full address starting with http:// or https://' };
    if (next.src === 'web' && !next.url && next.on) return { ok: false, error: 'Type the web page’s address first.' };
    if (p.on === true) {
      if (screen.getAllDisplays().length < 2) return { ok: false, error: 'This computer only sees one screen. Plug the HDMI into the switcher, then set Windows to Extend (Windows key + P).' };
      if (!findDisplay(screen.getAllDisplays(), next.display)) return { ok: false, error: 'Pick which screen is the switcher.' };
    }
    const reload = next.src !== cfg.src || next.url !== cfg.url || next.bg !== cfg.bg;
    cfg = next;
    problem = '';
    save(cfg);
    if (reload)
      for (const x of [w, pv])
        if (x && !x.isDestroyed()) {
          x.setBackgroundColor(COLORS[cfg.bg]);
          const u = pageUrl(cfg, getOrigin());
          if (u) x.loadURL(u).catch(() => {});
        }
    sync();
    return { ok: true };
  }
  /** Look at it in an ordinary window first (no second screen needed). */
  function preview() {
    if (!pageUrl(cfg, getOrigin())) return { ok: false, error: 'Type the web page’s address first.' };
    if (pv && !pv.isDestroyed()) {
      pv.focus();
      return { ok: true };
    }
    const x = make({ width: 960, height: 540, useContentSize: true });
    pv = x;
    x.setTitle('What goes out the HDMI · GoStream Remote');
    x.on('closed', () => {
      if (pv === x) pv = null;
      tell();
    });
    x.show();
    tell();
    return { ok: true };
  }
  function close() {
    clearTimeout(timer);
    closeOut();
    if (pv && !pv.isDestroyed()) pv.destroy();
  }
  return { state, set, preview, sync, close };
}

module.exports = { createHdmiOut, cleanOut, validUrl, findDisplay, pageUrl };
