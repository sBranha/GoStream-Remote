// "Already imported" is remembered by name, size and the minute the photo was taken.
// The camera (by USB) and a card reader can report times a second or so apart, which near the
// turn of a minute made the same photo look new. So the same name and exact size within two
// minutes counts as the same photo.
const NEAR = 2;

function split(key) {
  const b = key.lastIndexOf('|');
  return b < 0 ? null : { base: key.slice(0, b), stamp: key.slice(b + 1) };
}

// keys: everything remembered so far. Returns a function: key -> the remembered key for that photo, or the key itself.
function matcher(keys) {
  const known = new Set();
  const byBase = new Map();
  for (const k of keys) {
    known.add(k);
    const s = split(k);
    if (!s) continue;
    if (!byBase.has(s.base)) byBase.set(s.base, []);
    byBase.get(s.base).push({ key: k, stamp: s.stamp });
  }
  return (key) => {
    if (known.has(key)) return key;
    const s = split(key);
    const list = (s && byBase.get(s.base)) || [];
    if (!s || s.stamp === '') return key;
    const hit = list.filter((x) => x.stamp !== '' && Math.abs(Number(x.stamp) - Number(s.stamp)) <= NEAR)
      .sort((a, b) => Math.abs(a.stamp - s.stamp) - Math.abs(b.stamp - s.stamp))[0];
    return hit ? hit.key : key;
  };
}

module.exports = { matcher };
