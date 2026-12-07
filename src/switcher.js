'use strict';
/*
 * One TCP connection to a GoStream switcher, shared by every screen (booth, remotes, phones).
 *  - reconnects on its own if the switcher restarts or the network drops
 *  - remembers the latest value of every setting it has seen, so a screen that opens later
 *    gets the full picture at once
 * No dependencies.
 */
const net = require('net');
const { EventEmitter } = require('events');
const gsp = require('./gsp');

// Still picture transfers: passing messages, not settings to remember
const NO_CACHE = new Set(['stillBegin', 'stillEnd', 'stillData', 'stillDataProgress']);

class Switcher extends EventEmitter {
  constructor() {
    super();
    this.target = null; // { ip, port, name }
    this.sock = null;
    this.connected = false;
    this.cache = new Map();
    this.retryTimer = null;
    this.keepTimer = null;
    this.lastRx = 0;
  }

  status() {
    return {
      connected: this.connected,
      ip: this.target ? this.target.ip : '',
      port: this.target ? this.target.port : 0,
      name: this.target ? this.target.name || '' : '',
    };
  }

  connect(ip, port, name) {
    this.disconnect(true);
    this.target = { ip: String(ip), port: Number(port) || gsp.DEFAULT_PORT, name: name || '' };
    this.cache.clear();
    this._open();
    this.emit('status', this.status());
  }

  disconnect(quiet) {
    clearTimeout(this.retryTimer);
    clearInterval(this.keepTimer);
    this.retryTimer = null;
    const had = !!this.target;
    this.target = null;
    if (this.sock) {
      this.sock.removeAllListeners();
      this.sock.on('error', () => {});
      this.sock.destroy();
      this.sock = null;
    }
    this.connected = false;
    if (had && !quiet) this.emit('status', this.status());
  }

  _open() {
    if (!this.target) return;
    const { ip, port } = this.target;
    const parser = gsp.createParser();
    const sock = net.connect({ host: ip, port });
    this.sock = sock;
    sock.setNoDelay(true);
    sock.setKeepAlive(true, 5000);
    sock.setTimeout(6000, () => sock.destroy(new Error('timeout')));
    sock.on('connect', () => {
      sock.setTimeout(0);
      this.connected = true;
      this.lastRx = Date.now();
      this.emit('status', this.status());
      // The protocol has no keep-alive, so ask for something small now and then to notice a dead link
      clearInterval(this.keepTimer);
      this.keepTimer = setInterval(() => {
        if (Date.now() - this.lastRx > 20000) sock.destroy(new Error('no answer'));
        else this.send('transitionStatus', 'get');
      }, 7000);
    });
    sock.on('data', (chunk) => {
      this.lastRx = Date.now();
      for (const m of parser.push(chunk)) {
        sock.gsp = true;
        if (m.bin) {
          this.emit('binary', m);
          continue;
        }
        if (m.type !== 'set' && !NO_CACHE.has(m.id)) this.cache.set(gsp.cacheKey(m), m);
        this.emit('message', m);
      }
    });
    sock.on('error', () => {});
    sock.on('close', () => {
      if (this.sock !== sock) return;
      clearInterval(this.keepTimer);
      this.sock = null;
      const was = this.connected;
      this.connected = false;
      if (was) this.emit('status', this.status());
      // Never answered on a port other than the control port (e.g. 2000 from the switcher's
      // network announcement): try the control port instead
      if (!sock.gsp && this.target && this.target.port !== gsp.DEFAULT_PORT) {
        this.target.port = gsp.DEFAULT_PORT;
        this.emit('status', this.status());
      }
      if (this.target) this.retryTimer = setTimeout(() => this._open(), was ? 1000 : 3000);
    });
  }

  send(id, type, value) {
    if (!this.sock || !this.connected) return false;
    this.sock.write(gsp.encode(id, type, value));
    return true;
  }

  /** Send raw bytes (kind 3 = a piece of a still picture). */
  sendRaw(kind, data) {
    if (!this.sock || !this.connected) return false;
    return this.sock.write(gsp.encodeRaw(kind, data));
  }

  snapshot() {
    return Array.from(this.cache.values());
  }
}

module.exports = { Switcher };
