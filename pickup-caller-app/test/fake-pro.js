'use strict';
const http = require('http');
/** Answers the way ProPresenter's network API does, and remembers what is on screen */
module.exports = () => { const f = { log: [], up: '', down: false, code: 0 }; const L = [{ id: { uuid: 'AAA-1', name: 'Nursery', index: 0 }, message: 'Parent of {Number}', tokens: [{ name: 'Number', text: { text: '' } }], visible_on_network: true }, { id: { uuid: 'BBB-2', name: 'Plain', index: 1 }, message: 'Hi', tokens: [] }];
  const s = http.createServer(async (q, r) => { if (f.down) return q.socket.destroy(); let b = ''; for await (const c of q) b += c; f.log.push(q.method + ' ' + q.url + (b ? ' ' + b : '')); if (f.code) { r.statusCode = f.code; return r.end(); }
    if (q.url === '/version') return r.end('{"name":"x"}'); if (q.url === '/v1/messages') return r.end(JSON.stringify(L));
    let m; if ((m = /^\/v1\/message\/([^/]+)\/(trigger|clear)$/.exec(q.url))) { if (!L.some((x) => x.id.uuid === m[1])) { r.statusCode = 404; return r.end(); } if (m[2] === 'trigger') { if (q.method !== 'POST') { r.statusCode = 405; return r.end(); } f.up = JSON.parse(b)[0].text.text; } else f.up = ''; r.statusCode = 204; return r.end(); }
    r.statusCode = 404; r.end(); });
  f.listen = () => new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(f.port = s.address().port))); f.close = () => { s.closeAllConnections(); return new Promise((r) => s.close(r)); }; return f; };
