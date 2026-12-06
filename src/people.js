'use strict';
/*
 * People: each person who runs the board has their own named preset (how the screen is laid out).
 * Kept on the booth computer so any screen can load anyone's preset.
 *  - Picking a name loads that person's preset. A person can have a PIN.
 *  - Only the admin sets, changes or removes PINs (and deletes people). The admin has their own PIN.
 *  - PINs are stored salted and hashed, never sent to any screen. Wrong PINs are slowed down.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_PEOPLE = 50;
const MAX_LAYOUT = 64 * 1024;

function createPeople(opts) {
  const file = opts.file;
  const broadcast = opts.broadcast || (() => {});
  const now = opts.now || (() => Date.now());
  let db = { salt: crypto.randomBytes(16).toString('hex'), admin: '', people: [] };
  try {
    const d = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (d && typeof d === 'object') db = { ...db, ...d, people: Array.isArray(d.people) ? d.people : [] };
  } catch (e) {}
  const write = () => {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(db, null, 1));
    } catch (e) {}
  };
  const hash = (pin) => crypto.createHash('sha256').update(db.salt + ':' + String(pin)).digest('hex');
  const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  const validPin = (pin) => /^\d{4,8}$/.test(String(pin || ''));

  // Slow down guessing: 5 wrong PINs from one place = wait 30 seconds
  const fails = new Map();
  function blocked(who) {
    const f = fails.get(who);
    return f && f.until > now();
  }
  function failed(who) {
    const f = fails.get(who) || { n: 0, until: 0 };
    f.n++;
    if (f.n >= 5) {
      f.until = now() + 30000;
      f.n = 0;
    }
    fails.set(who, f);
  }

  function view() {
    return { hasAdmin: !!db.admin, people: db.people.map((p) => ({ id: p.id, name: p.name, hasPin: !!p.pin })) };
  }
  const changed = () => {
    write();
    broadcast('people', view());
  };
  const find = (id) => db.people.find((p) => p.id === String(id));
  function isAdmin(pin) {
    return !!db.admin && validPin(pin) && same(hash(pin), db.admin);
  }
  /** May this caller open / change this person's preset? */
  function allowed(p, pin, adminPin) {
    if (!p.pin) return true;
    if (pin && validPin(pin) && same(hash(pin), p.pin)) return true;
    return isAdmin(adminPin);
  }
  const cleanName = (n) => String(n || '').replace(/[\x00-\x1f<>]/g, '').trim().slice(0, 30);
  const cleanLayout = (l) => {
    if (!l || typeof l !== 'object') return null;
    const text = JSON.stringify(l);
    return text.length > MAX_LAYOUT ? null : JSON.parse(text);
  };

  function command(cmd, who = 'local') {
    if (blocked(who)) return { ok: false, error: 'Too many wrong PINs. Wait 30 seconds and try again.' };
    const wrong = (msg) => {
      failed(who);
      return { ok: false, error: msg || 'Wrong PIN.', wrongPin: true };
    };
    switch (cmd.op) {
      case 'list':
        return { ok: true, ...view() };
      case 'add': {
        const name = cleanName(cmd.name);
        if (!name) return { ok: false, error: 'Type a name.' };
        if (db.people.length >= MAX_PEOPLE) return { ok: false, error: 'That is the most people this can hold.' };
        if (db.people.some((p) => p.name.toLowerCase() === name.toLowerCase())) return { ok: false, error: 'There is already someone called ' + name + '.' };
        const p = { id: crypto.randomBytes(6).toString('hex'), name, pin: '', layout: cleanLayout(cmd.layout) };
        db.people.push(p);
        changed();
        return { ok: true, id: p.id };
      }
      case 'load': {
        const p = find(cmd.id);
        if (!p) return { ok: false, error: 'That person is gone.' };
        if (!allowed(p, cmd.pin, cmd.adminPin)) return cmd.pin || cmd.adminPin ? wrong() : { ok: false, needPin: true };
        return { ok: true, name: p.name, layout: p.layout };
      }
      case 'save': {
        const p = find(cmd.id);
        if (!p) return { ok: false, error: 'That person is gone.' };
        if (!allowed(p, cmd.pin, cmd.adminPin)) return cmd.pin || cmd.adminPin ? wrong() : { ok: false, needPin: true };
        const l = cleanLayout(cmd.layout);
        if (!l) return { ok: false, error: 'That layout is too big.' };
        p.layout = l;
        write();
        return { ok: true };
      }
      // ---- admin only ----
      case 'setAdmin': {
        if (!validPin(cmd.newPin)) return { ok: false, error: 'Use 4 to 8 digits.' };
        if (db.admin && !isAdmin(cmd.adminPin)) return wrong('Wrong admin PIN.');
        db.admin = hash(cmd.newPin);
        changed();
        return { ok: true };
      }
      case 'checkAdmin':
        return isAdmin(cmd.adminPin) ? { ok: true } : wrong('Wrong admin PIN.');
      case 'setPin':
      case 'clearPin':
      case 'rename':
      case 'remove': {
        if (!db.admin) return { ok: false, error: 'Set an admin PIN first.' };
        if (!isAdmin(cmd.adminPin)) return wrong('Wrong admin PIN.');
        const p = find(cmd.id);
        if (!p) return { ok: false, error: 'That person is gone.' };
        if (cmd.op === 'setPin') {
          if (!validPin(cmd.pin)) return { ok: false, error: 'Use 4 to 8 digits.' };
          p.pin = hash(cmd.pin);
        } else if (cmd.op === 'clearPin') p.pin = '';
        else if (cmd.op === 'rename') {
          const name = cleanName(cmd.name);
          if (!name) return { ok: false, error: 'Type a name.' };
          p.name = name;
        } else db.people.splice(db.people.indexOf(p), 1);
        changed();
        return { ok: true };
      }
      default:
        return { ok: false, error: 'unknown' };
    }
  }
  return { command, view };
}

module.exports = { createPeople };
