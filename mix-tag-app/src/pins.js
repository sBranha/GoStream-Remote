'use strict';
/*
 * Everybody's own 4-digit PIN. The scrambled PIN sits with the person, so it follows them to the website and any other computer.
 * A device that got it right may be remembered. That's tied to the PIN itself, so a changed or cleared PIN is asked for again everywhere.
 */
const crypto = require('crypto');
const { cleanName } = require('./mix');
const TRIES = 5;
const MINUTE = 60000;
const scramble = (code, salt) => crypto.scryptSync(code, 'mix-tag-pin:' + salt, 24).toString('hex');
const good = (code) => /^\d{4}$/.test(String(code));

class Pins {
  /** store: {read(name, default), write(name, value)} */
  constructor({ room, store }) {
    Object.assign(this, { room, store });
    this.known = store.read('known', {}); // device -> the PINs it may skip
    this.open = new Map(); // device -> the PIN it just got right, until it has its pack
    this.wrong = new Map(); // name -> when somebody missed
  }
  person(name) {
    const p = this.room.people[cleanName(name).toLowerCase()];
    if (!p) throw new Error('I can’t find that name anymore. Pick it again.');
    return p;
  }
  keep(dev, p, remember) {
    const list = (Object.hasOwn(this.known, dev) ? this.known[dev] : []).filter((x) => x !== p.pin);
    if (remember) list.push(p.pin);
    if (list.length) this.known[dev] = list.slice(-20);
    else delete this.known[dev];
    this.store.write('known', this.known);
  }
  write(p, code) {
    if (!good(code)) throw new Error('A PIN is 4 numbers.');
    const salt = crypto.randomBytes(8).toString('hex');
    p.pin = salt + ':' + scramble(String(code), salt);
    this.room.io.save(this.room.people);
  }
  /** What's still needed before this device can be this person: '' for nothing, 'new' to make a PIN, 'need' to type it. */
  need(dev, name) {
    const p = this.person(name);
    if (!p.pin) return 'new';
    return this.open.get(dev) === p.pin || (Object.hasOwn(this.known, dev) && this.known[dev].includes(p.pin)) ? '' : 'need';
  }
  /** Type a PIN, or make one if this person has none yet. making says which of those the phone was showing. */
  enter(dev, name, code, remember, making) {
    const p = this.person(name);
    if (!p.pin) {
      if (!making) throw Object.assign(new Error('That PIN was cleared. Make a new one.'), { pin: 'new' });
      this.write(p, code);
    } else {
      // somebody else made one first
      if (making) throw Object.assign(new Error('There’s a PIN on that name now. Type it.'), { pin: 'need' });
      const key = p.name.toLowerCase();
      const t = (this.wrong.get(key) || []).filter((x) => Date.now() - x < MINUTE);
      if (t.length >= TRIES) throw new Error('Too many tries. Wait a minute, or ask the sound booth.');
      const [salt, want] = p.pin.split(':');
      if (!good(code) || !crypto.timingSafeEqual(Buffer.from(scramble(String(code), salt)), Buffer.from(want))) {
        this.wrong.set(key, [...t, Date.now()]);
        throw new Error('That’s not it. Forgot it? The sound booth can clear it.');
      }
      this.wrong.delete(key);
    }
    this.open.set(dev, p.pin);
    this.keep(dev, p, remember);
  }
  /** They have their pack now, or they left. Next time it's asked again, unless the device is remembered. */
  done(dev) {
    this.open.delete(dev);
  }
  /** Their own change, from their own sliders. */
  change(dev, name, code) {
    const p = this.person(name);
    const had = Object.hasOwn(this.known, dev) && this.known[dev].includes(p.pin);
    this.write(p, code);
    if (had) this.keep(dev, p, true);
  }
  /** The booth hands one out. Any phone that remembered the old one asks for this one. */
  give(name, code) {
    const p = this.person(name);
    this.write(p, code);
    this.wrong.delete(p.name.toLowerCase());
  }
  /** The booth clears it, and they make a new one next time. */
  clear(name) {
    const p = this.person(name);
    delete p.pin;
    this.wrong.delete(p.name.toLowerCase());
    this.room.io.save(this.room.people);
  }
  forgetAll() {
    this.known = {};
    this.open.clear();
    this.store.write('known', this.known);
  }
}
module.exports = { Pins };
