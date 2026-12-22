import subprocess,time,re,sys
import xml.etree.ElementTree as ET
def sh(c,**k): return subprocess.run(c,shell=True,capture_output=True,text=True,**k).stdout
def dump():
    for _ in range(4):
        sh('adb shell uiautomator dump /sdcard/u.xml'); x=sh('adb shell cat /sdcard/u.xml')
        try: return ET.fromstring(x[x.index('<?xml'):] if '<?xml' in x else x)
        except Exception as e: time.sleep(1)
def find(t,n=0,exact=False,r=None):
    out=[]
    for e in (r or dump()).iter('node'):
        s=e.get('text') or ''
        if (s==t if exact else t.lower() in s.lower()):
            a=list(map(int,re.findall(r'\d+',e.get('bounds'))));out.append(((a[0]+a[2])//2,(a[1]+a[3])//2))
    return out
def tap(p): print('tap',p,flush=True);sh(f'adb shell input tap {p[0]} {p[1]}')
sh('adb shell settings put system screen_off_timeout 1800000');sh('adb shell settings put global sysui_demo_allowed 1')
for c in ('enter','clock -e hhmm 0930','battery -e level 100 -e plugged false','network -e wifi show -e level 4','notifications -e visible false'):sh('adb shell am broadcast -a com.android.systemui.demo -e command '+c)
sh('adb shell settings put system show_touches 1')
print(sh('adb install -r app.apk'))
sh('adb shell am start -n com.sbranha.gostreamswitch/.MainActivity');time.sleep(14)
sh('adb exec-out screencap -p > out/a.png')
for i in range(6):
    r=dump();c=find('Connect',exact=True,r=r);l=find('Later',r=r)
    print(i,c,[e.get('text') for e in r.iter('node') if e.get('text')],flush=True)
    if l: tap(l[0]);time.sleep(2);continue
    if len(c)>1: break
    time.sleep(5)
rec=subprocess.Popen('adb shell screenrecord --size 720x1280 --bit-rate 8000000 --time-limit 40 /sdcard/r.mp4',shell=True);time.sleep(2.5)
tap(find('Connect',exact=True)[0]);time.sleep(3)
r=dump();print([(e.get('text'),e.get('bounds')) for e in r.iter('node') if e.get('text')],flush=True);sh('adb exec-out screencap -p > out/b.png')
def pv(n): c=[p for p in find(n,r=r)];return c[-1]
cut=find('CUT',exact=True,r=r)[0];auto=find('AUTO',exact=True,r=r)[0]
try:
    for name,act in (('DRUMS',cut),('SPEAKER',auto),('SLIDES',auto),('WIDE',cut)):
        tap(pv(name));time.sleep(1.1);tap(act);time.sleep(1.9)
except Exception as e: print('ERR',e)
time.sleep(1);sh('adb exec-out screencap -p > out/c.png');sh('adb shell pkill -2 screenrecord');rec.wait(timeout=30);time.sleep(2);sh('adb pull /sdcard/r.mp4 out/r.mp4');print(sh('ls -la out'))
