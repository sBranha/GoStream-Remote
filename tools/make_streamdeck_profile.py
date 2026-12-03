#!/usr/bin/env python3
"""Builds the ready-made Stream Deck XL profile (8 x 4 keys) that ships inside the plugin.

The Stream Deck app offers to add it when the plugin is installed. Run this again after
changing the layout below:  python3 tools/make_streamdeck_profile.py
"""
import json
import os
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
PLUGIN = os.path.join(HERE, '..', 'streamdeck', 'com.sbranha.gostreamremote.sdPlugin')
NAME = 'GoStream Remote XL'
PROFILE_UUID = '6F0C2B7E-5D2A-4C5B-9C4E-2B1A7E3D9F10'  # fixed, so reinstalling replaces the same profile
P = 'com.sbranha.gostreamremote.'


def key(action, name, **settings):
    return {'Name': name, 'Settings': settings, 'State': 0, 'States': [{}], 'UUID': P + action}


ROWS = [
    # row 1: preview bus + transitions
    [key('preview', 'Preview', src=i) for i in range(6)] + [key('cut', 'CUT'), key('auto', 'AUTO')],
    # row 2: cameras
    [key('campreset', 'Camera preset', camIdx=0, preset=n) for n in (1, 2, 3)]
    + [key('campreset', 'Camera preset', camIdx=1, preset=n) for n in (1, 2, 3)]
    + [key('camfollow', 'Camera follow'), key('ftb', 'Fade to black')],
    # row 3: lower thirds, keys, scenes
    [key('lowerthird', 'Lower third page', page=i) for i in range(3)]
    + [key('key', 'Key / DSK on air', kind='dsk', n=0), key('key', 'Key / DSK on air', kind='usk', n=0)]
    + [key('scene', 'Scene', scene=i) for i in range(3)],
    # row 4: record, stream, program bus
    [key('record', 'Record', mode='pgm'), key('record', 'Record', mode='iso'), key('record', 'Record', mode='stop'), key('live', 'Go live')]
    + [key('program', 'Program', src=i) for i in range(4)],
]

actions = {}
for row, keys in enumerate(ROWS):
    assert len(keys) == 8, row
    for col, k in enumerate(keys):
        actions[f'{col},{row}'] = k

manifest = {
    'Actions': actions,
    'Device': {'Model': '20GAT9901', 'UUID': ''},  # Stream Deck XL
    'Name': NAME,
    'Version': '1.0',
}

out = os.path.join(PLUGIN, NAME + '.streamDeckProfile')
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr(PROFILE_UUID + '.sdProfile/manifest.json', json.dumps(manifest, indent=2))
print('wrote', os.path.relpath(out), len(actions), 'keys')
