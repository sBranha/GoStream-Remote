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

# ---- band
add('drums', 588, 570, c='#b3202a', yaw=12)
add('keys', 1456, 571)                         # straight ahead
add('keys', 1352, 577, yaw=-90)                # long ways
def guitar(t, x, y, c, yaw=0):
    s = add('gstand', x, y, yaw=yaw); add(t, x, y, c=c, on=s['id'], yaw=yaw)
add('amp', 800, 567, yaw=8); guitar('electric', 768, 577, '#b3202a', 15)
add('amp', 1250, 567, yaw=-8); guitar('bass', 1218, 577, '#2456a6', -15)
add('cajon', 1548, 572, c='#c98a4b', yaw=-15)
add('mic', 940, 581)
for x in (940, 1022, 1104): add('wedge', x, 584, yaw=180)
add('music', 1152, 577, yaw=-15); add('lectern', 1172, 566)
for x in (305, 1732): add('cross', x, 566, c='#a06a3c')
add('hazer', 200, 572)

# ---- people
def who(t, x, y, pose, c, yaw=0, **k): add(t, x, y, pose=pose, c=c, yaw=yaw, **k)
who('man', 590, 563, 'drums', '#2b2f38', 12, skin='#8d5a3b', hair='#17130f')
who('woman', 1456, 562, 'keys', '#2a7f7a', 0, hair='#8a5a2b', skin='#e6b795')
who('man', 806, 574, 'electric', '#33363d', 14, c3='#2456a6', skin='#e6b795', hair='#4a2f1f')
who('man', 940, 574, 'acoustic', '#6b2f33', 6, c3='#c98a4b', skin='#c99a78')
who('woman', 1022, 573, 'sing', '#e9e3d6', 0, wear='dress', skin='#b98560', hair='#17130f')
who('man', 1108, 574, 'sing', '#2456a6', -8, wear='jacket', skin='#8d5a3b', hair='#17130f')

# ---- scenes: only the lighting changes
def aim(d, x, y, land='floor', **k): return dict(ax=(x - d['px'][0]) * K, ay=(y - d['px'][1]) * K, land=land, **k)
def scene(name, room, haze, **g): return dict(id='s' + name.lower().replace(' ', '').replace('-', ''), name=name, room=room, haze=haze, g={k: dict(v=v, off=False) for k, v in g.items()}, it={})
def put(s, d, **k): s['it'][d['id']] = k
def fill(s, mv, ws, up, tb, sp, bl, wl, sd):
    for i, m in enumerate(movers): put(s, m, **mv(i, m))
    for i, m in enumerate(washes): put(s, m, **ws(i, m))
    for i, m in enumerate(ups): put(s, m, c=up[i % len(up)][0], lvl=up[i % len(up)][1])
    for m in tubes: put(s, m, c=tb[0], lvl=tb[1])
    for i, m in enumerate(spots): put(s, m, **aim(m, (940, 1022, 1106)[i], 572, lvl=sp, c='#ffe8c8', spread=.13))
    for m in blinders: put(s, m, c='#ffc27a', lvl=bl)
    put(s, wall, **wl)
    for m in sides: put(s, m, **sd)
BLUE, CYAN, PURPLE, PINK, AMBER, WARM = '#3d9bff', '#22d3ee', '#a35cff', '#ff4fa3', '#f0a020', '#ffd9a0'
floorx = (560, 700, 860, 1185, 1340, 1500)
fan = (300, 500, 720, 1325, 1545, 1745)
walkin = scene('Walk-in', .3, .45, house=1)
fill(walkin, lambda i, m: aim(m, floorx[i], 573, lvl=.55, c=BLUE, spread=.12), lambda i, m: aim(m, (590, 850, 1195, 1455)[i], 573, lvl=.5, c=AMBER, spread=.3),
     [(BLUE, .8), (WARM, .8), (BLUE, .8)], (BLUE, .6), .35, 0, dict(c=BLUE, lvl=.9, show='hills'), dict(c=BLUE, lvl=.8, show='hills'))
worship = scene('Worship', .05, .95, house=0)
fill(worship, lambda i, m: aim(m, fan[i], 440, 'air', lvl=1, c=(PURPLE, CYAN, PURPLE)[i % 3] if i < 3 else (PURPLE, CYAN, PURPLE)[(5 - i) % 3], spread=.085), lambda i, m: aim(m, (590, 845, 1165, 1455)[i], 573, lvl=.85, c=(PINK, PURPLE, PURPLE, PINK)[i], spread=.34),
     [(PURPLE, 1), (PINK, 1), (PURPLE, 1)], (PINK, 1), .75, 0, dict(c=PURPLE, lvl=1, show='rays'), dict(c=PURPLE, lvl=.9, show='rays'))
message = scene('Message', .14, .3, house=.35)
fill(message, lambda i, m: aim(m, floorx[i], 573, lvl=0, c=BLUE, spread=.1), lambda i, m: aim(m, (590, 960, 1090, 1455)[i], 573, lvl=(.2, .6, .6, .2)[i], c=WARM, spread=.3),
     [(BLUE, .6), (WARM, .8), (BLUE, .6)], (BLUE, .3), 1, 0, dict(c='#2456a6', lvl=.7, show='glow'), dict(c='#2456a6', lvl=.6, show='glow'))
prayer = scene('Prayer', .07, .75, house=.08)
fill(prayer, lambda i, m: aim(m, floorx[i], 573, lvl=.75, c=BLUE, spread=.07), lambda i, m: aim(m, (590, 850, 1195, 1455)[i], 573, lvl=.35, c=BLUE, spread=.32),
     [(BLUE, .7), (WARM, .95), (BLUE, .7)], (BLUE, .5), 0, 0, dict(c=BLUE, lvl=.5, show='hills'), dict(c=BLUE, lvl=.4, show='hills'))
celebrate = scene('Celebration', .08, .9, house=.15)
fill(celebrate, lambda i, m: aim(m, (1000, 1220, 480, 1560, 830, 1050)[i], 470, 'air', lvl=1, c=(AMBER, WARM)[i % 2], spread=.08), lambda i, m: aim(m, (590, 845, 1165, 1455)[i], 573, lvl=1, c=(AMBER, PINK, PINK, AMBER)[i], spread=.34),
     [(PINK, 1), (AMBER, 1), (PINK, 1)], (AMBER, 1), .6, .8, dict(c=AMBER, lvl=1, show='rays'), dict(c=AMBER, lvl=.9, show='rays'))
scenes = [walkin, worship, message, prayer, celebrate]

byid = {i['id']: i for i in items}
for k, v in worship['it'].items(): byid[k].update(v)
for i in items: i.pop('px', None)
r = lambda o: {k: r(v) for k, v in o.items()} if isinstance(o, dict) else [r(v) for v in o] if isinstance(o, list) else round(o, 3) if isinstance(o, float) else o
q = [[190, 561], [1787, 561], [1983, 584], [35, 584]]
out = dict(stageDesigner=1, demo=2, name='Demo: church stage', room=worship['room'], haze=worship['haze'], stage=dict(q=[[a * K, b * K] for a, b in q], ph=PERSON * K), groups=worship['g'], scenes=scenes, scene=worship['id'], fadeT=2, items=items)
here = os.path.dirname(os.path.abspath(__file__)); json.dump(r(out), open(os.path.join(here, '..', 'site', 'stage-demo.json'), 'w'), separators=(',', ':'))
print(len(items), 'items')
