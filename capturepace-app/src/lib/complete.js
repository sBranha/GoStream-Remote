// Making sure no picture gets left behind when a camera is read over the cable.
const Naming = require('./naming');

const keyOf = (f) => String(f.path).replace(/\\/g, '/').toLowerCase();
const isWhole = (f) => !!(f.size && f.date);

// Puts two readings of the same camera together. A file seen in either one counts, and the fuller details win.
function merge(a, b) {
  const map = new Map(a.map((f) => [keyOf(f), f]));
  for (const f of b) { const had = map.get(keyOf(f)); if (!had || (!isWhole(had) && isWhole(f))) map.set(keyOf(f), f); }
  return [...map.values()];
}

// Picture numbers that are skipped inside a folder: _DSC5629, _DSC5631 -> _DSC5630.
// Long jumps are a new numbering run, not missing pictures.
function gaps(files, longest = 30) {
  const sets = new Map();
  for (const f of files) {
    const p = keyOf(f); const m = /^(.*?)(\d{4,})$/.exec(String(f.name).replace(/\.[^.]+$/, ''));
    if (!m) continue;
    const k = p.slice(0, p.lastIndexOf('/') + 1) + m[1].toLowerCase();
    if (!sets.has(k)) sets.set(k, { prefix: m[1], width: m[2].length, nums: new Set() });
    sets.get(k).nums.add(Number(m[2]));
  }
  const out = [];
  for (const { prefix, width, nums } of sets.values()) {
    const s = [...nums].sort((x, y) => x - y);
    for (let i = 1; i < s.length; i++) if (s[i] - s[i - 1] - 1 <= longest) for (let n = s[i - 1] + 1; n < s[i]; n++) out.push(prefix + String(n).padStart(width, '0'));
  }
  return out;
}

const few = (list) => list.slice(0, 5).join(', ') + (list.length > 5 ? ` and ${list.length - 5} more` : '');

function warning({ missing = [], unreadable = [], unchecked = false }) {
  const say = [];
  if (unreadable.length) say.push(`${unreadable.length === 1 ? '1 picture' : `${unreadable.length} pictures`} could not be fully read: ${few(unreadable)}. Don't erase the card.`);
  if (missing.length) say.push(`${missing.length === 1 ? 'Picture' : `${missing.length} picture numbers are not on the camera's list:`} ${few(missing)}${missing.length === 1 ? " is not on the camera's list" : ''}. If you deleted ${missing.length === 1 ? 'it' : 'them'} in the camera, that's fine. If not, put the card in a card reader before you erase it.`);
  if (unchecked) say.push("The camera stopped answering before the list could be double-checked. Don't erase the card until you've checked it in a card reader.");
  return say.join(' ');
}

// readOnce(onProgress) -> { files, blanks }. Reads at least twice; up to 4 times while something still looks wrong.
async function readAll(readOnce, onProgress) {
  let files = []; let good = 0; let last = null; let settled = false;
  for (let pass = 1; pass <= 4 && !settled; pass++) {
    let r;
    try { r = await readOnce((n) => onProgress && onProgress(n, good > 0)); } catch (e) { last = e; continue; }
    const before = files.length;
    files = merge(files, r.files); good++;
    const clean = !r.blanks && r.files.length === files.length && files.every(isWhole);
    // Two readings that agree are enough. A skipped number gets one more look, since it may just be a deleted picture.
    if (good >= 2 && clean && before === files.length && (good >= 3 || !gaps(files).length)) settled = true;
  }
  if (!good) throw last || new Error('Could not read the camera.');
  return { files, missing: gaps(files), unchecked: good < 2, unreadable: files.filter((f) => Naming.kindOf(f.name) !== 'other' && !f.size).map((f) => f.name) };
}

module.exports = { merge, gaps, warning, readAll };

// The count at the end of an import: how many pictures are on the card or camera, and how many are on the computer.
// shots: [{ files: [{ name, key, imported }] }]. wanted(name) leaves out kinds turned off in Settings.
function tally({ shots, doneKeys, wanted, missing = [], unreadable = [], unchecked = false }) {
  const done = new Set(doneKeys);
  const on = shots.map((s) => s.files.filter((f) => wanted(f.name))).filter((l) => l.length);
  const left = on.filter((l) => !l.every((f) => f.imported || done.has(f.key))).map((l) => l[0].name.replace(/\.[^.]+$/, ''));
  return { total: on.length, copied: on.length - left.length, left: left.slice(0, 5), leftCount: left.length, more: warning({ missing, unreadable, unchecked }) };
}

module.exports.tally = tally;
