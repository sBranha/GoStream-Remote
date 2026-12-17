/*
 * Follow a person (1.8.22, 1.8.24): the camera keeps one person in shot, the way a camera operator would.
 *
 * Adapted from Churchfront Video's auto tracking (Apache-2.0, Churchfront LLC,
 * https://github.com/Churchfront/churchfront-video): its way of keeping hold of one person (IdentityMatch,
 * learn) and of moving the camera (steer: their real speed plus a gentle pull to the mark, eased, with a dead
 * zone, lead room and an edge alarm). Churchfront finds people with Apple's Vision on a Mac; here the booth
 * computer finds them with a small AI person detector (persons-worker.js), so it works on Windows too.
 *
 *  GSRPersonFollow.update(frame) takes what the booth found in one picture:
 *   { people: [{ x, y, w, h (0..1 of the picture), look }], cam: { dx, dy, dt, sure } (how the room moved), W, H, t }
 *  and returns what to send to the camera: { pan, tilt (-1|0|1), ps, ts (VISCA speeds) } plus how it's going.
 *
 * Keeping hold of the person (never bouncing to someone else):
 *  - It keeps a few pictures of what the picked person looks like (the first ones for good), and only learns
 *    new ones when it's certain: their look confirmed it, or they've been the only person near for a second.
 *  - Each new picture, it takes the person who is where they should be AND looks like them. When two people
 *    could be them (crossing, standing together) it takes the one who clearly looks more like them; if that
 *    isn't clear, it holds the shot rather than guess.
 *  - When it loses them it waits for THEM: whoever walks into the gap has to look like them to be taken.
 *
 * Plain JavaScript, no libraries. Exported on window and for Node tests.
 */
(function (root) {
  'use strict';

  // ---------- what someone looks like ----------
  function b64bytes(s) {
    if (typeof atob === 'function') {
      const t = atob(s), b = new Uint8Array(t.length);
      for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i);
      return b;
    }
    return new Uint8Array(Buffer.from(s, 'base64'));
  }
  /** A person as the booth sent them: fingerprint and colours unpacked */
  function unpackPerson(p) {
    const o = { x: p.x, y: p.y, w: p.w, h: p.h, score: p.s };
    if (p.f) {
      const b = b64bytes(p.f), v = new Float32Array(b.length);
      let s = 0;
      for (let i = 0; i < b.length; i++) { v[i] = b[i]; s += b[i] * b[i]; }
      s = Math.sqrt(s) || 1;
      for (let i = 0; i < b.length; i++) v[i] /= s;
      o.print = v;
    }
    if (p.c) {
      const b = b64bytes(p.c), v = new Float32Array(64);
      for (let i = 0; i < 64; i++) v[i] = b[i] / 255;
      o.colours = v;
    }
    return o;
  }
  /**
   * How different two looks are: near 0 the same person, about 1 someone else.
   * Measured on people walking past a camera: the same person from picture to picture scores about 0.1 to 0.35,
   * two different people 0.5 to 1.2.
   */
  function lookDistance(a, b) {
    if (!a || !b) return null;
    let d = 0, n = 0;
    // clothes colours tell people apart best; the fingerprint adds build and texture
    if (a.print && b.print) {
      let s = 0;
      for (let i = 0; i < a.print.length; i++) s += a.print[i] * b.print[i];
      d += (1 - s) * 2.2 * 0.4;
      n += 0.4;
    }
    if (a.colours && b.colours) {
      let s = 0;
      for (let i = 0; i < 64; i++) s += Math.sqrt(a.colours[i] * b.colours[i]);
      d += (1 - s / 2) * 2.5 * 0.6;
      n += 0.6;
    }
    return n ? d / n : null;
  }
  function galleryDistance(p, gallery) {
    let best = null;
    for (const g of gallery) {
      const d = lookDistance(p, g);
      if (d != null && (best == null || d < best)) best = d;
    }
    return best;
  }

  const HARD_MAX = 0.55; // look distance: never anyone less like them than this
  const ANCHOR_MAX = 0.6; // look distance from how they looked when picked
  const SURE_PERSON = 0.45; // the finder's own score: below this it might not be a person at all

  // ---------- which one is them (Churchfront's IdentityMatch, a little stricter about guessing) ----------
  function limitOf(model) {
    if (model.own == null) return null;
    // Stricter than Churchfront's (0.45 / 0.6): taking the wrong person is worse than holding the shot a moment
    if (model.others != null && model.others > model.own) return Math.min(0.55, Math.max(0.35, model.own + (model.others - model.own) * 0.5));
    return Math.min(0.55, Math.max(0.4, model.own * 2.5));
  }
  /**
   * people: [{ position (how far from where they should be, picture heights), appearance (look distance or null), size (change in height, 0 = same) }]
   * reach: how far they could be by now; gone: seconds since last seen for certain.
   * Returns { take: index, sure } or { wait: true }.
   */
  function choose(people, reach, gone, model) {
    const continuous = gone < 0.7;
    const limit = limitOf(model) ?? 0.45;
    // back after a gap: they have to look clearly like them, not just near enough
    const backLimit = continuous ? limit : Math.min(limit, (model.own ?? 0.15) * 1.8 + 0.05);
    // 1.8.24: one fixed ceiling. Anything that looks less like them than this is never them, however near
    // (1.8.23 allowed up to 0.8 and took a Christmas tree)
    const hardMax = HARD_MAX;
    const near = people.map((p, i) => i).filter((i) => {
      const q = people[i];
      if (q.position >= reach) return false;
      // still has to look like the person as they were when picked (the learned look can't drift onto something else)
      if (q.anchor != null && q.anchor > ANCHOR_MAX) return false;
      // something the finder isn't sure is a person (a tree, a statue, a coat on a chair) only counts if it clearly looks like them
      if (q.score != null && q.score < SURE_PERSON && (q.appearance == null || q.appearance > Math.min(limit, (model.own ?? 0.15) * 2 + 0.1))) return false;
      // a moment ago they were this tall: someone suddenly much taller or shorter is someone else (or two people
      // merged into one box)
      if (continuous && q.size != null && q.size > 0.4) return false;
      // someone who clearly doesn't look like them is never them, however near
      if (q.appearance != null && q.appearance > hardMax) return false;
      return true;
    });
    if (!near.length) return { wait: true };
    const byPos = [...near].sort((a, b) => people[a].position - people[b].position);
    const nearest = byPos[0];
    const known = near.filter((i) => people[i].appearance != null).sort((a, b) => people[a].appearance - people[b].appearance);
    if (!known.length) {
      // nothing to tell them apart by (too small to see): only the one person right where they should be
      return continuous && near.length === 1 && (people[nearest].score == null || people[nearest].score >= SURE_PERSON) ? { take: nearest, sure: false } : { wait: true };
    }
    const best = known[0], bd = people[best].appearance;
    if (near.length === 1) {
      if (bd <= backLimit) return { take: best, sure: bd <= limit };
      return continuous && bd <= Math.min(hardMax, limit * 1.3) ? { take: best, sure: false } : { wait: true };
    }
    // Two or more people where they should be (crossing, standing together). Take the one who clearly looks
    // most like them. Churchfront takes the nearest when that isn't clear; that is where a camera bounces to
    // someone else, so here it holds the shot until they separate, unless the nearest is the best look and
    // well apart from the rest.
    const next = known.length > 1 ? people[known[1]].appearance : null;
    const clear = (next == null ? false : bd < next * 0.8) && bd <= backLimit;
    if (clear) return { take: best, sure: true };
    if (continuous && best === nearest && bd <= Math.min(hardMax, limit * 1.3)) {
      const apart = byPos.slice(1).every((i) => people[i].position > people[nearest].position * 2.5 + 0.04);
      if (apart) return { take: nearest, sure: false };
    }
    return { wait: true };
  }

  // ---------- moving the camera ----------
  /** About how fast a PTZOptics camera turns at each VISCA speed (degrees a second). Only the shape matters:
      how far that turns the picture is measured while following (the zoom changes it). */
  function speedDeg(level) {
    return 0.35 * Math.pow(1.25, level - 1);
  }
  function easeRate(prev, want, dt, urgent, k) {
    const slowing = Math.abs(want) < Math.abs(prev) || want * prev < 0;
    const limit = (slowing || urgent ? 3.0 : 1.5) * Math.max(1, k) * dt;
    const step = Math.min(limit, Math.max(Math.abs(want - prev) * (slowing ? 0.5 : 0.35), 0.005));
    return prev + Math.max(-step, Math.min(step, want - prev));
  }
  function walkWeight(w, moving, dt, rise, fall = 0.6) {
    const dir = w > 0 ? 1 : w < 0 ? -1 : 0;
    if (moving !== 0 && (dir === 0 || dir === moving)) return Math.max(-1, Math.min(1, w + (moving * dt) / rise));
    const faded = w - (dir * dt) / fall;
    return dir > 0 ? Math.max(0, faded) : Math.min(0, faded);
  }
  /** How close their body is to the side of the picture they're heading for: 0 fine .. 1 touching it */
  function edgeUrgency(core, eyeX, right) {
    const tight = core.w > 0.5;
    const edge = tight ? (right ? eyeX : 1 - eyeX) : right ? core.x + core.w : 1 - core.x;
    const room = 1 - edge;
    return Math.max(0, Math.min(1, (0.1 - room) / 0.08));
  }

  const SPEEDS = { gentle: 0.6, normal: 1, fast: 1.6 };

  class GSRPersonFollow {
    constructor(opts = {}) {
      this.speed = SPEEDS[opts.speed] || 1;
      this.tilt = opts.tilt !== false;
      this.min = Math.max(1, Math.min(12, opts.min || 1)); // slowest speed that moves this camera
      // How far the picture turns per degree a second (learned while following). Church cameras are usually
      // zoomed in on the stage, so it starts by assuming a narrow 12° view: slow at first, never a swing.
      // (1.8.22 assumed a wide 55° view and turned zoomed-in cameras several times too fast.)
      const ok = (g, lo, hi) => (g && g >= lo && g <= hi ? g : null);
      this.gainX = ok(opts.gainX, 1 / 90, 1 / 2) || 1 / 12;
      this.gainY = ok(opts.gainY, 1 / 60, 1 / 1.5) || 1 / 7;
      // the fastest it may ever turn, as the older follower: gentle 6, normal 10, fast 16
      this.topPan = { gentle: 6, normal: 10, fast: 16 }[opts.speed] || 10;
      this.topTilt = { gentle: 5, normal: 8, fast: 12 }[opts.speed] || 8;
      this.target = null;
      this.gallery = []; this.anchors = 0; this.galleryAt = 0;
      this.own = null; this.others = null;
      this.aloneSince = null; this.lastSeen = 0;
      this.eye = null; this.lastEye = null;
      this.imgVX = 0; this.imgVY = 0; this.moveX = 0; this.moveY = 0; this.camVX = 0; this.camVY = 0;
      this.walkW = 0; this.walkSpeed = 0; this.walkWY = 0; this.walkSpeedY = 0;
      this.lead = 0; this.panning = false; this.tilting = false;
      this.rx = 0; this.ry = 0; // camera speed asked for, picture widths / heights a second
      this.sent = { pan: 0, tilt: 0, ps: 0, ts: 0, since: 0 };
      this.markX = 0.5; this.eyeLine = 0.3;
      this.status = 'Waiting';
    }
    setSpeed(s) {
      this.speed = SPEEDS[s] || 1;
      this.topPan = { gentle: 6, normal: 10, fast: 16 }[s] || 10;
      this.topTilt = { gentle: 5, normal: 8, fast: 12 }[s] || 8;
    }

    /** Start on the person under a box or point (0..1 of the picture). Returns true if someone was there. */
    pick(frame, box) {
      const people = (frame.people || []).map((p) => (p.print || p.colours ? p : unpackPerson(p)));
      const px = box.x + box.w / 2, py = box.y + box.h / 2;
      let best = -1, score = -Infinity;
      people.forEach((p, i) => {
        // how much of the drawn box they fill, or how near they are to the tap
        const ix = Math.max(0, Math.min(p.x + p.w, box.x + box.w) - Math.max(p.x, box.x));
        const iy = Math.max(0, Math.min(p.y + p.h, box.y + box.h) - Math.max(p.y, box.y));
        const inside = px >= p.x && px <= p.x + p.w && py >= p.y && py <= p.y + p.h;
        const s = (box.w > 0.02 ? (ix * iy) / (p.w * p.h + box.w * box.h - ix * iy) : 0) + (inside ? 1 : 0) - Math.hypot(px - (p.x + p.w / 2), py - (p.y + p.h / 2));
        if (s > score) { score = s; best = i; }
      });
      if (best < 0) return false;
      const p = people[best];
      if (Math.hypot(px - (p.x + p.w / 2), py - (p.y + p.h / 2)) > 0.35 && !(px >= p.x && px <= p.x + p.w)) return false;
      const t = frame.t || Date.now();
      this.target = this._shape(p, frame);
      this.lastSeen = t;
      this.startedAt = t;
      this.eye = { x: this.target.eye.x, y: this.target.eye.y };
      // keep the operator's framing: where they stand across the picture is centred, the headroom kept as framed
      this.eyeLine = Math.max(0.15, Math.min(0.55, this.target.eye.y));
      if (p.print || p.colours) { this.gallery = [p]; this.anchors = 1; this.galleryAt = t; }
      this.status = 'Following';
      return true;
    }
    _shape(p, frame) {
      const asp = frame.W && frame.H ? frame.W / frame.H : 16 / 9;
      // head and torso only (arms out or up don't move it): the middle of the box, upper part
      const core = { x: p.x + p.w * 0.2, y: p.y, w: p.w * 0.6, h: p.h * 0.62 };
      return { p, core, eye: { x: p.x + p.w / 2, y: p.y + p.h * 0.1 }, c: { x: (core.x + core.w / 2) * asp, y: core.y + core.h / 2 }, size: Math.max(core.w * asp, core.h) };
    }

    /** One picture's worth of people. Returns the move for the camera and what happened. */
    update(frame) {
      const t = frame.t || Date.now();
      const dt = Math.min(0.4, Math.max(0.03, this._lastT ? (t - this._lastT) / 1000 : 0.1));
      this._lastT = t;
      // how the camera moved, from the pictures: the room shifting right = the camera turning left
      if (frame.cam && frame.cam.dt > 0 && (frame.cam.sure == null || frame.cam.sure > 0.08)) {
        const vx = -frame.cam.dx / frame.cam.dt, vy = frame.cam.dy / frame.cam.dt; // right / up, a second
        this.camVX += (vx - this.camVX) * 0.6; this.camVY += (vy - this.camVY) * 0.6;
        this._learnGain();
      }
      if (!this.target) return this._hold('Waiting');
      const people = (frame.people || []).map((p) => this._shape(p.print || p.colours ? p : unpackPerson(p), frame));
      const last = this.target;
      const gone = (t - this.lastSeen) / 1000;
      const asp = frame.W / frame.H || 16 / 9;
      // the camera turned since the last picture: everything in it, them included, moved with the room.
      // Measured from the pictures; when the room gives nothing to go on, worked out from the speed it was sent.
      let room = null;
      this.guessing = false;
      if (frame.cam && frame.cam.dt > 0 && (frame.cam.sure == null || frame.cam.sure > 0.08)) room = { dx: frame.cam.dx, dy: frame.cam.dy };
      else if (this.sent.pan || this.sent.tilt) {
        room = { dx: -this.sent.pan * speedDeg(this.sent.ps || 1) * this.gainX * dt, dy: this.sent.tilt ? this.sent.tilt * speedDeg(this.sent.ts || 1) * this.gainY * dt : 0 };
        this.camVX += (-room.dx / dt - this.camVX) * 0.6; this.camVY += (room.dy / dt - this.camVY) * 0.6;
        // only a guess (the view's width isn't known yet): good enough to find them, not to judge their speed
        this.guessing = true;
      }
      if (room) {
        last.c.x += room.dx * asp; last.c.y += room.dy;
        last.eye.x += room.dx; last.eye.y += room.dy;
        if (this.lastEye) { this.lastEye.x += room.dx; this.lastEye.y += room.dy; }
        if (this.eye) { this.eye.x += room.dx; this.eye.y += room.dy; }
      }
      // where they should be now: moved on by their own (real) movement
      const ahead = Math.min(gone, 0.5);
      const exp = { x: last.c.x + this.moveX * asp * ahead, y: last.c.y - this.moveY * ahead };
      // how far they could have got: a step or two from picture to picture, more the longer they've been out of sight
      const reach = Math.min(0.5, 0.05 + last.size * 0.25 + gone * 0.6);
      const cands = people.map((q) => ({
        position: Math.hypot(q.c.x - exp.x, q.c.y - exp.y),
        appearance: this.gallery.length ? galleryDistance(q.p, this.gallery) : null,
        anchor: this.anchors ? galleryDistance(q.p, this.gallery.slice(0, this.anchors)) : null,
        score: q.p.score,
        size: Math.abs(Math.log(q.p.h / last.p.h)),
      }));
      const ch = choose(cands, reach, gone, { own: this.own, others: this.others });
      this.match = null;
      if (ch.wait) {
        this.status = gone > 5 ? 'Lost them: holding the shot until they come back' : gone > 0.6 ? 'Lost them for a moment: holding the shot' : 'Not sure which one is them: holding';
        this.people = people.length;
        // a moment's gap: keep turning as they were walking (longer, easing off, if they were really walking,
        // so someone walking briskly isn't left to walk out of the shot); after it, hold still
        const coast = Math.abs(this.walkW) > 0.5 ? 1.5 : 0.6;
        if (gone > coast) return this._hold(this.status);
        this._fade = gone <= 0.6 ? 1 : Math.max(0, 1 - (gone - 0.6) / (coast - 0.6));
        return this._steer(null, dt, t);
      }
      const next = people[ch.take];
      this.match = cands[ch.take].appearance;
      if (gone > 0.7) this.found = true;
      this._learn(next, cands, ch.take, ch.sure, reach, gone, t);
      this.target = next;
      this.lastSeen = t;
      this.status = 'Following';
      return this._steer(next, dt, t);
    }

    _learn(next, cands, i, sure, reach, gone, t) {
      const alone = cands.filter((c) => c.position < reach * 1.5).length === 1;
      if (!alone) this.aloneSince = null;
      else if (this.aloneSince == null) this.aloneSince = t;
      const settled = gone < 0.7 && this.aloneSince != null && t - this.aloneSince > 1000;
      const d = cands[i].appearance;
      // 1.8.24: "alone for a second" alone isn't enough to learn from: what it took must also look like them
      // (otherwise a wrong take could teach it the wrong look)
      const okLook = d != null && d <= (limitOf({ own: this.own, others: this.others }) ?? 0.45) && (cands[i].anchor == null || cands[i].anchor <= ANCHOR_MAX * 0.8);
      if (!((sure && okLook) || (settled && okLook)) || !(next.p.print || next.p.colours)) return;
      if (d != null) this.own = this.own == null ? d : this.own + (d - this.own) * 0.2;
      if (sure) cands.forEach((c, j) => {
        if (j !== i && c.position < reach * 1.5 && c.appearance != null) this.others = this.others == null ? c.appearance : this.others + (c.appearance - this.others) * 0.2;
      });
      if (t - this.galleryAt < 700) return;
      this.galleryAt = t;
      if (this.gallery.length >= 6 && this.gallery.length > this.anchors) this.gallery.splice(this.anchors, 1);
      if (this.gallery.length < 6) this.gallery.push(next.p);
    }

    /** What the camera really did for what it was asked: how far the picture turns per degree a second */
    _learnGain() {
      const s = this.sent, now = this._lastT;
      if (!s.since || now - s.since < 300) return;
      if (s.pan && s.ps) {
        const want = speedDeg(s.ps);
        const meas = this.camVX * s.pan;
        if (meas > 0.005) this.gainX += (Math.max(1 / 90, Math.min(1 / 2, meas / want)) - this.gainX) * 0.3;
      }
      if (s.tilt && s.ts) {
        const want = speedDeg(s.ts);
        const meas = -this.camVY * s.tilt; // tilt 1 = down
        if (meas > 0.005) this.gainY += (Math.max(1 / 60, Math.min(1 / 1.5, meas / want)) - this.gainY) * 0.3;
      }
    }

    _steer(person, dt, t) {
      const k = this.speed;
      if (person) {
        const o = this.eye || person.eye;
        this.eye = { x: o.x + (person.eye.x - o.x) * 0.5, y: o.y + (person.eye.y - o.y) * 0.4 };
        if (this.guessing) { this.imgVX *= 0.7; this.imgVY *= 0.7; }
        else if (this.lastEye && t - this.lastEye.t > 20 && t - this.lastEye.t < 600) {
          const d = (t - this.lastEye.t) / 1000;
          this.imgVX += ((person.eye.x - this.lastEye.x) / d - this.imgVX) * 0.35;
          this.imgVY += (-(person.eye.y - this.lastEye.y) / d - this.imgVY) * 0.35; // up
        } else if (!this.lastEye || t - this.lastEye.t >= 600) { this.imgVX = 0; this.imgVY = 0; }
        this.lastEye = { x: person.eye.x, y: person.eye.y, t };
      }
      const eye = this.eye;
      // how fast they're really moving: lastEye was moved with the room, so imgVX is already their own movement
      this.moveX += (this.imgVX - this.moveX) * 0.3;
      this.moveY += (this.imgVY - this.moveY) * 0.3;
      const walking = (v, wKey, sKey, min) => {
        const d = v > min ? 1 : v < -min ? -1 : 0;
        this[wKey] = walkWeight(this[wKey], d, dt, 0.5);
        if (this[wKey] === 0) { this[sKey] = 0; return 0; }
        if (d !== 0 && (d > 0) === (this[wKey] > 0)) this[sKey] += (v - this[sKey]) * 0.15;
        if ((this[sKey] > 0) !== (this[wKey] > 0)) return 0;
        const a = Math.abs(this[wKey]);
        return this[sKey] * a * a * (3 - 2 * a);
      };
      const walkVX = walking(this.moveX, 'walkW', 'walkSpeed', 0.12);
      const walkVY = walking(this.moveY, 'walkWY', 'walkSpeedY', 0.15);
      const walkingX = Math.abs(this.walkW) > 0.3, walkingY = Math.abs(this.walkWY) > 0.3;
      if (!person) {
        // a moment without them: carry on at their walking speed, no correction
        const fade = this._fade == null ? 1 : this._fade;
        this.rx = easeRate(this.rx, walkVX * fade, dt, false, k);
        this.ry = easeRate(this.ry, this.tilt ? walkVY * fade : 0, dt, false, k);
        return this._send(t, this.status);
      }
      // lead room only for someone really walking
      const leadRoom = 0.1;
      const leadWant = Math.abs(this.walkW) > 0.5 && walkVX !== 0 ? (walkVX > 0 ? -leadRoom : leadRoom) : 0;
      this.lead += (leadWant - this.lead) * 0.06;
      const ex = eye.x - (this.markX + this.lead); // right of the mark: pan right
      const ey = this.eyeLine - eye.y; // eyes above the line: tilt up
      const urgency = edgeUrgency(person.core, eye.x, ex > 0);
      const deadX = 0.06, deadY = 0.06;
      if (Math.abs(ex) > deadX || walkingX || urgency > 0) this.panning = true;
      else if (Math.abs(ex) < deadX * 0.5 && !walkingX) this.panning = false;
      if (this.tilt && (Math.abs(ey) > deadY || walkingY)) this.tilting = true;
      else if (!this.tilt || (Math.abs(ey) < deadY * 0.5 && !walkingY)) this.tilting = false;
      // Safety: turning one way while they end up well over on the other side means the camera is turning too
      // fast for this zoom. Stop that move at once and assume a tighter view from now on.
      if (this.rx * ex < 0 && Math.abs(ex) > 0.12 && Math.abs(this.rx) > 0.02) {
        this.rx = 0;
        this.gainX = Math.min(1 / 2, this.gainX * 1.6);
        this.overshoots = (this.overshoots || 0) + 1;
      }
      if (this.ry * ey < 0 && Math.abs(ey) > 0.12 && Math.abs(this.ry) > 0.02) {
        this.ry = 0;
        this.gainY = Math.min(1 / 1.5, this.gainY * 1.6);
      }
      const kp = Math.min(2.5, Math.min(1.6, 1.2 * k) * (1 + 1.5 * urgency));
      // never faster than a brisk walk across the shot (a wrong reading can't swing the camera away)
      const cap = (v, m) => Math.max(-m, Math.min(m, v));
      // a pastor who moves fast: near the edge of the shot it may turn faster than usual to keep them in
      this.rx = easeRate(this.rx, this.panning ? cap(walkVX + kp * ex, (0.5 + 0.4 * urgency) * k) : 0, dt, urgency > 0.3, k);
      this.ry = easeRate(this.ry, this.tilting ? cap(walkVY + kp * ey, 0.35 * k) : 0, dt, false, k);
      this.urgency = urgency;
      return this._send(t, 'Following');
    }

    /** Picture widths a second -> the VISCA speed whose turn is nearest (never under the camera's slowest) */
    _level(rate, gain, top, on) {
      const deg = Math.abs(rate) / gain;
      if (!on || deg < speedDeg(1) * 0.5) return 0;
      let best = 1, err = Infinity;
      for (let l = 1; l <= top; l++) {
        const e = Math.abs(Math.log(speedDeg(l) / deg));
        if (e < err) { err = e; best = l; }
      }
      return Math.min(Math.max(this.min, top), Math.max(this.min, best));
    }
    _send(t, status) {
      // the first moment after picking: no faster than a little over the slowest speed
      // and from then on the top speed opens up gradually (one step every 0.15 s)
      const since = this.startedAt != null ? t - this.startedAt : 1e9;
      const ramp = since < 1500 ? 0 : Math.floor((since - 1500) / 150);
      const topP = Math.min(this.topPan + (this.urgency > 0.5 && since > 3000 ? 4 : 0), this.min + 3 + ramp), topT = Math.min(this.topTilt, this.min + 2 + ramp);
      let ps = this._level(this.rx, this.gainX, Math.max(this.min, topP), this.panning || Math.abs(this.rx) > 0.01);
      let ts = this.tilt ? this._level(this.ry, this.gainY, Math.max(this.min, topT), this.tilting || Math.abs(this.ry) > 0.01) : 0;
      // never more than 3 speeds faster from one picture to the next
      if (ps && this.sent.ps && (this.rx > 0) === (this.sent.pan > 0)) ps = Math.min(ps, this.sent.ps + 3);
      if (ts && this.sent.ts && (this.ry > 0) === (this.sent.tilt < 0)) ts = Math.min(ts, this.sent.ts + 3);
      const pan = ps ? (this.rx > 0 ? 1 : -1) : 0, tilt = ts ? (this.ry > 0 ? -1 : 1) : 0; // tilt 1 = down
      if (pan !== this.sent.pan || tilt !== this.sent.tilt || ps !== this.sent.ps || ts !== this.sent.ts) this.sent = { pan, tilt, ps, ts, since: t };
      return { pan, tilt, ps: ps || 1, ts: ts || 1, status, lost: status !== 'Following' };
    }
    _hold(status) {
      this.rx = 0; this.ry = 0; this.panning = false; this.tilting = false; this.walkW = 0; this.walkWY = 0;
      this.walkSpeed = 0; this.walkSpeedY = 0; this.lastEye = null;
      if (this.sent.pan || this.sent.tilt) this.sent = { pan: 0, tilt: 0, ps: 0, ts: 0, since: this._lastT || 0 };
      return { pan: 0, tilt: 0, ps: 1, ts: 1, status, lost: true };
    }
    /**
     * 1.8.25: find the same person in ANOTHER camera's picture (for a second angle), by how they look.
     * Returns { ok: true, person: { x, y, w, h } } or { ok: false, why }. Only a clear match counts.
     */
    findLike(frame) {
      if (!this.gallery.length) return { ok: false, why: 'it hasn\'t learned what they look like yet' };
      const people = (frame.people || []).map((p) => (p.print || p.colours ? p : unpackPerson(p)));
      const scored = people.map((p) => ({ p, d: (p.score == null || p.score >= SURE_PERSON) ? galleryDistance(p, this.gallery) : null }))
        .filter((o) => o.d != null).sort((a, b) => a.d - b.d);
      if (!scored.length) return { ok: false, why: people.length ? 'no one there is clear enough to tell who they are' : 'no one is in that camera\'s picture' };
      const best = scored[0], next = scored[1];
      // another camera sees them from another side and in other light: a little looser than within one camera,
      // but it must be clearly them and clearly not the next person
      if (best.d > 0.5) return { ok: false, why: 'no one there looks enough like them' };
      if (next && !(next.d > best.d * 1.3 && next.d - best.d > 0.08)) return { ok: false, why: 'two people there look alike, so it can\'t be sure which one' };
      return { ok: true, person: { x: best.p.x, y: best.p.y, w: best.p.w, h: best.p.h }, d: best.d };
    }
    /** Where to take a closer look next picture: the box they're in, or were last seen in (0..1) */
    hint() {
      if (!this.target) return null;
      const p = this.target.p;
      return { x: p.x, y: p.y, w: p.w, h: p.h };
    }
    /** Where the person it follows is now (0..1), for the dot in the app's own window */
    where() { return this.target && this.status === 'Following' ? { x: this.target.eye.x, y: this.target.p.y + this.target.p.h * 0.35 } : null; }
  }

  const api = { GSRPersonFollow, unpackPerson, lookDistance, choose, easeRate, walkWeight, speedDeg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
