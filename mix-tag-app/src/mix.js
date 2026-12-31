/*
 * Mix Tag rules, shared by the booth computer and the tap-through demo.
 * One person holds one pack. They can only ever move the levels going to that pack.
 */
(function (root) {
  'use strict';
  const OFF = -144;
  const FLOOR = -60; // bottom of the fader on the screen
  const TOP = 6;
  const norm = (s) => String(s || '').toUpperCase().replace(/([A-Z])0|0(?=[A-Z])/g, '$1O').replace(/\s+/g, ' ').trim();
  const GROUPS = [
    ['singers', 'Singers', /^(VOX|VOC|SINGER|BGV|CHOIR)/],
    ['click', 'Click', /CLICK|METRO|CUE/],
    ['talk', 'Talkbacks', /^TB\b|TALK|^TLK/],
    ['keys', 'Keys', /KEY|PIANO|NORD|ORGAN|SYNTH/],
    ['eg', 'Electric', /^EG|ELEC|^GTR|GUITAR/],
    ['acc', 'Acoustic', /^AC/],
    ['bass', 'Bass', /BASS/],
    ['drums', 'Drums', /KICK|SNARE|HAT|TOM|OVR|OVH|OVER|DRUM|CYM|RIDE|PERC|^PAD$|\bSPD/],
    ['tracks', 'Tracks', /PAD|IPOD|TRACK|SIDE|MUSIC|COMP|^USB\b/],
    ['pastor', 'Pastor', /./],
  ];
  /** Mr. B's singer starter. */
  const SING = { singers: -10, click: -10, talk: -5, keys: -30, eg: -30, acc: -30, bass: -30, drums: -30, tracks: -30 };
  /** Board shorthand a singer wouldn't know. */
  const nice = (s) => norm(s).replace(/^(OVR|OVH|OH|OVERHEADS?)\b/, 'CYMBALS').replace(/^TB (.+)$/, '$1 TALKBACK').replace(/^TLK ?BK\b/, 'TALKBACK').replace(/LIVE ?STR\w*/, 'STREAM');
  const groupOf = (name) => GROUPS.find((g) => g[2].test(norm(name)))[0];
  const r1 = (x) => Math.round(x * 10) / 10;
  const clampLvl = (x) => (x <= FLOOR ? OFF : Math.min(10, r1(x)));
  /** Channels are 1 to 40. Aux 1 to 8 are 41 to 48. */
  const sendPath = (c, b, leaf) => (c > 40 ? `/aux/${c - 40}` : `/ch/${c}`) + `/send/${b}/${leaf}`;
  const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30);

  /** Somebody who sings one week and drums the next keeps separate ears for each. The kind comes from the pack they're on. */
  const EARS = { singers: 'singing', keys: 'keys', eg: 'electric guitar', acc: 'acoustic guitar', bass: 'bass', drums: 'drum', pastor: 'speaking' };
  const kindOf = (name) => {
    const g = norm(name) ? groupOf(name) : 'singers';
    return EARS[g] ? g : 'singers';
  };
  /** Everything a person has saved, by kind. Older saves held just one, so sort it by the mic it was made with. */
  const earsOf = (p) => {
    if (!p.ears) p.ears = {};
    if (p.mix) {
      const k = kindOf(String(p.mix.mic || '').split('|')[0]);
      if (!p.ears[k]) p.ears[k] = { mix: p.mix, when: p.when || 1, old: p.old || [] };
      delete p.mix;
      delete p.when;
      delete p.old;
    }
    return p.ears;
  };

  /** Same mix with My volume at 0. If it was turned down, the sliders come down by that much, so it sounds the same. It's never louder. */
  const level0 = (m) => {
    const d = Math.min(0, m.vol);
    const s = (v) => (v == null || v <= -90 ? v : clampLvl(v + d));
    return { ...m, vol: 0, me: s(m.me), singers: s(m.singers), ch: Object.fromEntries(Object.entries(m.ch).map(([k, c]) => [k, { ...c, lvl: s(c.lvl) }])) };
  };

  class Room {
    /** io: {write(path,value), save(people)}. board: {bus:{n:{name,fdr}}, ch:{n:{name,send:{b:{on,lvl,pan}}}}} */
    constructor(io, people) {
      this.io = io;
      this.people = Object.assign(Object.create(null), people);
      this.board = { bus: {}, ch: {} };
      this.spare = {}; // packs the booth opened with nobody on them
      this.watch = {}; // booth windows looking in: dev -> {bus, who}
      this.packs = {}; // bus -> {who, dev, mic, off}
      this.busyPacks = new Set();
      this.labels = {}; // slider -> what this church calls it
      this.starters = {}; // kind -> {mix, ts}. ts 1 means worked out from the board, not picked by anybody
    }
    setBoard(b) {
      this.board = b;
      this.spare = {};
    }
    /** After a restart people keep their packs. Work out how each group sits once the board has answered. */
    settle() {
      for (const [b, p] of Object.entries(this.packs)) {
        if (!this.board.bus[b]) delete this.packs[b];
        else if (!p.off) p.off = this.balance(b, p.mic);
      }
      this.makeStarters();
    }
    /** A first mix for each kind of pack: Me at 0. Singers get the numbers in SING. The rest is the middle of what those packs already run on this board, never louder than 0. */
    makeStarters() {
      const by = {};
      for (const [b, x] of Object.entries(this.board.bus)) if (x.name && EARS[groupOf(x.name)]) (by[groupOf(x.name)] = by[groupOf(x.name)] || []).push(+b);
      const mid = (L) => L.sort((a, b) => a - b)[Math.floor((L.length - 1) / 2)];
      const most = (L) => L.filter(Boolean).length * 2 >= L.length;
      let made = false;
      for (const [kind, list] of Object.entries(by)) {
        const old = this.starters[kind];
        if (old && (old.ts > 1 || old.mix.meTop === 0)) continue;
        const all = list.map((b) => level0(this.capture(b, 0)));
        const names = [...new Set(all.flatMap((m) => Object.keys(m.ch)))];
        const cap = (v) => Math.min(0, v);
        const mix = { vol: cap(mid(all.map((m) => m.vol))), me: 0, meOn: true, meTop: 0, singers: cap(mid(all.map((m) => (m.singers == null ? OFF : m.singers)))), singersOn: most(all.map((m) => m.singersOn !== false)), ch: {}, who: {}, mic: '' };
        if (kind === 'singers') Object.assign(mix, { singers: SING.singers, singersOn: true });
        for (const n of names) {
          const L = all.map((m) => m.ch[n]).filter(Boolean);
          mix.ch[n] = kind === 'singers' && SING[groupOf(n)] != null ? { lvl: SING[groupOf(n)], on: true } : { lvl: cap(mid(L.map((x) => x.lvl))), on: most(L.map((x) => x.on)) };
        }
        this.starters[kind] = { mix, ts: 1 };
        made = true;
      }
      if (made && this.io.starters) this.io.starters(this.starters);
    }
    /** The booth likes how this one sounds, so new people on this kind of pack start from it. */
    setStarter(dev) {
      const h = this.need(dev);
      const mix = level0(this.capture(h.bus, h.mic));
      mix.who = {};
      mix.mic = '';
      for (const s of Object.values(mix.ch)) delete s.who;
      this.starters[kindOf(this.board.bus[h.bus].name)] = { mix, ts: Date.now() };
      if (this.io.starters) this.io.starters(this.starters);
      return this.view(dev);
    }
    names() {
      return Object.values(this.people).map((p) => ({ name: p.name, pin: !!p.pin, saved: Math.max(0, ...Object.values(earsOf(p)).map((e) => e.when)) })).sort((a, b) => a.name.localeCompare(b.name));
    }
    packList() {
      return Object.entries(this.board.bus).filter(([, b]) => b.name).map(([n, b]) => ({ bus: +n, name: norm(b.name), kid: kindOf(b.name), who: this.packs[n] ? this.packs[n].who : '', mic: this.packs[n] ? this.packs[n].mic : 0, help: !!(this.packs[n] && this.packs[n].help) }));
    }
    mics() {
      return Object.entries(this.board.ch).filter(([, c]) => groupOf(c.name) === 'singers').map(([n, c]) => ({ ch: +n, name: norm(c.name) }));
    }
    /** The channels that are "me" on this pack. */
    mine(bus, mic) {
      const E = Object.entries(this.board.ch);
      const bn = norm(this.board.bus[bus].name);
      if (groupOf(bn) === 'singers') {
        const hit = E.find(([n]) => +n === +mic) || E.find(([, c]) => norm(c.name) === bn);
        return hit ? [+hit[0]] : [];
      }
      const exact = E.filter(([, c]) => norm(c.name) === bn).map(([n]) => +n);
      return exact.length ? exact : E.filter(([, c]) => groupOf(c.name) === groupOf(bn)).map(([n]) => +n);
    }
    groups(bus, mic) {
      const me = this.mine(bus, mic);
      const out = [{ id: 'me', label: 'Me', ch: me }];
      for (const [id, label] of GROUPS) {
        const ch = Object.keys(this.board.ch).map(Number).filter((n) => !me.includes(n) && groupOf(this.board.ch[n].name) === id);
        if (ch.length) out.push({ id, label, ch });
      }
      return out.filter((g) => g.ch.length);
    }
    /** What goes on the screen. When "me" is a whole group (the drummer's kit, the bass), it shows as that group, and Me on the screen is the pack's volume. */
    shown(bus, mic) {
      const gs = this.groups(bus, mic);
      const me = gs.find((g) => g.id === 'me');
      const whole = me && GROUPS.find(([id]) => id !== 'singers' && !gs.some((g) => g.id === id) && me.ch.some((c) => groupOf(this.board.ch[c].name) === id));
      if (!whole || whole[0] === 'drums') return gs; // a drummer's Me is the whole kit, and it opens to each drum
      const out = [];
      for (const [id, label] of GROUPS) {
        const g = gs.find((x) => x.id === id);
        if (g) out.push(g);
        else if (id === whole[0]) out.push({ id, label, ch: me.ch, mine: true });
      }
      return out;
    }
    lvl(ch, bus) {
      return this.board.ch[ch].send[bus].lvl;
    }
    on(ch, bus) {
      return !!+this.board.ch[ch].send[bus].on;
    }
    putOn(bus, ch, on) {
      const s = this.board.ch[ch].send[bus];
      if (!!+s.on === !!on) return;
      s.on = on ? 1 : 0;
      this.io.write(sendPath(ch, bus, 'on'), s.on);
    }
    /** The sound booth looks in on somebody's mix. The person keeps the pack, and both can move it. */
    peek(dev, bus) {
      const p = this.packs[bus];
      if (!p) {
        if (!this.board.bus[bus]) throw new Error('I can’t find that pack.');
        this.spare[bus] = { who: '', dev: null, mic: 0, at: Date.now(), off: this.balance(bus, 0), start: this.snap(bus), zeroed: true };
      }
      this.watch[dev] = { bus: +bus, who: p ? p.who : '' };
    }
    unpeek(dev) {
      delete this.watch[dev];
      for (const b of Object.keys(this.spare)) if (!Object.values(this.watch).some((w) => w.bus === +b)) delete this.spare[b];
    }
    pk(bus) {
      return this.packs[bus] || this.spare[bus];
    }
    someone(h) {
      if (!h.who) throw new Error('Nobody is on this pack, so there’s nobody to do that for.');
      return this.people[h.who.toLowerCase()];
    }
    /** Packs worth keeping fresh: somebody is on them, or the booth has them open. */
    inUse() {
      return [...new Set([...Object.keys(this.packs), ...Object.keys(this.spare)])];
    }
    hold(dev) {
      const w = this.watch[dev];
      if (w && !w.who) {
        // somebody picked it up while the booth had it open: now it's theirs
        if (this.packs[w.bus]) w.who = this.packs[w.bus].who;
        else return this.spare[w.bus] ? { bus: w.bus, ...this.spare[w.bus] } : null;
      }
      if (w) return this.packs[w.bus] && this.packs[w.bus].who === w.who ? { bus: w.bus, ...this.packs[w.bus] } : null;
      const e = Object.entries(this.packs).find(([, p]) => p.dev === dev);
      return e ? { bus: +e[0], ...e[1] } : null;
    }
    balance(bus, mic) {
      const off = {};
      for (const g of this.groups(bus, mic)) {
        const L = g.ch.map((c) => this.lvl(c, bus));
        const top = this.top(g.ch, bus);
        g.ch.forEach((c, i) => (off[c] = top <= FLOOR ? 0 : L[i] <= -90 ? OFF : r1(L[i] - top)));
      }
      return off;
    }
    /** Put a name on the list right away, before they pick a pack. Gives back the name as it's written there. */
    add(dev, name) {
      name = cleanName(name);
      if (!name) throw new Error('Type your name first.');
      const key = name.toLowerCase();
      if (!this.people[key]) {
        if (Object.keys(this.people).length >= 200) throw new Error('The list of names is full.');
        this.people[key] = { name };
        this.io.save(this.people);
      }
      return this.people[key].name;
    }
    /** Is somebody else already on this pack? */
    taken(name, bus) {
      const cur = this.packs[bus];
      return cur && cur.who.toLowerCase() !== cleanName(name).toLowerCase() ? cur.who : '';
    }
    claim(dev, name, bus, mic, takeOver) {
      name = cleanName(name);
      bus = +bus;
      if (!name) throw new Error('Pick your name first.');
      if (!this.board.bus[bus] || !this.board.bus[bus].name) throw new Error('That pack isn’t on the board.');
      const who = this.taken(name, bus);
      if (who && !takeOver) throw Object.assign(new Error(`${who} has that pack.`), { taken: true });
      this.leave(dev);
      const key = name.toLowerCase();
      this.add(dev, name);
      // one person, one pack
      const had = this.packs[bus];
      for (const b of Object.keys(this.packs)) if (this.packs[b].who.toLowerCase() === key) delete this.packs[b];
      // how the pack was when they got it, so there's always a way back even with nothing saved
      const start = had && had.who.toLowerCase() === key && had.start && Date.now() - had.at < 12 * 3600e3 ? had.start : this.snap(bus);
      delete this.spare[bus];
      this.packs[bus] = { who: this.people[key].name, dev, mic: +mic || 0, at: Date.now(), off: this.balance(bus, mic), start, ...(start !== (had && had.start) ? {} : { zeroed: had.zeroed }) };
      this.keep();
      return this.view(dev);
    }
    keep() {
      if (this.io.packs) this.io.packs(Object.fromEntries(Object.entries(this.packs).map(([b, p]) => [b, { who: p.who, mic: p.mic, at: p.at, dev: p.dev, ...(p.got ? { got: p.got } : {}), ...(p.start ? { start: p.start } : {}), ...(p.zeroed ? { zeroed: true } : {}) }])));
    }
    /** Put back who was on what after a restart. Anything from another day is dropped. */
    restore(saved) {
      for (const [b, p] of Object.entries(saved || {}))
        if (p && p.who && this.people[p.who.toLowerCase()] && Date.now() - p.at < 12 * 3600e3) this.packs[b] = { who: p.who, mic: p.mic, at: p.at, dev: typeof p.dev === 'string' ? p.dev : null, off: null, last: Date.now(), ...(p.got ? { got: p.got } : {}), ...(p.start ? { start: p.start } : {}), ...(p.zeroed ? { zeroed: true } : {}) };
    }
    /** The phone is done, but the person still has the pack on. */
    leave(dev) {
      for (const b of Object.keys(this.packs)) if (this.packs[b].dev === dev) Object.assign(this.packs[b], { dev: null, last: Date.now() });
      this.keep();
    }
    /** Their phone has Mix Tag open right now. */
    here(dev) {
      const p = Object.values(this.packs).find((x) => x.dev === dev);
      if (p) (p.last = Date.now()), delete p.away;
    }
    /** The phone said it's being locked or put in a pocket. That's not the same as dropping off the Wi-Fi. */
    away(dev) {
      const p = Object.values(this.packs).find((x) => x.dev === dev);
      if (p) p.away = true;
    }
    /** For the booth: how the phone on this pack is doing. A phone checks in every 2 seconds, or 10 when it's dimmed. */
    phone(bus, now = Date.now()) {
      const p = this.packs[bus];
      if (!p) return '';
      return !p.dev ? 'out' : p.away ? 'away' : now - Math.max(p.last || 0, p.at || 0) > 25000 ? 'lost' : 'on';
    }
    /** Somebody walked out without tapping Done. Nobody's phone has been on that pack for hours, so let it go. Nothing on the board moves. */
    sweep(now = Date.now()) {
      let any = false;
      for (const [b, p] of Object.entries(this.packs)) {
        if (now - Math.max(p.last || 0, p.at || 0) < 3 * 3600e3 || this.busyPacks.has(+b) || Object.values(this.watch).some((w) => w.bus === +b)) continue;
        delete this.packs[b];
        any = true;
      }
      if (any) this.keep();
      return any;
    }
    /** They're finished and the pack is going back, so it's open for the next person. */
    release(dev) {
      for (const b of Object.keys(this.packs)) if (this.packs[b].dev === dev) delete this.packs[b];
      this.keep();
    }
    leaveAll() {
      for (const p of Object.values(this.packs)) p.dev = null;
    }
    free(bus) {
      delete this.packs[bus];
      this.keep();
    }
    freeAll() {
      this.packs = {};
      this.keep();
    }
    /** One lock per person, so it holds on their phone and at the booth alike. Sliders still move. */
    lock(dev, on) {
      const p = this.someone(this.need(dev));
      if (on) p.lock = true;
      else delete p.lock;
      this.io.save(this.people);
    }
    /** Their phone waits for a one-second hold before a slider moves. Saved per person, like the mute lock. */
    grip(dev, on) {
      const p = this.someone(this.need(dev));
      if (on) p.grip = true;
      else delete p.grip;
      this.io.save(this.people);
    }
    help(dev, on) {
      const h = this.need(dev);
      this.someone(h);
      if (on) this.pk(h.bus).help = Date.now();
      else delete this.pk(h.bus).help;
    }
    /** 1 to 12, the board's own colors. A person's pick wins, then their pick for the whole group, then the board. */
    colorOf(who, id, ch, group) {
      const mine = (this.people[who.toLowerCase()] || {}).col || {};
      if (id === 'vol') return mine.vol || 0;
      const key = (c) => 'ch:' + norm(this.board.ch[c].name);
      if (/^ch:/.test(id)) return mine[key(ch[0])] || mine[group] || this.board.ch[ch[0]].col || 1;
      const n = {};
      for (const c of ch) n[this.board.ch[c].col || 1] = (n[this.board.ch[c].col || 1] || 0) + 1;
      return mine[id] || +Object.keys(n).sort((a, b) => n[b] - n[a])[0];
    }
    color(dev, id, col) {
      const h = this.need(dev);
      col = Math.round(+col);
      if (!(col >= 0 && col <= 12)) throw new Error('Pick a color.');
      const gs = this.shown(h.bus, h.mic);
      const c = +String(id).slice(3);
      if (id !== 'vol' && !gs.some((g) => (/^ch:/.test(id) ? g.ch.includes(c) : g.id === id))) throw new Error('That isn’t in your mix.');
      const p = this.someone(h);
      p.col = p.col || {};
      const key = /^ch:/.test(id) ? 'ch:' + norm(this.board.ch[c].name) : id;
      if (col) p.col[key] = col;
      else delete p.col[key];
      this.io.save(this.people);
    }
    need(dev) {
      const h = this.hold(dev);
      if (!h) throw new Error('You’re not on that pack anymore. Pick your name and pack.');
      return h;
    }
    view(dev) {
      const h = this.hold(dev);
      if (!h) return null;
      if (!this.board.bus[h.bus] || !this.pk(h.bus).off) throw new Error('One second. The sound booth is starting up.');
      const p = this.people[h.who.toLowerCase()] || {};
      const kind = kindOf(this.board.bus[h.bus].name);
      return {
        who: h.who, bus: h.bus, pack: norm(this.board.bus[h.bus].name), mic: h.mic, singer: groupOf(this.board.bus[h.bus].name) === 'singers',
        logo: this.logo || '', seen: Object.values(this.watch).some((w) => h.who && w.bus === h.bus && w.who === h.who), lock: !!p.lock, grip: !!p.grip, pin: !!p.pin, saved: (earsOf(p)[kind] || {}).when || 0, kind: EARS[kind], kid: kind, ears: Object.entries(earsOf(p)).map(([k, e]) => ({ id: k, name: EARS[k], when: e.when, here: k === kind })), undo: !!h.before, over: !!h.start, starter: !!this.starters[kind], help: !!h.help, busy: this.busyPacks.has(h.bus), vol: r1(this.board.bus[h.bus].fdr), volCol: this.colorOf(h.who, 'vol'),
        groups: this.shown(h.bus, h.mic).map((g) => ({ id: g.id, label: this.called(g), ...(g.mine ? { mine: true } : {}), by: g.id === 'me' || g.mine ? '' : this.crew(g, h.bus), col: this.colorOf(h.who, g.id, g.ch), lvl: this.top(g.ch, h.bus), mute: g.ch.every((c) => !this.on(c, h.bus)), ch: g.ch.map((c) => ({ ch: c, name: this.chName(c, g), ...this.tag(c, h.bus), col: this.colorOf(h.who, 'ch:' + c, [c], g.id), lvl: this.lvl(c, h.bus), mute: !this.on(c, h.bus) })) })),
      };
    }
    put(bus, ch, lvl) {
      const s = this.board.ch[ch].send[bus];
      lvl = clampLvl(lvl);
      if (lvl !== s.lvl) {
        s.lvl = lvl;
        this.io.write(sendPath(ch, bus, 'lvl'), lvl);
      }
    }
    /** The loudest one that isn't muted, or the loudest of all if they all are. */
    top(list, bus) {
      const on = list.filter((c) => this.on(c, bus));
      return Math.max(...(on.length ? on : list).map((c) => this.lvl(c, bus)));
    }
    putVol(bus, v) {
      const b = this.board.bus[bus];
      v = clampLvl(v);
      if (v === b.fdr) return;
      b.fdr = v;
      this.io.write(`/bus/${bus}/fdr`, v);
    }
    whose(gs, id, h) {
      return gs.find((g) => g.id === id) || (this.shown(h.bus, h.mic).some((g) => g.mine && g.id === id) ? gs.find((g) => g.id === 'me') : undefined);
    }
    /** Move one fader. id is a group, "vol", or "ch:12" for one channel. */
    set(dev, id, lvl) {
      const h = this.need(dev);
      lvl = Number(lvl);
      if (!Number.isFinite(lvl)) throw new Error('Bad level.');
      if (this.busyPacks.has(h.bus)) return;
      lvl = Math.min(TOP, lvl);
      if (id === 'vol') return this.putVol(h.bus, lvl);
      const gs = this.groups(h.bus, h.mic);
      const off = this.pk(h.bus).off;
      if (/^ch:/.test(id)) {
        const c = +id.slice(3);
        const g = gs.find((g) => g.ch.includes(c));
        if (!g) throw new Error('That isn’t in your mix.');
        this.put(h.bus, c, lvl);
        Object.assign(off, Object.fromEntries(Object.entries(this.balance(h.bus, h.mic)).filter(([k]) => g.ch.includes(+k))));
        return;
      }
      const g = this.whose(gs, id, h);
      if (!g) throw new Error('That isn’t in your mix.');
      if (g.ch.every((c) => off[c] <= -90)) g.ch.forEach((c) => (off[c] = 0));
      for (const c of g.ch) this.put(h.bus, c, lvl <= FLOOR || off[c] <= -90 ? OFF : lvl + off[c]);
    }
    /** Mute or unmute in this person's ears only. The fader stays where it was. */
    mute(dev, id, off) {
      const h = this.need(dev);
      if ((this.people[h.who.toLowerCase()] || {}).lock) throw new Error('The mutes are locked. Tap the top corner to unlock them.');
      if (this.busyPacks.has(h.bus)) return;
      const gs = this.groups(h.bus, h.mic);
      const was = (this.pk(h.bus).was = this.pk(h.bus).was || {});
      if (/^ch:/.test(id)) {
        const c = +id.slice(3);
        const g = gs.find((g) => g.ch.includes(c));
        if (!g) throw new Error('That isn’t in your mix.');
        delete was[g.id];
        return this.putOn(h.bus, c, !off);
      }
      const g = this.whose(gs, id, h);
      if (!g) throw new Error('That isn’t in your mix.');
      id = g.id;
      if (off) {
        was[id] = g.ch.filter((c) => this.on(c, h.bus));
        g.ch.forEach((c) => this.putOn(h.bus, c, false));
      } else {
        // bring back what was on before, so a kick somebody muted by itself stays muted
        const list = was[id] && was[id].length ? was[id] : g.ch;
        list.forEach((c) => this.putOn(h.bus, c, true));
        delete was[id];
      }
    }
    /** What this pack sounds like right now, written so it fits any other pack and mic. */
    capture(bus, mic) {
      const m = { vol: this.board.bus[bus].fdr, ch: {}, who: {} };
      for (const g of this.groups(bus, mic)) {
        const L = g.ch.map((c) => this.lvl(c, bus));
        const live = g.ch.some((c) => this.on(c, bus));
        if (g.id === 'me') Object.assign(m, { me: this.top(g.ch, bus), meOn: live });
        if (g.id === 'singers') {
          const up = L.filter((x) => x > FLOOR);
          m.singers = up.length ? r1(up.reduce((a, b) => a + b, 0) / up.length) : OFF;
          m.singersOn = live;
        }
        if (g.id !== 'me' || g.ch.length > 1) g.ch.forEach((c) => (m.ch[norm(this.board.ch[c].name)] = { lvl: this.lvl(c, bus), on: this.on(c, bus), pan: this.board.ch[c].send[bus].pan }));
        if (g.id === 'singers')
          for (const c of g.ch) {
            const w = this.singerOn(c, bus).toLowerCase();
            if (w) (m.who[w] = { lvl: this.lvl(c, bus), on: this.on(c, bus) }), (m.ch[norm(this.board.ch[c].name)].who = w);
          }
      }
      m.mic = this.mine(bus, mic).map((c) => norm(this.board.ch[c].name)).join('|');
      return m;
    }
    save(dev) {
      const h = this.need(dev);
      if (this.busyPacks.has(h.bus)) throw new Error('Still loading. Try again in a second.');
      const p = this.someone(h);
      const ears = earsOf(p);
      const kind = kindOf(this.board.bus[h.bus].name);
      const was = ears[kind];
      const mix = this.capture(h.bus, h.mic);
      mix.who = { ...((was && was.mix.who) || {}), ...mix.who }; // singers who aren't here today keep their spot
      ears[kind] = { mix, when: Date.now(), old: was ? [{ mix: was.mix, when: was.when }, ...(was.old || [])].slice(0, 5) : [] };
      this.io.save(this.people);
      return this.view(dev);
    }
    /** Levels a saved mix gives on this pack and mic. */
    fit(m, bus, mic) {
      const out = {};
      const who = m.who || {};
      const here = new Set(Object.values(this.packs).filter((p) => Date.now() - p.at < 12 * 3600e3).map((p) => p.who.toLowerCase()));
      const sameMic = m.mic === this.mine(bus, mic).map((c) => norm(this.board.ch[c].name)).join('|');
      for (const g of this.groups(bus, mic)) {
        if (g.id === 'me' && g.ch.length > 1 && m.meTop != null) {
          const at = (c) => m.ch[norm(this.board.ch[c].name)];
          const live = g.ch.filter((c) => at(c) && at(c).on !== false && at(c).lvl > FLOOR);
          const up = m.meTop - Math.max(...live.map((c) => at(c).lvl));
          for (const c of g.ch) out[c] = !live.length ? { lvl: m.meTop, on: true } : live.includes(c) ? { lvl: r1(at(c).lvl + up), on: true } : { lvl: OFF, on: false };
          continue;
        }
        for (const c of g.ch) {
          const s = m.ch[norm(this.board.ch[c].name)];
          if (g.id === 'me') out[c] = g.ch.length > 1 && s ? { lvl: s.lvl, on: s.on } : { lvl: m.me, on: m.meOn };
          else if (g.id === 'singers') {
            // singers move around, so it goes by the person. Nobody known on that mic: how it was, if that still makes sense, or one even level.
            const w = this.singerOn(c, bus).toLowerCase();
            const known = w && Object.prototype.hasOwnProperty.call(who, w) ? who[w] : null;
            const moved = s && s.who && (w ? w !== s.who : here.has(s.who));
            if (known) out[c] = { lvl: known.lvl, on: known.on };
            else if (sameMic && s && !moved) out[c] = s;
            else out[c] = { lvl: m.singers == null ? OFF : m.singers, on: m.singersOn };
          }
          else if (s) out[c] = s;
        }
      }
      return out;
    }
    /** Turn-downs happen at once. Turn-ups ease in over about a second and a half, so nothing jumps in somebody's ears. */
    async ease(h, to, vol, wait) {
      const b = h.bus;
      this.busyPacks.add(b);
      try {
        const ups = [];
        for (const [c, t] of Object.entries(to)) {
          const s = this.board.ch[c].send[b];
          if (t.pan != null && !this.mono && t.pan !== s.pan) {
            s.pan = t.pan;
            this.io.write(sendPath(c, b, 'pan'), t.pan);
          }
          if (t.on === false) {
            this.putOn(b, c, false);
            this.put(b, c, t.lvl);
            continue;
          }
          // one that was muted starts from the bottom, not from wherever its fader was left
          const from = this.on(c, b) ? this.lvl(c, b) : FLOOR;
          if (!this.on(c, b)) {
            this.put(b, c, OFF);
            this.putOn(b, c, true);
          }
          if (t.lvl <= from) this.put(b, c, t.lvl);
          else {
            ups.push([(x) => this.put(b, c, x), Math.max(from, FLOOR), t.lvl]);
          }
        }
        const v = this.board.bus[b].fdr;
        if (vol <= v) this.putVol(b, vol);
        else ups.push([(x) => this.putVol(b, x), Math.max(v, FLOOR), vol]);
        for (let i = 1; i <= 8 && ups.length; i++) {
          await wait(180);
          for (const [f, a, z] of ups) f(a + ((z - a) * i) / 8);
        }
        const now = this.pk(b);
        if (now) now.off = this.balance(b, now.mic);
      } finally {
        this.busyPacks.delete(b);
      }
    }
    async load(dev, wait, kind) {
      const h = this.need(dev);
      const p = kind === 'starter' && !h.who ? {} : this.someone(h);
      const ears = earsOf(p);
      kind = kind || kindOf(this.board.bus[h.bus].name);
      const own = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null);
      const e = kind === 'starter' ? own(this.starters, kindOf(this.board.bus[h.bus].name)) : own(ears, kind);
      if (!e) throw new Error(kind === 'starter' ? 'There’s no starter mix for this pack yet.' : 'You haven’t saved that one yet.');
      if (this.busyPacks.has(h.bus)) return this.view(dev);
      this.pk(h.bus).zeroed = true;
      const all = Object.keys(this.board.ch).map(Number);
      this.pk(h.bus).was = {};
      this.pk(h.bus).before = { vol: this.board.bus[h.bus].fdr, ch: Object.fromEntries(all.map((c) => [c, { lvl: this.lvl(c, h.bus), on: this.on(c, h.bus), pan: this.board.ch[c].send[h.bus].pan }])) };
      await this.ease(h, this.fit(e.mix, h.bus, h.mic), e.mix.vol, wait);
      const now = this.pk(h.bus);
      if (now && now.who === h.who && kind !== 'starter') {
        const g = this.groups(h.bus, h.mic).find((x) => x.id === 'singers');
        now.got = Object.fromEntries((g ? g.ch : []).map((c) => [c, [this.lvl(c, h.bus), this.on(c, h.bus)]]));
        this.keep();
        await this.follow(wait); // somebody may have signed in while it was coming up
      }
      return this.view(dev);
    }
    snap(bus) {
      return { vol: this.board.bus[bus].fdr, ch: Object.fromEntries(Object.keys(this.board.ch).map((c) => [c, { lvl: this.lvl(c, bus), on: this.on(c, bus), pan: this.board.ch[c].send[bus].pan }])) };
    }
    /** Starting out on a pack: My volume goes to 0, sounding the same or softer, never louder. Only the first time, so a break doesn't undo what they set. */
    zero(dev) {
      const h = this.need(dev);
      const p = this.pk(h.bus);
      if (p.zeroed || this.busyPacks.has(h.bus)) return this.view(dev);
      p.zeroed = true;
      const v = this.board.bus[h.bus].fdr;
      if (v > 0) this.putVol(h.bus, 0);
      else if (v < 0 && v > -90) {
        for (const c of Object.keys(this.board.ch)) if (this.lvl(c, h.bus) > -90) this.put(h.bus, c, this.lvl(c, h.bus) + v);
        this.putVol(h.bus, 0);
        p.off = this.balance(h.bus, h.mic);
      }
      p.start = this.snap(h.bus);
      this.keep();
      return this.view(dev);
    }
    /** Everything back to how this pack was when they picked it up. */
    async reset(dev, wait) {
      const h = this.need(dev);
      const w = this.pk(h.bus).start;
      if (!w || this.busyPacks.has(h.bus)) return this.view(dev);
      this.pk(h.bus).was = {};
      this.pk(h.bus).before = this.snap(h.bus);
      delete this.pk(h.bus).got;
      await this.ease(h, w.ch, w.vol, wait);
      return this.view(dev);
    }
    /** Undo the last load on this pack. */
    async back(dev, wait) {
      const h = this.need(dev);
      const w = this.pk(h.bus).before;
      if (!w || this.busyPacks.has(h.bus)) return this.view(dev);
      delete this.pk(h.bus).before;
      delete this.pk(h.bus).got;
      await this.ease(h, w.ch, w.vol, wait);
      return this.view(dev);
    }
    /** First name, plus a last initial when there are two of them. */
    short(n) {
      const [f, ...r] = n.split(' ');
      return r.length && Object.values(this.people).filter((p) => p.name.split(' ')[0].toLowerCase() === f.toLowerCase()).length > 1 ? `${f} ${r[r.length - 1][0]}` : f;
    }
    /** Which singer is on this mic today. A name left over from last week doesn't count. */
    singerOn(c, notBus) {
      let hit = null;
      for (const [b, p] of Object.entries(this.packs))
        if (+b !== +notBus && Date.now() - p.at < 12 * 3600e3 && this.board.bus[b] && groupOf(this.board.bus[b].name) === 'singers' && this.mine(b, p.mic)[0] === +c && (!hit || p.at > hit.at)) hit = p;
      return hit ? hit.who : '';
    }
    /** A board that plays its tracks off an iPod calls them that. Everybody else's say Tracks. */
    called(g) {
      return (g.id !== 'me' && this.labels[g.id]) || this.plainName(g);
    }
    plainName(g) {
      if (g.id !== 'tracks') return g.label;
      const L = g.ch.map((c) => norm(this.board.ch[c].name)).filter((n) => !/^USB\b/.test(n));
      return L.some((n) => /IPOD/.test(n)) ? 'iPod' : L.length && L.every((n) => /^COMPUTER\b/.test(n)) ? 'Computer' : g.label;
    }
    /** One channel on a slider somebody named goes by that name too. The USB returns don't count. */
    chName(c, g) {
      const real = g.ch.filter((x) => !/^USB\b/.test(norm(this.board.ch[x].name)));
      return g.id !== 'me' && g.id !== 'singers' && this.labels[g.id] && real.length === 1 && real[0] === +c ? this.labels[g.id] : nice(this.board.ch[c].name);
    }
    /** Every slider this board has, for Admin. */
    sliders() {
      const all = Object.keys(this.board.ch).map(Number);
      return GROUPS.map(([id, label]) => ({ id, label, ch: all.filter((c) => groupOf(this.board.ch[c].name) === id) })).filter((g) => g.ch.length).map((g) => ({ id: g.id, plain: this.plainName(g), name: this.called(g) }));
    }
    /** Who's on this channel today, singer or band. one: it's just their channel, so the slider can go by their name.
     *  A drummer has a whole kit, so those keep saying Kick and Snare with the name under it. Two people it could be: nobody. */
    playing(c, notBus) {
      const g = groupOf(this.board.ch[c].name);
      if (g === 'singers') {
        const who = this.singerOn(c, notBus);
        return { who, one: !!who };
      }
      // TB DRUMS is the drummer's talkback, when there's just one of them
      const tb = g === 'talk' ? norm(this.board.ch[c].name).replace(/^TB\b|TALK(BACK)?/g, '').trim() : '';
      const hits = new Map();
      for (const [b, p] of Object.entries(this.packs)) {
        const bus = this.board.bus[b];
        if (+b === +notBus || Date.now() - p.at >= 12 * 3600e3 || !bus) continue;
        const kind = groupOf(bus.name);
        if (kind === 'singers' || kind === 'pastor') continue;
        if (tb) {
          if (norm(bus.name) === tb || groupOf(tb) === kind) hits.set(p.who, false);
          continue;
        }
        const m = this.mine(b, p.mic);
        if (m.includes(+c)) hits.set(p.who, m.length === 1);
      }
      if (hits.size !== 1) return { who: '', one: false };
      const [who, one] = [...hits][0];
      return { who, one };
    }
    tag(c, bus) {
      const x = this.playing(c, bus);
      return x.who ? { [x.one ? 'who' : 'by']: this.short(x.who) } : {};
    }
    /** The names under a whole group, like Keys. Singers and talkbacks have too many to be any help. */
    crew(g, bus) {
      if (g.id === 'singers' || g.id === 'talk') return '';
      const L = [...new Set(g.ch.map((c) => this.playing(c, bus).who).filter(Boolean))].map((n) => this.short(n));
      return L.length > 2 ? '' : L.join(', ');
    }
    /** Everybody who loaded a mix gets each singer where they like them, even when that singer signs in later or trades mics.
     *  A slider the person has moved by hand since then is left alone. */
    async follow(wait) {
      await Promise.all(
        Object.entries(this.packs).map(async ([b, p]) => {
          const e = p.got && (earsOf(this.people[p.who.toLowerCase()] || {}) || {})[kindOf((this.board.bus[b] || {}).name)];
          if (!e || this.busyPacks.has(+b)) return;
          const g = this.groups(b, p.mic).find((x) => x.id === 'singers');
          const to = this.fit(e.mix, b, p.mic);
          const go = [];
          for (const c of g ? g.ch : []) {
            if (!this.singerOn(c, b)) continue; // nobody signed in on that mic (their pack may have just let go): leave it be
            const t = to[c];
            const at = p.got[c];
            if (!t || !at || Math.abs(at[0] - this.lvl(c, b)) > 0.3 || at[1] !== this.on(c, b)) continue;
            const on = t.on !== false;
            const lvl = clampLvl(t.lvl);
            if (Math.abs(lvl - at[0]) <= 0.3 && on === at[1]) continue;
            p.got[c] = [lvl, on];
            go.push({ c, on, lvl, from: at[1] ? Math.max(at[0], FLOOR) : FLOOR, last: at[0] });
          }
          if (!go.length) return;
          for (const x of go) {
            if (!x.on) this.putOn(b, x.c, false);
            if (!x.on || x.lvl <= x.from) this.put(b, x.c, x.lvl), (x.done = true);
            else if (!this.on(x.c, b)) this.put(b, x.c, OFF), this.putOn(b, x.c, true);
            x.last = this.lvl(x.c, b);
          }
          for (let i = 1; i <= 8 && go.some((x) => !x.done); i++) {
            await wait(180);
            if (this.packs[b] !== p) return;
            for (const x of go) {
              if (x.done) continue;
              if (this.lvl(x.c, b) !== x.last) x.done = true; // they grabbed it
              else this.put(b, x.c, x.from + ((x.lvl - x.from) * i) / 8), (x.last = this.lvl(x.c, b));
            }
          }
          Object.assign(p.off || {}, Object.fromEntries(Object.entries(this.balance(b, p.mic)).filter(([k]) => g.ch.includes(+k))));
          this.keep();
        })
      );
    }
    /** Fresh numbers read from the board (somebody moved something there). */
    learn(values) {
      for (const [p, v] of Object.entries(values)) {
        const k = p.split('/');
        if (k[1] === 'aux') (k[1] = 'ch'), (k[2] = +k[2] + 40);
        if (this.busyPacks.has(+(k[1] === 'bus' ? k[2] : k[4]))) continue;
        if (k[1] === 'bus' && this.board.bus[k[2]]) this.board.bus[k[2]].fdr = r1(v);
        else if (k[1] === 'ch' && this.board.ch[k[2]] && this.board.ch[k[2]].send[k[4]]) this.board.ch[k[2]].send[k[4]][k[5]] = k[5] === 'on' ? +v : r1(v);
      }
    }
    /** Fix a name. Their mix, colors and pack come along. */
    rename(from, to) {
      const a = String(from).toLowerCase();
      to = cleanName(to);
      const b = to.toLowerCase();
      if (!this.people[a]) throw new Error('I can’t find that name anymore.');
      if (!to) throw new Error('Type the new name first.');
      if (a !== b && this.people[b]) throw new Error(`There’s already a ${this.people[b].name} on the list.`);
      const p = this.people[a];
      delete this.people[a];
      p.name = to;
      this.people[b] = p;
      for (const x of [...Object.values(this.packs), ...Object.values(this.watch)]) if (x.who.toLowerCase() === a) x.who = to;
      // and where everybody else likes them
      if (a !== b)
        for (const q of Object.values(this.people))
          for (const e of Object.values(earsOf(q))) {
            const w = e.mix.who;
            if (w && Object.prototype.hasOwnProperty.call(w, a)) (w[b] = w[a]), delete w[a];
            for (const s of Object.values(e.mix.ch)) if (s.who === a) s.who = b;
          }
      this.keep();
      this.io.save(this.people);
      return to;
    }
    remove(name) {
      const key = String(name).toLowerCase();
      if (!this.people[key]) return;
      for (const b of Object.keys(this.packs)) if (this.packs[b].who.toLowerCase() === key) delete this.packs[b];
      this.keep();
      delete this.people[key];
      this.io.save(this.people);
    }
  }
  const fromDemo = (d) => ({
    bus: JSON.parse(JSON.stringify(d.bus)),
    ch: Object.fromEntries(Object.entries(d.ch).map(([n, c]) => [n, { name: c.name, col: c.col, send: Object.fromEntries(Object.entries(c.send).map(([b, s]) => [b, { on: s[0], lvl: s[1], pan: s[2] }])) }])),
  });
  const api = { Room, earsOf, norm, groupOf, fromDemo, sendPath, nice, OFF, FLOOR, TOP, cleanName };
  if (typeof module !== 'undefined') module.exports = api;
  else root.MixTag = api;
})(typeof self !== 'undefined' ? self : this);
