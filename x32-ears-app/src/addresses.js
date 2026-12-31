'use strict';
/*
 * Which of this computer's addresses phones should use, best first.
 * A VPN like WiFiman adds a pretend network card. Phones in the room can't reach that one, so it goes last.
 * If somebody picked a card in Admin, that one wins for as long as it's there.
 */
const PRETEND = /vethernet|virtual|vmware|vbox|wsl|docker|tailscale|zerotier|wifiman|teleport|wireguard|wg\d|tun|tap|ppp|vpn|loopback/i;
function pickAddresses(cards, boardIp, chosen, route) {
  const net = (ip) => ip.split('.').slice(0, 3).join('.');
  const out = [];
  for (const [card, list] of Object.entries(cards))
    for (const n of list || []) {
      if (n.family !== 'IPv4' || n.internal || n.address.startsWith('169.254.')) continue;
      // tunnels have no hardware address, and are often a network of one
      const vpn = PRETEND.test(card) || !n.mac || /^(00:){5}00$/.test(n.mac) || n.netmask === '255.255.255.255';
      out.push({ ip: n.address, card, vpn });
    }
  const score = (a) => (a.card === chosen && !a.vpn ? -20 : 0) + (a.vpn ? 8 : 0) + (boardIp && net(a.ip) === net(boardIp) ? 0 : 2) + (route && a.ip === route ? 0 : 1);
  const best = out.map((a, i) => [score(a), i, a]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map((x) => x[2]);
  // a VPN's address is only worth showing when it's all there is
  const real = best.filter((a) => !a.vpn);
  return real.length ? real : best;
}
/** The address this computer really uses to get out. Nothing is sent. */
function routeAddress() {
  return new Promise((ok) => {
    const s = require('dgram').createSocket('udp4');
    const end = (v) => {
      try {
        s.close();
      } catch (e) {}
      ok(v);
    };
    s.on('error', () => end(null));
    s.connect(53, '1.1.1.1', (err) => {
      let at = null;
      try {
        if (!err) at = s.address().address;
      } catch (e) {} // the network went away in the middle of asking
      end(at);
    });
  });
}
module.exports = { pickAddresses, routeAddress };
