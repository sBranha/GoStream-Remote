// Real lights for Stage Designer. a: beam angle in degrees, [narrowest, widest]. l: lenses it can be fitted with. w: watts at full, only where the maker states it.
// ch: how many DMX channels it uses, only where that model has the one mode named on it.
// Angles come from the makers' own spec sheets (looked up December 2026).
window.StageFixtures = [
  { id: 'spot375', n: 'Chauvet Intimidator Spot 375ZX', t: 'mover', a: [4, 40], w: 337 },
  { id: 'sh19', n: 'SHEHDS Beam+Wash 19x15W Zoom (28 channel)', t: 'wash', a: [11.4, 68.4], ch: 28 },
  { id: 'sh19b', n: 'SHEHDS 19x15W Zoom Wash (24 channel)', t: 'wash', a: [8, 55], w: 285, ch: 24 },
  { id: 'sh200', n: 'SHEHDS 200W 36 LED Wash', t: 'wash', a: [25, 25] },
  { id: 'r2x', n: 'Chauvet Rogue R2X Wash', t: 'wash', a: [7.3, 35.2], w: 344 },
  { id: 'slimh', n: 'Chauvet SlimPAR Pro H', t: 'par', a: [24, 24] },
  { id: 'slimq', n: 'Chauvet SlimPAR Pro Q', t: 'par', a: [16, 16] },
  { id: 'slimw', n: 'Chauvet SlimPAR Pro W', t: 'par', a: [17, 17] },
  { id: 'colz', n: 'Chauvet COLORado 1-Quad Zoom', t: 'par', a: [7, 32], w: 106 },
  { id: 'stq', n: 'ADJ MOD STQ', t: 'par', l: [17, 20, 40, 60], w: 57 },
  { id: 'hex5', n: 'ADJ 5PX HEX', t: 'par', a: [30, 30] },
  { id: 'megahex', n: 'ADJ Mega Hex Par', t: 'par', a: [22.7, 22.7] },
  { id: 'panda18', n: 'PandaLight 18x12W Par', t: 'par', a: [25, 25] },
  { id: 'sh18', n: 'SHEHDS 18x18W Zoom Par', t: 'par', a: [23, 49] },
  { id: 's4', n: 'ETC Source Four LED', t: 'spot', l: [14, 19, 26, 36, 50] },
  { id: 'fuze', n: 'Elation Fuze Pendant', t: 'house', l: [25, 40, 45, 50, 100], w: 230 },
  { id: 'fuzec', n: 'Elation Fuze Pendant Compact', t: 'house', l: [25, 40, 45, 50, 100] }
];
