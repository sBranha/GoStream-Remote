// Pretend boards for the tests. They write down everything they're asked, so the test can prove nothing was set.
const dgram = require('dgram'), net = require('net'), http = require('http'), fs = require('fs');
const seen = []; const note = (w, x) => { seen.push(w + ' ' + x); fs.writeFileSync('seen.txt', seen.join('\n')); };
function board(port, quietFirst) { const s = dgram.createSocket('udp4'); let n = 0; s.on('message', (m, r) => { note('udp' + port, m.toString('latin1').replace(/\0/g, '.')); if (quietFirst && n++ < 2) return; s.send(m, r.port, r.address); }); s.bind(port, '127.0.0.1'); }
board(22230); board(22231, true); board(10023);
const deaf = dgram.createSocket('udp4'); deaf.on('message', () => {}); deaf.bind(22232, '127.0.0.1');
net.createServer((c) => { c.on('error', () => {}); c.on('data', (d) => note('gostream', d.toString('hex'))); }).listen(19010, '127.0.0.1');
const web = (port, body, code) => http.createServer((q, r) => { note('web' + port, q.method + ' ' + q.url); r.writeHead(code || 200, { 'Content-Type': 'application/json' }); r.end(body); }).listen(port, '127.0.0.1');
web(8723, JSON.stringify({ app: 'v8hd-controller', name: 'Booth' })); web(49170, JSON.stringify({ name: 'Mac', platform: 'mac', host_description: 'ProPresenter 22.1', api_version: 'v1' })); web(8744, '<!doctype html><title>Pickup Caller</title>'); web(8080, '<h1>A printer</h1>', 404);
http.createServer(() => {}).listen(8081, '127.0.0.1');   // takes the call and never says anything
fs.writeFileSync('ready.txt', 'yes');
