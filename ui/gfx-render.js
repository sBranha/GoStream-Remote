/* Graphics drawing, shared by the graphics page (what the switcher shows) and the designer preview in the app.
 * GFX.mount(stage, { ghosts, onPick }) -> { update(state), select(id), layerEl(id) }
 * The stage is a 1920×1080 box; the caller scales it to fit. Text is set with textContent only. */
(function () {
  'use strict';
  const W = 1920,
    H = 1080;
  const css = `
.gfx-stage{position:relative;width:${W}px;height:${H}px;overflow:hidden;transform-origin:0 0}
.gx{position:absolute;box-sizing:border-box;opacity:0;transition:opacity .5s ease,transform .55s cubic-bezier(.2,.8,.2,1),clip-path .6s ease;pointer-events:none}
.gx.gx-on{opacity:1;transform:none}
.gx.a-slide-left{transform:translateX(-80px)}.gx.a-slide-right{transform:translateX(80px)}.gx.a-slide-up{transform:translateY(60px)}
.gx.a-wipe{opacity:1;clip-path:inset(0 100% 0 0)}.gx.a-wipe.gx-on{clip-path:inset(0 0 0 0)}
.gx.a-none{transition:none}
.gx.gx-on.a-slide-left,.gx.gx-on.a-slide-right,.gx.gx-on.a-slide-up{transform:none}
.gx .gx-row{display:flex;width:100%}
.gx .gx-box{display:flex;align-items:stretch;max-width:100%;box-sizing:border-box;overflow:hidden}
.gx .gx-bar{flex:none}
.gx .gx-logo{flex:none;object-fit:contain;align-self:center}
.gx .gx-txt{display:flex;flex-direction:column;justify-content:center;min-width:0}
.gx .gx-l1,.gx .gx-l2{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.15}
.gx .gx-l2:empty,.gx .gx-l1:empty{display:none}
.gx .gx-img{width:100%;height:100%;display:block}
.gx.gx-full{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.gx.gx-full .gx-fbg{position:absolute;inset:0;width:100%;height:100%}
.gx.gx-full .gx-ftxt{position:relative;display:flex;flex-direction:column;gap:.3em}
.gx-ghost .gx:not(.gx-on){opacity:.38;transform:none;clip-path:none}
.gx-ghost .gx{pointer-events:auto;cursor:move}
.gx-ghost .gx.gx-sel{outline:3px solid #378add;outline-offset:2px}
.gx-ghost .gx:not(.gx-on).gx-sel{outline-style:dashed}`;
  function addCss() {
    if (document.getElementById('gfx-css')) return;
    const st = document.createElement('style');
    st.id = 'gfx-css';
    st.textContent = css;
    document.head.appendChild(st);
  }
  const rgba = (hex, a) => {
    const n = parseInt(String(hex || '#000000').slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  };
  const two = (n) => String(n).padStart(2, '0');
  function fmtLeft(ms) {
    const t = Math.max(0, Math.ceil(ms / 1000)),
      h = Math.floor(t / 3600),
      m = Math.floor((t % 3600) / 60),
      s = t % 60;
    return h ? h + ':' + two(m) + ':' + two(s) : m + ':' + two(s);
  }
  function fmtUp(ms) {
    const t = Math.max(0, Math.floor(ms / 1000)),
      h = Math.floor(t / 3600),
      m = Math.floor((t % 3600) / 60),
      s = t % 60;
    return h ? h + ':' + two(m) + ':' + two(s) : m + ':' + two(s);
  }
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function mount(stage, opts = {}) {
    addCss();
    stage.classList.add('gfx-stage');
    if (opts.ghosts) stage.classList.add('gx-ghost');
    let state = null,
      offset = 0,
      sel = null;
    const els = new Map();
    const fontStyle = document.createElement('style');
    document.head.appendChild(fontStyle);
    let fontsKey = '';
    const fileUrl = (id) => (opts.base || '') + '/api/gfx-file/' + encodeURIComponent(id);
    const serverNow = () => Date.now() + offset;

    function fontOf(L) {
      const f = String(L.style.font || '');
      return f.startsWith('gfx-') ? `"${f}", sans-serif` : f;
    }
    function build(L) {
      const el = document.createElement('div');
      el.className = 'gx';
      el.dataset.id = L.id;
      if (opts.onPick) el.addEventListener('pointerdown', (e) => opts.onPick(L.id, e));
      stage.appendChild(el);
      return el;
    }
    function textBox(el, L, line1, line2, labelFirst) {
      const S = L.style;
      let row = el.querySelector('.gx-row');
      if (!row) {
        el.innerHTML = '<div class="gx-row"><div class="gx-box"><div class="gx-bar"></div><img class="gx-logo" alt=""><div class="gx-txt"><div class="gx-l1"></div><div class="gx-l2"></div></div></div></div>';
        row = el.querySelector('.gx-row');
      }
      row.style.justifyContent = S.align === 'center' ? 'center' : S.align === 'right' ? 'flex-end' : 'flex-start';
      const box = row.querySelector('.gx-box'),
        bar = row.querySelector('.gx-bar'),
        logo = row.querySelector('.gx-logo'),
        txt = row.querySelector('.gx-txt'),
        l1 = row.querySelector('.gx-l1'),
        l2 = row.querySelector('.gx-l2');
      box.style.flex = S.fill ? '1 1 auto' : '';
      box.style.width = S.fill ? '100%' : '';
      txt.style.flex = S.fill ? '1 1 auto' : '';
      box.style.background = rgba(S.bg, S.bgAlpha);
      let side = el.querySelector('.gx-side');
      const place = L.bgImage ? L.bgPlace || 'behind' : 'behind';
      if (place !== 'behind') {
        if (!side) {
          side = document.createElement('img');
          side.className = 'gx-side';
          side.alt = '';
          side.draggable = false;
        }
        if (place === 'left') row.insertBefore(side, box);
        else if (place === 'right') row.appendChild(side);
        else if (side.parentNode !== el) el.appendChild(side);
        if (side.dataset.src !== L.bgImage) {
          side.src = fileUrl(L.bgImage);
          side.dataset.src = L.bgImage;
        }
        if (place === 'free') {
          side.style.cssText = `position:absolute;left:${L.bgX || 0}px;top:${L.bgY || 0}px;height:${L.bgSize || 220}px;width:auto;max-width:none;display:block;z-index:${L.bgFront === false ? 0 : 2}`;
          row.style.alignItems = '';
          row.style.position = 'relative';
          row.style.zIndex = '1';
        } else {
          side.style.cssText = `flex:none;align-self:flex-end;height:${L.bgSize || 220}px;width:auto;max-width:none;display:block`;
          row.style.alignItems = 'flex-end';
        }
      } else {
        if (side) side.remove();
        row.style.alignItems = '';
      }
      if (L.bgImage && place === 'behind') {
        box.style.backgroundImage = 'url("' + fileUrl(L.bgImage) + '")';
        box.style.backgroundSize = L.bgFit === 'fill' ? '100% 100%' : L.bgFit || 'cover';
        box.style.backgroundPosition = 'center';
        box.style.backgroundRepeat = 'no-repeat';
      }
      const cm = /^[01]{4}$/.test(S.corners || '') ? S.corners : '1111';
      box.style.borderRadius = [0, 1, 2, 3].map((i) => (cm[i] === '1' ? S.radius : 0) + 'px').join(' ');
      bar.style.width = S.accentW + 'px';
      bar.style.background = S.accent;
      bar.style.display = S.accentW ? '' : 'none';
      if (L.image && L.kind === 'lower') {
        logo.style.display = '';
        if (logo.dataset.src !== L.image) {
          logo.src = fileUrl(L.image);
          logo.dataset.src = L.image;
        }
        logo.style.height = Math.round(S.size * 1.9) + 'px';
        logo.style.margin = `0 0 0 ${Math.round(S.pad * 0.8)}px`;
      } else logo.style.display = 'none';
      txt.style.padding = `${Math.round(S.pad * 0.7)}px ${Math.round(S.pad * 1.2)}px`;
      txt.style.textAlign = S.align;
      txt.style.alignItems = S.align === 'center' ? 'center' : S.align === 'right' ? 'flex-end' : 'flex-start';
      txt.style.flexDirection = labelFirst ? 'column-reverse' : 'column';
      const sh = S.shadow ? '0 3px 10px rgba(0,0,0,.65)' : 'none';
      l1.style.cssText = `font:${S.bold ? 700 : 500} ${S.size}px/1.15 ${fontOf(L)};color:${S.color};text-shadow:${sh}`;
      l2.style.cssText = `font:400 ${S.size2}px/1.25 ${fontOf(L)};color:${S.color2};text-shadow:${sh};margin-top:${labelFirst ? 0 : Math.round(S.size2 * 0.15)}px;margin-bottom:${labelFirst ? Math.round(S.size2 * 0.1) : 0}px`;
      if (l1.textContent !== line1) l1.textContent = line1;
      if (l2.textContent !== line2) l2.textContent = line2;
    }
    function paint(L, el) {
      const S = L.style;
      el.className = 'gx k-' + L.kind + ' a-' + L.anim + (L.on ? ' gx-on' : '') + (L.id === sel ? ' gx-sel' : '') + (L.kind === 'full' ? ' gx-full' : '');
      el.style.left = L.x + 'px';
      el.style.top = L.y + 'px';
      el.style.width = L.w + 'px';
      el.style.height = L.kind === 'image' || L.kind === 'full' ? L.h + 'px' : '';
      el.style.minHeight = '';
      if (L.kind === 'lower' || L.kind === 'text') textBox(el, L, L.text.line1, L.text.line2);
      else if (L.kind === 'clock') textBox(el, L, clockText(L)[0], clockText(L)[1]);
      else if (L.kind === 'countdown') {
        const [big, small] = cdText(L);
        textBox(el, L, big, small, true);
      } else if (L.kind === 'image') {
        let img = el.querySelector('img.gx-img');
        if (!img) {
          el.innerHTML = '<img class="gx-img" alt="">';
          img = el.querySelector('img');
        }
        img.style.objectFit = L.fit;
        img.style.background = rgba(S.bg, S.bgAlpha);
        img.style.borderRadius = S.radius + 'px';
        img.style.visibility = L.image ? '' : 'hidden';
        if (L.image && img.dataset.src !== L.image) {
          img.src = fileUrl(L.image);
          img.dataset.src = L.image;
        }
        el.style.outline = !L.image && opts.ghosts ? '2px dashed #888' : '';
      } else if (L.kind === 'full') {
        if (!el.querySelector('.gx-ftxt')) el.innerHTML = '<div class="gx-fbg"></div><img class="gx-fbg" alt=""><div class="gx-ftxt"><div class="gx-l1"></div><div class="gx-l2"></div></div>';
        const bg = el.querySelector('div.gx-fbg'),
          im = el.querySelector('img.gx-fbg'),
          l1 = el.querySelector('.gx-l1'),
          l2 = el.querySelector('.gx-l2'),
          ft = el.querySelector('.gx-ftxt');
        bg.style.background = rgba(S.bg, S.bgAlpha);
        im.style.display = L.image ? '' : 'none';
        im.style.objectFit = L.fit;
        if (L.image && im.dataset.src !== L.image) {
          im.src = fileUrl(L.image);
          im.dataset.src = L.image;
        }
        ft.style.padding = S.pad + 'px';
        ft.style.textAlign = S.align;
        ft.style.alignItems = S.align === 'center' ? 'center' : S.align === 'right' ? 'flex-end' : 'flex-start';
        el.style.alignItems = ft.style.alignItems;
        const sh = S.shadow ? '0 4px 16px rgba(0,0,0,.7)' : 'none';
        l1.style.cssText = `font:${S.bold ? 700 : 500} ${S.size}px/1.1 ${fontOf(L)};color:${S.color};text-shadow:${sh}`;
        l2.style.cssText = `font:400 ${S.size2}px/1.3 ${fontOf(L)};color:${S.color2};text-shadow:${sh}`;
        l1.textContent = L.text.line1;
        l2.textContent = L.text.line2;
      }
    }
    function clockText(L) {
      const d = new Date(serverNow() + (state ? state.tz : 0) * 60000);
      let h = d.getUTCHours();
      const m = d.getUTCMinutes(),
        s = d.getUTCSeconds();
      let t;
      if (L.clock.h24) t = two(h) + ':' + two(m);
      else {
        const pm = h >= 12;
        h = h % 12 || 12;
        t = h + ':' + two(m);
        if (L.clock.seconds) t += ':' + two(s);
        t += pm ? ' PM' : ' AM';
        return [t, L.clock.date ? DAYS[d.getUTCDay()] + ', ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate() : ''];
      }
      if (L.clock.seconds) t += ':' + two(s);
      return [t, L.clock.date ? DAYS[d.getUTCDay()] + ', ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate() : ''];
    }
    function cdLeft(L) {
      const c = L.cd;
      if (c.mode === 'up') return c.running ? serverNow() - c.startAt : c.left;
      return c.running ? Math.max(0, c.endAt - serverNow()) : c.left;
    }
    function cdText(L) {
      const c = L.cd,
        left = cdLeft(L);
      if (c.mode === 'down' && left <= 0 && c.zeroText) return [c.zeroText, c.label];
      return [c.mode === 'up' ? fmtUp(left) : fmtLeft(left), c.label];
    }
    function fonts() {
      const key = JSON.stringify((state.fonts || []).map((f) => f.id));
      if (key === fontsKey) return;
      fontsKey = key;
      fontStyle.textContent = (state.fonts || []).map((f) => `@font-face{font-family:"${f.family}";src:url("${fileUrl(f.id)}");font-display:block}`).join('\n');
    }
    function update(s) {
      state = s;
      offset = s.now - Date.now();
      fonts();
      const seen = new Set();
      s.layers.forEach((L, i) => {
        seen.add(L.id);
        const el = els.get(L.id) || build(L);
        els.set(L.id, el);
        el.style.zIndex = String(i + 1);
        paint(L, el);
      });
      els.forEach((el, id) => {
        if (!seen.has(id)) {
          el.remove();
          els.delete(id);
        }
      });
    }
    // clocks and countdowns tick
    setInterval(() => {
      if (!state) return;
      state.layers.forEach((L) => {
        const el = els.get(L.id);
        if (!el) return;
        if (L.kind === 'clock') {
          const [a, b] = clockText(L);
          const l1 = el.querySelector('.gx-l1'),
            l2 = el.querySelector('.gx-l2');
          if (l1 && l1.textContent !== a) l1.textContent = a;
          if (l2 && l2.textContent !== b) l2.textContent = b;
        } else if (L.kind === 'countdown' && L.cd.running) {
          const [a] = cdText(L);
          const l1 = el.querySelector('.gx-l1');
          if (l1 && l1.textContent !== a) l1.textContent = a;
        }
      });
    }, 200);
    return {
      update,
      select(id) {
        sel = id;
        if (state) update(state);
      },
      layerEl: (id) => els.get(id),
      fmtLeft,
      cdLeft: (L) => cdLeft(L),
    };
  }
  window.GFX = { mount, W, H };
})();
