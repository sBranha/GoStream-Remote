'use strict';
/* Gets a security certificate from Let's Encrypt by proving we own the name through its DNS. Small on purpose: one name, one kind of proof. */
const crypto = require('crypto');
const b64 = (x) => Buffer.from(typeof x === 'string' || Buffer.isBuffer(x) ? x : JSON.stringify(x)).toString('base64url');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LIVE = 'https://acme-v02.api.letsencrypt.org/directory';

const der = (tag, ...parts) => {
  const b = Buffer.concat(parts);
  const len = b.length < 128 ? [b.length] : b.length < 256 ? [0x81, b.length] : [0x82, b.length >> 8, b.length & 255];
  return Buffer.concat([Buffer.from([tag, ...len]), b]);
};
const oid = (hex) => der(6, Buffer.from(hex, 'hex'));
/** The request for a certificate: our public key and the one name it is for. */
function csr(name, key) {
  const spki = crypto.createPublicKey(key).export({ type: 'spki', format: 'der' });
  const san = der(0x30, oid('551d11'), der(4, der(0x30, der(0x82, Buffer.from(name)))));
  const body = der(0x30, Buffer.from([2, 1, 0]), der(0x30), spki, der(0xa0, der(0x30, oid('2a864886f70d01090e'), der(0x31, der(0x30, san)))));
  return der(0x30, body, der(0x30, oid('2a8648ce3d040302')), der(3, Buffer.from([0]), crypto.sign('sha256', body, key)));
}
const newKey = () => crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' });

/** put(name, value) must not come back until the record can be seen from outside. */
async function getCert({ name, accountKey, put, drop, directory = LIVE, wait = 3000 }) {
  const key = crypto.createPrivateKey(accountKey);
  const { crv, kty, x, y } = crypto.createPublicKey(key).export({ format: 'jwk' });
  const jwk = { crv, kty, x, y };
  const get = (u, o) => fetch(u, { ...o, signal: AbortSignal.timeout(30000) });
  const dir = await (await get(directory)).json();
  let nonce = '';
  let kid = '';
  const post = async (url, body, again) => {
    if (!nonce) nonce = (await get(dir.newNonce, { method: 'HEAD' })).headers.get('replay-nonce');
    const head = b64({ alg: 'ES256', nonce, url, ...(kid ? { kid } : { jwk }) });
    const pay = body === null ? '' : b64(body);
    nonce = '';
    const r = await get(url, { method: 'POST', headers: { 'Content-Type': 'application/jose+json' }, body: JSON.stringify({ protected: head, payload: pay, signature: crypto.sign('sha256', Buffer.from(head + '.' + pay), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url') }) });
    nonce = r.headers.get('replay-nonce') || '';
    const t = await r.text();
    if (!r.ok) {
      if (/badNonce/.test(t) && (again || 0) < 5) return post(url, body, (again || 0) + 1);
      throw new Error('The certificate people said no: ' + t.slice(0, 300));
    }
    return { url: r.headers.get('location'), text: t, json: /json/.test(r.headers.get('content-type') || '') ? JSON.parse(t) : null };
  };
  const until = async (url, good) => {
    for (let i = 0; i < 60; i++) {
      const o = (await post(url, null)).json;
      if (good.includes(o.status)) return o;
      if (o.status === 'invalid') throw new Error('The certificate check didn’t pass: ' + JSON.stringify((o.challenges || []).map((c) => c.error).filter(Boolean)[0] || o.error || {}).slice(0, 300));
      await sleep(wait);
    }
    throw new Error('The certificate took too long.');
  };
  kid = (await post(dir.newAccount, { termsOfServiceAgreed: true })).url;
  const order = await post(dir.newOrder, { identifiers: [{ type: 'dns', value: name }] });
  for (const a of order.json.authorizations) {
    const z = (await post(a, null)).json;
    if (z.status === 'valid') continue;
    const c = z.challenges.find((k) => k.type === 'dns-01');
    const thumb = crypto.createHash('sha256').update(JSON.stringify(jwk)).digest('base64url');
    const value = crypto.createHash('sha256').update(c.token + '.' + thumb).digest('base64url');
    try {
      await put('_acme-challenge.' + name, value);
      await post(c.url, {});
      await until(a, ['valid']);
    } finally {
      await drop('_acme-challenge.' + name, value).catch(() => {});
    }
  }
  const pk = newKey();
  await until(order.url, ['ready', 'valid']);
  await post(order.json.finalize, { csr: csr(name, pk).toString('base64url') });
  const done = await until(order.url, ['valid']);
  return { key: pk, cert: (await post(done.certificate, null)).text };
}
module.exports = { getCert, newKey, csr };
