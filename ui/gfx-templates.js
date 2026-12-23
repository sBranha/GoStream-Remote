/* Ready-made graphics for the Graphics window: templates (one graphic), show packages (a matching set) and looks
 * (one click restyles everything). Values starting with $ come from the brand kit: $primary $secondary $dark
 * $light $font $logo. All original designs. */
(function () {
  'use strict';
  const T = [];
  const add = (cat, id, name, kind, patch) => T.push({ cat, id, name, kind, patch });
  const BRAND = { color: '$light', color2: '$primary', bg: '$dark', accent: '$primary', font: '$font' };

  // ---------- lower thirds ----------
  add('lower', 'l-classic', 'Classic bar', 'lower', { build: 'wipe', layout: 'classic', style: { ...BRAND, bgAlpha: 0.9, accentW: 10, accentSide: 'left' } });
  add('lower', 'l-stacked', 'Stacked blocks', 'lower', { build: 'slide', layout: 'stacked', style: { ...BRAND, bg: '$secondary', bgAlpha: 1, accentW: 0, tier2: 'below', tier2Bg: '$dark', color2: '$light', size2: 28 } });
  add('lower', 'l-logo', 'Logo square', 'lower', { build: 'wipe', layout: 'logo', image: '$logo', style: { ...BRAND, logoTile: true, accentW: 0, bgAlpha: 0.92 } });
  add('lower', 'l-news', 'Two-tier news', 'lower', { build: 'wipe', layout: 'news', x: 0, w: 1920, y: 830, style: { ...BRAND, bg: '#f2f2f2', bgAlpha: 1, color: '#10141a', tier2: 'below', tier2Bg: '$dark', color2: '$light', tab: 'GUEST', tabBg: '$secondary', accentW: 0, fill: true, pad: 26, size2: 28 }, text: { line1: 'Pastor John Smith', line2: 'Lead pastor · Compassion City Church' } });
  add('lower', 'l-underline', 'Minimal underline', 'lower', { build: 'draw', layout: 'underline', style: { ...BRAND, bgAlpha: 0, accentSide: 'under', accentW: 10, shadow: true, color2: '$light' } });
  add('lower', 'l-capsule', 'Capsule with headshot', 'lower', { build: 'pop', layout: 'capsule', image: '$logo', style: { ...BRAND, r: [90, 90, 90, 90], logoRound: true, accentW: 0, pad: 18, logoSize: 96 } });
  add('lower', 'l-angled', 'Angled split', 'lower', { build: 'slide', layout: 'angled', style: { ...BRAND, bg: '$primary', bgAlpha: 1, slant: 44, slantSide: 'right', tier2: 'beside', tier2Bg: '$dark', accentW: 0, color2: '$light', size2: 28 } });
  add('lower', 'l-social', 'Social handles', 'lower', {
    layout: 'social', listMode: 'cycle', cycleSec: 5, autoHide: 0,
    items: [{ icon: 'play', a: '@yourchannel' }, { icon: 'photo', a: '@yourname' }, { icon: 'globe', a: 'yourchurch.org' }],
    style: { ...BRAND, logoTile: true, accent: '$secondary', r: [12, 12, 12, 12], accentW: 0, size: 46 }, text: { line1: '@yourchannel', line2: '' },
  });
  add('lower', 'l-glass', 'Glass', 'lower', { build: 'blur', layout: 'glass', style: { ...BRAND, glass: true, bg: '#ffffff', bgAlpha: 0.16, border: 2, borderColor: '#dfe6ee', r: [16, 16, 16, 16], accentW: 0, shadow: true, color2: '$light' } });
  add('lower', 'l-outline', 'Outline', 'lower', { build: 'draw', layout: 'outline', style: { ...BRAND, bgAlpha: 0, border: 4, borderColor: '$primary', r: [6, 6, 6, 6], accentW: 0, shadow: true } });
  add('lower', 'l-strip', 'Side strip', 'lower', { layout: 'strip', anim: 'slide-left', autoHide: 0, x: 0, y: 0, w: 400, h: 1080, text: { line1: 'John\nSmith', line2: 'Host' }, style: { ...BRAND, fixed: true, valign: 'bottom', bg2: '#1b2a4a', gradAngle: 180, accentSide: 'right', accentW: 6, size: 60, fitText: false, pad: 40 } });
  add('lower', 'l-comment', 'Comment card', 'lower', { layout: 'comment', image: '', autoHide: 10, w: 900, text: { line1: 'Sarah M. · YouTube', line2: 'Great message today, thank you!' }, style: { font: '$font', bg: '#f7f7f7', bgAlpha: 1, color: '#10141a', size: 26, color2: '#10141a', size2: 32, r: [16, 16, 16, 16], logoRound: true, logoSize: 64, accentW: 0, boxShadow: true, fitText: false } });

  // ---------- podcast and creator (each part moves in on its own) ----------
  const POD = { color: '#ffffff', color2: '$light', bg: '$dark', accent: '$primary', font: '$font' };
  add('pod', 'p-host', 'Podcast host (sound bars)', 'lower', { layout: 'pod-host', build: 'wipe', stagger: 110, energy: 1.2, deco: { bars: true }, text: { line1: 'KAI', line2: 'Host' }, style: { ...POD, font: 'Archivo Black, sans-serif', size: 72, upper: true, bgAlpha: 1, r: [10, 10, 10, 10], accentW: 0, tab: 'THE LATE DESK', tabPlain: true, tabColor: '#ffffff', tier2: 'below', tier2Bg: '$primary', color2: '#111111', size2: 28, pad: 20 } });
  add('pod', 'p-guest', 'Guest with photo ring', 'lower', { layout: 'pod-guest', build: 'pop', energy: 1.3, image: '$logo', deco: { ring: true, check: true }, text: { line1: 'Jordan Lee', line2: 'Author · "Small Steps"' }, style: { font: '$font', bg: '#ffffff', bgAlpha: 1, color: '#111111', color2: '#4b5563', accent: '$primary', size: 46, size2: 26, r: [80, 80, 80, 80], logoRound: true, logoSize: 104, accentW: 0, boxShadow: true, pad: 18 } });
  add('pod', 'p-profile', 'Creator profile card', 'lower', { layout: 'pod-profile', build: 'pop', energy: 1.5, stagger: 80, image: '$logo', deco: { check: true }, text: { line1: 'Your Name', line2: '@yourhandle · 12.4K followers' }, style: { font: 'Poppins, sans-serif', bg: '#111318', bgAlpha: 0.92, color: '#ffffff', color2: '#b6bcc8', accent: '#3b9cff', size: 44, size2: 24, r: [22, 22, 22, 22], logoRound: true, logoSize: 92, accentW: 0, boxShadow: true, glass: true, pad: 20 } });
  add('pod', 'p-follow', 'Follow pills (cycle)', 'lower', { layout: 'pod-follow', build: 'slide', energy: 1.4, x: 96, y: 900, w: 700, listMode: 'cycle', cycleSec: 5, autoHide: 0, items: [{ icon: 'follow', a: 'Follow @yourname' }, { icon: 'bell', a: 'Turn on notifications' }, { icon: 'heart', a: 'Like this episode' }, { icon: 'share', a: 'Share it with a friend' }], text: { line1: 'Follow @yourname', line2: '' }, style: { font: 'Poppins, sans-serif', bg: '#ffffff', bgAlpha: 1, color: '#111111', accent: '$primary', size: 38, r: [60, 60, 60, 60], logoTile: true, logoRound: true, accentW: 0, boxShadow: true, pad: 14 } });
  add('pod', 'p-onair', 'ON AIR badge', 'text', { layout: 'pod-onair', build: 'pop', energy: 2, x: 64, y: 48, w: 360, autoHide: 0, deco: { dot: true }, text: { line1: 'ON AIR', line2: '' }, style: { font: 'Archivo Black, sans-serif', bg: '#e0261d', bgAlpha: 1, color: '#ffffff', accent: '#ffffff', size: 40, spacing: 6, r: [10, 10, 10, 10], pad: 12, accentW: 0, boxShadow: true } });
  add('pod', 'p-live', 'Live podcast (mic)', 'lower', { layout: 'pod-live', build: 'wipe', energy: 1.2, items: [{ icon: 'mic', a: 'LIVE PODCAST', b: 'Streaming on all your apps' }], deco: { dot: true }, text: { line1: 'LIVE PODCAST', line2: 'Streaming on all your apps' }, style: { font: '$font', bg: '#0e0e12', bgAlpha: 0.95, color: '#ffffff', color2: '#ffb3ad', accent: '#e0261d', size: 44, size2: 24, upper: true, r: [8, 8, 8, 8], logoTile: true, accentW: 0, pad: 18 } });
  add('pod', 'p-episode', 'New episode tag', 'lower', { layout: 'pod-episode', build: 'pop', energy: 2, x: 1380, y: 70, w: 480, autoHide: 8, items: [{ icon: 'sparkle', a: 'NEW EPISODE', b: 'Out now — link below' }], text: { line1: 'NEW EPISODE', line2: 'Out now — link below' }, style: { font: 'Poppins, sans-serif', bg: '#ffd400', bgAlpha: 1, color: '#111111', color2: '#3a3a3a', accent: '#ff3d8b', size: 36, size2: 22, r: [16, 16, 16, 16], logoTile: true, accentW: 0, boxShadow: true, pad: 14 } });
  add('pod', 'p-bold', 'Big bold name', 'lower', { layout: 'pod-bold', build: 'rise', stagger: 140, energy: 0.8, text: { line1: 'MARCUS', line2: 'REED  ·  Producer' }, style: { font: 'Anton, sans-serif', bgAlpha: 0, color: '#ffffff', color2: '$primary', size: 130, size2: 46, upper: true, spacing: 2, shadow: true, accentSide: 'under', accentW: 14, accent: '$primary', fitText: false, pad: 0 } });
  add('pod', 'p-brush', 'Paint stroke', 'lower', { layout: 'pod-brush', build: 'pop', energy: 1.8, stagger: 120, text: { line1: 'JAKE PARKER', line2: 'Music producer' }, style: { font: 'Anton, sans-serif', brush: true, bg: '#ff3d8b', bgAlpha: 1, color: '#ffffff', size: 70, upper: true, tier2: 'below', tier2Bg: '#b6ff3b', color2: '#111111', size2: 30, accentW: 0, pad: 30, shadow: true } });
  add('pod', 'p-thin', 'Thin line minimal', 'lower', { layout: 'pod-thin', build: 'draw', stagger: 120, energy: 0.4, animMs: 800, text: { line1: 'Sophia Williams', line2: 'Creative director' }, style: { font: 'Montserrat, sans-serif', bold: false, bgAlpha: 0, color: '#ffffff', color2: '#d8dde5', size: 52, size2: 24, upper: true, spacing: 6, shadow: true, accentSide: 'under', accentW: 5, accent: '#ffffff', pad: 0 } });
  add('pod', 'p-breaking', 'Breaking news', 'lower', { layout: 'pod-breaking', build: 'wipe', stagger: 100, x: 0, w: 1920, y: 820, deco: { dot: true }, text: { line1: 'Storm moves in tonight', line2: 'Live updates as they come in' }, style: { font: '$font', bg: '#ffffff', bgAlpha: 1, color: '#10141a', accent: '#e0261d', size: 54, upper: true, tier2: 'below', tier2Bg: '#10141a', color2: '#ffffff', size2: 28, tab: 'BREAKING NEWS', tabBg: '#e0261d', fill: true, accentW: 0, pad: 24 } });
  add('pod', 'p-accent', 'Orange accent line', 'lower', { layout: 'pod-accent', build: 'slide', energy: 0.9, text: { line1: 'BRANDON BLAKE', line2: 'Production designer' }, style: { font: 'Archivo Black, sans-serif', bgAlpha: 0, color: '#ffffff', color2: '#ff8a1f', size: 58, size2: 22, upper: true, spacing: 3, shadow: true, accentSide: 'left', accentW: 8, accent: '#ff8a1f', pad: 16 } });
  add('pod', 'p-chip', 'Bright call-out chip', 'text', { layout: 'pod-chip', build: 'pop', energy: 2.2, x: 96, y: 860, w: 620, autoHide: 6, text: { line1: 'SUBSCRIBE FOR MORE', line2: '' }, style: { font: 'Poppins, sans-serif', bg: '#7c3aed', bg2: '#ec4899', gradAngle: 90, bgAlpha: 1, color: '#ffffff', size: 40, r: [40, 40, 40, 40], pad: 14, accentW: 0, boxShadow: true } });
  add('pod', 'p-topic', 'Now talking about', 'lower', { layout: 'pod-topic', build: 'type', animMs: 900, stagger: 150, autoHide: 0, x: 96, y: 960, w: 1200, deco: { bars: true }, text: { line1: 'Why small habits win', line2: '' }, style: { font: '$font', bg: '#0e0e12', bgAlpha: 0.9, color: '#ffffff', accent: '$primary', size: 38, r: [8, 8, 8, 8], tab: 'NOW TALKING ABOUT', tabPlain: true, tabColor: '#ffffff', accentW: 6, accentSide: 'left', pad: 16 } });

  // ---------- clocks ----------
  add('clock', 'c-box', 'Box', 'clock', { style: { ...BRAND } });
  add('clock', 'c-date', 'Time + date', 'clock', { clock: { date: true }, style: { ...BRAND, bgAlpha: 0, shadow: true, align: 'right', size2: 20, upper: true, spacing: 8 } });
  add('clock', 'c-analog', 'Analog dial', 'clock', { w: 150, h: 150, x: 1730, y: 40, clock: { layout: 'analog', seconds: true }, style: { font: '$font', bg: '#f3f3f3', bgAlpha: 1, color: '#111111', accent: '#d8452f', boxShadow: true } });
  add('clock', 'c-news', 'News bug (ticker with clock)', 'ticker', { ticker: { clock: true, temp: true, label: 'LIVE' }, style: { font: '$font', bg: '$dark', bg2: '#1b2a4a', tier2Bg: '#1b2a4a', color: '$light', color2: '#9fdcff', accent: '$primary' } });

  // ---------- countdowns ----------
  add('cd', 'd-full', 'Full screen countdown', 'countdown', { x: 0, y: 0, w: 1920, h: 1080, anim: 'fade', cd: { label: 'SERVICE STARTS IN', layout: 'plain' }, style: { ...BRAND, fixed: true, bg: '#14102a', bg2: '#0f2a45', gradAngle: 135, bgAlpha: 1, size: 260, size2: 40, spacing: 4, accentW: 0, align: 'center', textFx: 'glow', fxColor: '$primary', fxSize: 6, r: [0, 0, 0, 0], color2: '$light' } });
  add('cd', 'd-ring', 'Progress ring', 'countdown', { w: 340, x: 1530, y: 40, cd: { layout: 'ring', label: 'MINUTES' }, style: { ...BRAND, bgAlpha: 0.9, accentW: 0 } });
  add('cd', 'd-tiles', 'Flip tiles', 'countdown', { w: 700, x: 610, y: 400, cd: { layout: 'tiles', label: 'STARTING IN' }, style: { ...BRAND, size: 150, size2: 30, spacing: 0, boxShadow: true, accentW: 0 } });
  add('cd', 'd-bar', 'Progress bar', 'countdown', { w: 760, x: 580, y: 920, cd: { layout: 'bar', label: 'Starting soon' }, style: { ...BRAND, size: 44, size2: 30, r: [14, 14, 14, 14], accentW: 0 } });
  add('cd', 'd-to', 'Count down to a time', 'countdown', { cd: { mode: 'to', to: '10:30', label: 'Service starts in' }, style: { ...BRAND } });
  add('cd', 'd-timer', 'Show timer (counts up)', 'countdown', { cd: { mode: 'up', label: 'ON AIR', hideAtZero: false, final: false }, x: 64, y: 40, w: 260, style: { ...BRAND, size: 44, size2: 20, accentW: 0 } });

  // ---------- text and show screens ----------
  add('text', 't-title', 'Title card', 'full', { text: { line1: 'The Big Question', line2: 'Episode 42 · with John Smith & guests' }, style: { ...BRAND, bg: '#14102a', bg2: '#0f2a45', gradAngle: 135, size: 120, size2: 40, color2: '$primary' } });
  add('text', 't-scripture', 'Scripture / quote', 'text', { x: 310, y: 160, w: 1300, autoHide: 0, text: { line1: 'For God so loved the world, that he gave his only begotten Son…', line2: 'John 3:16 · KJV' }, style: { font: '$font', bg: '#f7f2e8', bgAlpha: 1, color: '#2a2117', italic: true, size: 46, bold: false, color2: '#2a2117', size2: 30, r: [18, 18, 18, 18], accentW: 0, boxShadow: true, pad: 34, fitText: false } });
  add('text', 't-announce', 'Announcement banner', 'text', { x: 0, y: 0, w: 1920, text: { line1: 'Potluck after service in the fellowship hall', line2: '' }, style: { font: '$font', fill: true, bg: '$secondary', bg2: '$primary', gradAngle: 90, bgAlpha: 1, color: '#111111', size: 40, accentW: 0, pad: 18 } });
  add('text', 't-cta', 'Call to action', 'lower', { build: 'pop', energy: 1.6, layout: 'cta', autoHide: 8, x: 1400, y: 900, w: 480, items: [{ icon: 'play', a: 'SUBSCRIBE', b: '@yourchannel' }], fx: [{ t: 'pulse', speed: 4, size: 3 }], style: { font: '$font', bg: '#e0261d', bgAlpha: 1, color: '#ffffff', color2: '#ffe9d6', size: 40, size2: 24, r: [12, 12, 12, 12], accentW: 0, align: 'right', boxShadow: true } });
  add('text', 't-points', 'Sermon points', 'text', { x: 96, y: 150, w: 720, listMode: 'build', items: [{ a: '1. Know who you are' }, { a: '2. Know whose you are' }, { a: '3. Live like it' }], text: { line1: "TODAY'S POINTS", line2: '' }, style: { ...BRAND, size: 26, size2: 40, upper: false, r: [14, 14, 14, 14], accentW: 0, color: '$primary' } });
  add('text', 't-brb', 'Be right back', 'full', { text: { line1: 'BE RIGHT BACK', line2: "Grab a coffee, we'll be back in a few minutes" }, style: { ...BRAND, bg: '#1b0f3a', bg2: '#0f3a5a', gradAngle: 135, size: 130, size2: 40, color2: '#d3d1c7' } });
  add('text', 't-ending', 'Thanks for watching', 'full', { text: { line1: 'Thanks for watching', line2: 'See you next week' }, style: { ...BRAND, bg: '#0c0f16', bg2: '#1b2a4a', gradAngle: 160, size: 120, size2: 44, color2: '$primary' } });
  add('text', 't-live', 'Live badge', 'text', { x: 64, y: 48, w: 400, autoHide: 0, text: { line1: '● LIVE  Sunday Service', line2: '' }, style: { font: '$font', bg: '#d8452f', bgAlpha: 1, color: '#ffffff', size: 28, r: [8, 8, 8, 8], pad: 12, accentW: 0 } });
  // the words of the live ProPresenter slide: nothing behind them, or on a bar
  const LY = { font: '$font', fill: true, fixed: true, valign: 'middle', color: '#ffffff', size: 60, bold: true, align: 'center', accentW: 0 };
  add('pro', 'ly-clear', 'Lyrics lower third (clear)', 'text', { x: 160, y: 800, w: 1600, h: 210, anim: 'fade', animMs: 300, autoHide: 0, lyrics: { on: true, lines: 'keep' }, text: { line1: '', line2: '' }, style: { ...LY, bg: '$dark', bgAlpha: 0, pad: 10, shadow: true, textFx: 'outline', fxColor: '#000000', fxSize: 6 } });
  add('pro', 'ly-bar', 'Lyrics lower third (on a bar)', 'text', { x: 0, y: 830, w: 1920, h: 190, anim: 'fade', animMs: 300, autoHide: 0, lyrics: { on: true, lines: 'keep' }, text: { line1: '', line2: '' }, style: { ...LY, bg: '$dark', bgAlpha: 0.8, pad: 20 } });
  add('text', 't-lyrics', 'Lyrics / caption line', 'text', { x: 0, y: 960, w: 1920, listMode: 'one', items: [{ a: 'Type each line here' }, { a: 'Press Next for the next line' }], text: { line1: '', line2: '' }, style: { font: '$font', fill: true, bg: '#000000', bgAlpha: 0.7, color: '#ffffff', size: 44, align: 'center', accentW: 0, pad: 16, bold: false } });
  add('text', 't-topic', 'Topic bar', 'lower', { build: 'wipe', layout: 'topic', autoHide: 0, x: 96, y: 960, w: 1300, text: { line1: 'NOW: Tonight’s main story', line2: '' }, style: { ...BRAND, size: 36, tab: 'TOPIC', tabBg: '$primary', tabColor: '$dark', accentW: 0 } });

  // ---------- extras ----------
  add('extra', 'x-ticker', 'News ticker', 'ticker', { style: { font: '$font', bg: '$dark', bgAlpha: 0.94, color: '$light', accent: '$primary' }, ticker: { labelBg: '$secondary' } });
  add('extra', 'x-poll', 'Poll', 'poll', { style: { ...BRAND } });
  add('extra', 'x-score', 'Scoreboard', 'score', { style: { font: '$font', bg: '$dark', bgAlpha: 0.95, color: '#ffffff', color2: '#cfd6df', upper: true }, score: { ca: '$secondary', cb: '#2f6fe0' } });
  add('extra', 'x-weather', 'Weather', 'weather', { style: { ...BRAND } });
  add('extra', 'x-qr', 'QR code', 'qr', { qr: { text: 'https://example.com/give' } });
  add('extra', 'x-sponsor', 'Sponsor rotator', 'image', { name: 'Sponsors', x: 1600, y: 40, w: 280, h: 150, listMode: 'cycle', cycleSec: 8, items: [], style: { bg: '#ffffff', bgAlpha: 0.95, r: [12, 12, 12, 12], pad: 10 } });
  add('extra', 'x-star', 'Spinning star', 'shape', { x: 1700, y: 60, w: 140, h: 140, shape: { t: 'icon', icon: 'star' }, fx: [{ t: 'spin', speed: 4, size: 5 }], style: { bg: '$primary', bgAlpha: 1 } });
  add('extra', 'x-emoji', 'Emoji sticker', 'shape', { x: 1720, y: 860, w: 160, h: 160, shape: { t: 'emoji', emoji: '🙏' }, fx: [{ t: 'float', speed: 4, size: 4 }] });
  add('extra', 'x-flag', 'Waving flag (add your picture)', 'image', { name: 'Flag', x: 1500, y: 60, w: 360, h: 220, warp: { t: 'wave', speed: 5, size: 5, pole: 'left', shade: 5 } });
  add('extra', 'x-can', 'Logo on a spinning can', 'image', { name: 'Can', image: '$logo', x: 1650, y: 50, w: 200, h: 220, shape3d: { t: 'can', speed: 5, tilt: 8, wraps: 1 } });
  add('extra', 'x-coin', 'Logo coin flip', 'image', { name: 'Coin', image: '$logo', x: 1700, y: 60, w: 170, h: 170, shape3d: { t: 'coin', speed: 5 } });

  // ---------- show packages (a matching set, put in a group) ----------
  const P = [
    { id: 'church', name: 'Church Sunday', items: ['c-box', 'd-full', 'l-classic', 't-scripture', 't-announce', 't-live', 'l-social', 't-brb'] },
    { id: 'podcast', name: 'Daily podcast', items: ['d-ring', 'l-capsule', 'l-social', 't-topic', 'l-comment', 't-cta', 't-brb', 't-ending', 'd-timer'] },
    { id: 'news', name: 'News show', items: ['l-news', 'c-news', 't-live', 'x-weather'] },
    { id: 'podcast2', name: 'Podcast pack (moving)', items: ['p-onair', 'p-host', 'p-guest', 'p-topic', 'p-follow', 'p-episode', 'd-timer', 't-brb'] },
    { id: 'creator', name: 'Creator pack (moving)', items: ['p-profile', 'p-bold', 'p-follow', 'p-chip', 'p-brush', 'p-thin', 't-ending'] },
    { id: 'sports', name: 'Sports', items: ['x-score', 'l-angled', 'x-ticker', 't-title'] },
  ];

  // ---------- looks: restyle everything at once ----------
  const LOOKS = {
    clean: { name: 'Clean', style: { font: 'Inter, Segoe UI, Roboto, Arial, sans-serif', r: [10, 10, 10, 10], glass: false, textFx: 'none', upper: false, spacing: 0, slant: 0, border: 0, boxShadow: false, bold: true }, anim: 'fade' },
    bold: { name: 'Bold', style: { font: 'Montserrat, sans-serif', r: [0, 0, 0, 0], glass: false, textFx: 'none', upper: true, spacing: 2, slant: 0, border: 0, boxShadow: true, bold: true }, anim: 'slide-left' },
    neon: { name: 'Neon', style: { font: 'Poppins, sans-serif', bg: '#0a0a16', r: [14, 14, 14, 14], glass: false, textFx: 'glow', fxSize: 4, border: 2, upper: false, slant: 0, boxShadow: false, bold: true }, anim: 'pop', useBrandFx: true },
    elegant: { name: 'Elegant', style: { font: 'Lora, Georgia, serif', r: [18, 18, 18, 18], glass: true, textFx: 'none', upper: false, spacing: 1, slant: 0, border: 0, boxShadow: true, bold: false }, anim: 'blur' },
    sports: { name: 'Sports', style: { font: 'Archivo Black, sans-serif', r: [0, 0, 0, 0], glass: false, textFx: 'none', upper: true, spacing: 1, slant: 30, border: 0, boxShadow: true, bold: true }, anim: 'wipe' },
  };

  // swap $brand values for the brand kit's own
  function fill(v, brand) {
    if (typeof v === 'string' && v[0] === '$') {
      const k = v.slice(1);
      return k in brand ? brand[k] : '';
    }
    if (Array.isArray(v)) return v.map((x) => fill(x, brand));
    if (v && typeof v === 'object') {
      const o = {};
      Object.keys(v).forEach((k) => (o[k] = fill(v[k], brand)));
      return o;
    }
    return v;
  }
  window.GFXT = { templates: T, packages: P, looks: LOOKS, fill };
})();
