'use strict';
/* Settings in one small file. The codes that get called are never written down anywhere. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const DEF = { staffPin: null, adminPin: null, devices: [], pp: { on: false, host: '', port: 0, messageId: '', messageName: '', token: '', together: true, after: 10 }, clearAfter: 30, maxLen: 6, chime: 'bright', volume: 80, flash: true, speak: false, v: 1, phrase: 'Number {number}, please come to pickup.', port: 8744, startup: true, lock: false };
const hashPin = (pin) => { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: crypto.scryptSync(String(pin), salt, 32).toString('hex') }; };
const pinIs = (saved, pin) => !!saved && crypto.timingSafeEqual(Buffer.from(saved.hash, 'hex'), crypto.scryptSync(String(pin), saved.salt, 32));
function open(file) {
  let s = structuredClone(DEF), had = 0;
  try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); had = j.v || 0; s = { ...s, ...j, v: 1, pp: { ...DEF.pp, ...(j.pp || {}) } }; if (!Array.isArray(s.devices)) s.devices = []; } catch (e) { if (file && e.code !== 'ENOENT') { try { fs.copyFileSync(file, file + '.bad'); } catch (x) {} } }
  // the first test copies talked by default
  if (file && !had) s.speak = false;
  return {
    get: () => s,
    save(next) { s = { ...s, ...next }; if (!file) return; fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(s, null, 1), { mode: 0o600 }); fs.renameSync(file + '.tmp', file); },
  };
}
module.exports = { open, hashPin, pinIs, DEF };
