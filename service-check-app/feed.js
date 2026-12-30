// Plays techboothapps.com for the update tests: node feed.js <port> <newer installer> <newer version> [damaged].
const http = require('http'), fs = require('fs'), path = require('path'), b = fs.readFileSync(process.argv[3]);
const sha = process.argv[5] ? '0'.repeat(64) : require('crypto').createHash('sha256').update(b).digest('hex'), f = { at: 'Service-Check-New.bin', sha256: sha, ext: path.extname(process.argv[3]) };
http.createServer((q, r) => { if (q.url === '/service-check.json') return r.end(JSON.stringify({ version: process.argv[4], files: { win: f, mac: f, intel: f, linux: f } })); r.end(b); }).listen(+process.argv[2], '127.0.0.1');
