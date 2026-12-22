#!/usr/bin/env python3
"""Builds site/stage-demo.json, the demo look for Stage Designer. Positions are in pixels of site/img/stage-demo.jpg."""
import json, os
W, PH = 2014, 780
K = 1200 / W
PERSON = 104                                   # how tall a person is on that stage, in pixels
U = PERSON * K / 175                          # photo units per cm
GEAR, LIGHT = U / .9, U * 1.25
items, n = [], 0
def add(t, x, y, **k):
    global n; n += 1
    size = k.pop('size', GEAR); d = dict(id='d%d' % n, t=t, size=size, x=x * K, y=y * K, **k); items.append(d); return d
cm = lambda px: px * K / U

# ---- rig
TY, TX1, TX2 = 272, 490, 1580
truss = dict(id='truss', t='truss', size=LIGHT, x1=TX1 * K, y1=TY * K, x2=TX2 * K, y2=TY * K); items.append(truss)
def hang(t, x, **k):
    d = add(t, x, TY, size=LIGHT, on='truss', u=(x - TX1) * K, lvl=1, floor=False, land='floor', ax=0, ay=150, **k)
    if t in ('blinder',): d['size'] = GEAR
    d['px'] = (x, TY + (16 + (32 if t in ('mover', 'wash') else 24)) * LIGHT / K); return d
movers = [hang('mover', x, spread=.09, c='#3d9bff') for x in (530, 640, 850, 1195, 1405, 1530)]
washes = [hang('wash', x, spread=.32, c='#3d9bff') for x in (715, 800, 1245, 1330)]
spots = [hang('spot', x, spread=.16, c='#ffe8c8') for x in (935, 1022, 1110)]
blinders = [hang('blinder', x, c='#ffc27a') for x in (980, 1066)]
for b in blinders: [b.pop(k) for k in ('floor', 'land', 'ax', 'ay')]
house = []
for y, size, ty, xs in ((205, .42, 625, (600, 880, 1165, 1445)), (92, .66, 735, (240, 640, 1010, 1385, 1770))):
    for x in xs: house.append(add('house', x, y, size=size, spread=.4142, c='#ffd9a0', lvl=.75, floor=False, land='floor', ax=0, ay=(ty - y) * K - 24 * size))
ups = [add('up', x, 566, size=LIGHT, spread=.27, c='#3d9bff', lvl=.9, ax=0, ay=-190 * K) for x in (236, 305, 374, 1690, 1732, 1774)]
tubes = [add('tube', x, 563, c='#3d9bff', lvl=.9) for x in (716, 1327)]

# ---- screens and sound
wall = add('wall', 1022, 488, z=-1, lvl=.9, show='rays', c='#3d9bff', ww=round(cm(452)), hh=round(cm(158)))
sides = [add('screen', x, 432, z=-1, lvl=.8, show='hills', c='#3d9bff', ww=round(cm(196)), hh=round(cm(96))) for x in (582, 1456)]
arrays = [add('array', x, 446, size=GEAR * .92, yaw=y) for x, y in ((742, -12), (1302, 12))]

# ---- band: laid out the way the worship team stands. Left and right are as you face the stage.
cast, gone_in_worship, podium = [], [], []      # people for Worship; guitars that are in their hands then; the message
def who(t, label, x, y, pose, c, yaw=0, **k): cast.append(add(t, x, y, label=label, pose=pose, c=c, yaw=yaw, **k))
def resting(t, x, y, c, yaw=0):                # on a stand right where its player stands
    st = add('gstand', x, y, yaw=yaw); gone_in_worship.extend([st, add(t, x, y, c=c, on=st['id'], yaw=yaw)])
for x in (305, 1732): add('xcross', x, 562, z=-1, c='#f4f1e8', lvl=.9, ww=150, hh=235)
add('drums', 588, 570, c='#b3202a', yaw=12); who('man', 'Drummer', 590, 563, 'drums', '#2b2f38', 12, skin='#8d5a3b', hair='#17130f')
add('keys', 1496, 571); who('woman', 'Piano player', 1496, 562, 'keys', '#2a7f7a', hair='#8a5a2b', skin='#e6b795')
add('keys', 1378, 576, yaw=-90); who('man', 'Side piano player', 1409, 575, 'keys', '#5a6470', -90, skin='#c99a78', hair='#2f241d')
# left wing: bass and acoustic; right wing: two electrics
add('amp', 236, 566, yaw=14); resting('bass', 262, 577, '#2456a6', 12); who('man', 'Bass player', 262, 576, 'bass', '#33363d', 14, c3='#2456a6', skin='#8d5a3b', hair='#17130f')
resting('acoustic', 352, 577, '#c98a4b', 12); who('woman', 'Acoustic guitar', 352, 576, 'acoustic', '#6d7f5a', 12, c3='#c98a4b', skin='#e6b795', hair='#6b4a2f')
add('amp', 1710, 566, yaw=-14); resting('electric', 1686, 577, '#b3202a', -12); who('man', 'Electric guitar 1', 1686, 576, 'electric', '#5b2f36', -12, c3='#b3202a', skin='#e6b795', hair='#4a2f1f')
add('amp', 1800, 566, yaw=-14); resting('electric', 1776, 577, '#e9dfc4', -14); who('man', 'Electric guitar 2', 1776, 576, 'electric', '#27344f', -14, c3='#e9dfc4', skin='#c99a78', hair='#17130f')
# seven singers: four in front, three about four feet back, in the gaps
back = [('man', '#6a6459', 'jacket', '#c99a78', '#2f241d'), ('woman', '#8f3f5f', 'shirt', '#8d5a3b', '#17130f'), ('man', '#36506b', 'shirt', '#e6b795', '#6b4a2f')]
for v, (x, (t, c, w, sk, hr)) in enumerate(zip((932, 1025, 1118), back)): who(t, 'Vocal %d' % (v + 5), x, 570, 'sing', c, wear=w, skin=sk, hair=hr)
resting('acoustic', 886, 581, '#d8b071', 6); add('boom', 886, 583)
who('man', 'Vocal 1, acoustic', 886, 580, 'acoustic', '#6b2f33', 4, c3='#d8b071', skin='#e6b795', hair='#4a2f1f')
who('woman', 'Vocal 2', 979, 581, 'sing', '#e9e3d6', wear='dress', skin='#b98560', hair='#17130f')
who('man', 'Vocal 3', 1072, 581, 'sing', '#2456a6', wear='jacket', skin='#8d5a3b', hair='#17130f')
who('woman', 'Vocal 4', 1165, 581, 'sing', '#3f6f5a', skin='#e6b795', hair='#8a5a2b')
for x in (886, 979, 1072, 1165): add('wedge', x, 584, yaw=180)
podium = [add('lectern', 1022, 580), add('man', 1022, 574, label='Pastor', pose='stand', wear='jacket', c='#2b3a55', skin='#c99a78', hair='#6b6b6e')]
add('hazer', 200, 572)

# ---- the seats: tops of the chair backs, read off the photo. The side blocks are angled, so their chair widths are given.
posts = [[415, 456, 745], [1616, 1657, 745]]
R = [[1522, 592], [2060, 584], [2560, 690], [1900, 698]]
seats = [dict(q=[[706, 598], [1352, 598], [1725, 765], [362, 765]], rows=9, n=11, posts=posts),
         dict(q=R, rows=8, n=9, w=[52, 86], posts=posts), dict(q=[[W - a, b] for a, b in (R[1], R[0], R[3], R[2])], rows=8, n=9, w=[52, 86], posts=posts)]
for q in seats:
    q['q'] = [[a * K, b * K] for a, b in q['q']]; q['posts'] = [[a * K, b * K, c * K] for a, b, c in q['posts']]
    if 'w' in q: q['w'] = [a * K for a in q['w']]

# ---- scenes: only the lighting changes
def aim(d, x, y, land='floor', **k): return dict(ax=(x - d['px'][0]) * K, ay=(y - d['px'][1]) * K, land=land, **k)
def scene(name, room, haze, crowd=False, **g): return dict(crowd=crowd, id='s' + name.lower().replace(' ', '').replace('-', ''), name=name, room=room, haze=haze, g={k: dict(v=v, off=False) for k, v in g.items()}, it={})
def put(s, d, **k): s['it'][d['id']] = k
crosses = [i for i in items if i['t'] == 'xcross']
def fill(s, mv, ws, up, tb, sp, bl, wl, sd, cr):
    for i, m in enumerate(movers): put(s, m, **mv(i, m))
    for i, m in enumerate(washes): put(s, m, **ws(i, m))
    for i, m in enumerate(ups): put(s, m, c=up[i % len(up)][0], lvl=up[i % len(up)][1])
    for m in tubes: put(s, m, c=tb[0], lvl=tb[1])
    for i, m in enumerate(spots): put(s, m, **aim(m, (918, 1025, 1132)[i], 576, lvl=sp, c='#ffe8c8', spread=.26 if s['name'] == 'Worship' else .15))
    for m in blinders: put(s, m, c='#ffc27a', lvl=bl)
    put(s, wall, **wl)
    for m in sides: put(s, m, **sd)
    for m in cast + (gone_in_worship if s['name'] == 'Worship' else []) + (podium if s['name'] != 'Message' else []):
        if s['name'] == 'Worship' and m in cast: continue
        s['it'].setdefault(m['id'], {})['hide'] = True
    for m in crosses: put(s, m, c=cr[0], lvl=cr[1])
BLUE, CYAN, PURPLE, PINK, AMBER, WARM, WHITE = '#3d9bff', '#22d3ee', '#a35cff', '#ff4fa3', '#f0a020', '#ffd9a0', '#f4f1e8'
floorx = (560, 700, 860, 1185, 1340, 1500)
fan = (300, 500, 720, 1325, 1545, 1745)
walkin = scene('Walk-in', .3, .45, house=1)
fill(walkin, lambda i, m: aim(m, floorx[i], 573, lvl=(.3, .3, .55, .55, .3, .3)[i], c=BLUE, spread=.12), lambda i, m: aim(m, (590, 850, 1195, 1455)[i], 573, lvl=(.25, .5, .5, .25)[i], c=AMBER, spread=.3),
     [(BLUE, .8), (WARM, .8), (BLUE, .8)], (BLUE, .6), .35, 0, dict(c=BLUE, lvl=.9, show='hills'), dict(c=BLUE, lvl=.8, show='text', words='Welcome!\nWe are glad you are here'), (WHITE, .9))
worship = scene('Worship', .05, .95, True, house=0)
fill(worship, lambda i, m: aim(m, (306, 1732)[i > 0], 577, lvl=.8, c=WARM, spread=.17) if i in (0, 5) else aim(m, fan[i], 440, 'air', lvl=1, c=(PURPLE, CYAN, PURPLE)[i % 3] if i < 3 else (PURPLE, CYAN, PURPLE)[(5 - i) % 3], spread=.085), lambda i, m: aim(m, (590, 845, 1165, 1455)[i], 573, lvl=.85, c=(PINK, PURPLE, PURPLE, PINK)[i], spread=.34),
     [(PURPLE, 1), (PINK, 1), (PURPLE, 1)], (PINK, 1), 1, 0, dict(c=PURPLE, lvl=1, show='rays'), dict(c=PURPLE, lvl=1, show='text', words='Jesus, You are King'), (WHITE, 1))
message = scene('Message', .14, .3, True, house=.35)
fill(message, lambda i, m: aim(m, floorx[i], 573, lvl=0, c=BLUE, spread=.1), lambda i, m: aim(m, (590, 960, 1090, 1455)[i], 573, lvl=(.2, .6, .6, .2)[i], c=WARM, spread=.3),
     [(BLUE, .6), (WARM, .8), (BLUE, .6)], (BLUE, .3), 1, 0, dict(c='#2456a6', lvl=.7, show='glow'), dict(c='#2456a6', lvl=.9, show='text', words='For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.\nJohn 3:16 KJV'), (WHITE, .7))
prayer = scene('Prayer', .07, .75, house=.08)
fill(prayer, lambda i, m: aim(m, floorx[i], 573, lvl=.75, c=BLUE, spread=.07), lambda i, m: aim(m, (590, 850, 1195, 1455)[i], 573, lvl=.35, c=BLUE, spread=.32),
     [(BLUE, .7), (WARM, .95), (BLUE, .7)], (BLUE, .5), 0, 0, dict(c=BLUE, lvl=.5, show='hills'), dict(c=BLUE, lvl=.4, show='hills'), (BLUE, .9))
celebrate = scene('Celebration', .08, .9, house=.15)
fill(celebrate, lambda i, m: aim(m, (1000, 1220, 480, 1560, 830, 1050)[i], 470, 'air', lvl=1, c=(AMBER, WARM)[i % 2], spread=.08), lambda i, m: aim(m, (590, 845, 1165, 1455)[i], 573, lvl=1, c=(AMBER, PINK, PINK, AMBER)[i], spread=.34),
     [(PINK, 1), (AMBER, 1), (PINK, 1)], (AMBER, 1), .6, .8, dict(c=AMBER, lvl=1, show='rays'), dict(c=AMBER, lvl=.9, show='rays'), (AMBER, 1))
scenes = [walkin, worship, message, prayer, celebrate]

byid = {i['id']: i for i in items}; assert len(byid) == len(items)
for k, v in worship['it'].items(): byid[k].update(v)
assert all(m['id'] in byid for m in cast)
for i in items: i.pop('px', None)
r = lambda o: {k: r(v) for k, v in o.items()} if isinstance(o, dict) else [r(v) for v in o] if isinstance(o, list) else round(o, 3) if isinstance(o, float) else o
q = [[190, 561], [1787, 561], [1983, 584], [35, 584]]
out = dict(stageDesigner=1, demo=3, seats=seats, crowd=True, full=1, name='Demo: church stage', room=worship['room'], haze=worship['haze'], stage=dict(q=[[a * K, b * K] for a, b in q], ph=PERSON * K), groups=worship['g'], scenes=scenes, scene=worship['id'], fadeT=2, items=items)
here = os.path.dirname(os.path.abspath(__file__)); json.dump(r(out), open(os.path.join(here, '..', 'site', 'stage-demo.json'), 'w'), separators=(',', ':'))
print(len(items), 'items')
