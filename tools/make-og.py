# Facebook and text-message preview pictures (1200x630) and their tags, for every page of the site.
import re,base64,html,cv2,subprocess,os
from playwright.sync_api import sync_playwright
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','site')+'/';U='https://techboothapps.com'
def b64(p):return 'data:image/jpeg;base64,'+base64.b64encode(open(p,'rb').read()).decode()
def shot(n,bar=92):   # the clip's picture without its caption strip
    a=cv2.imread(R+'clips/'+n+'.jpg');cv2.imwrite('/tmp/og_'+n+'.jpg',a[:-bar],[1,92]);return b64('/tmp/og_'+n+'.jpg')
W,H,V,G,S=[shot(n) for n in('wing-easy-mode','hog-remote','v8hd-controller','gostream-remote','stage-designer')];P=shot('gostream-switch',76)
P_={'index':('Run your tech booth from anywhere in the building','Free apps for live production and church tech booths',[G,S,W]),'switchers':('Run your video switcher from anywhere','GoStream Remote, GoStream Switch and V-8HD Controller',[G,V]),'lighting':('Plan the lights. Then run them with one tap.','Stage Designer and Hog Remote',[S,H]),'sound':('Sound for people who don\'t run sound','For the Behringer WING and X32',[W]),
'gostream-remote':('GoStream Remote','Run an OSEE GoStream from a computer, tablet or phone',[G]),'gostream-switch':('GoStream Switch','Switch a GoStream straight from your phone',[P]),'v8hd-controller':('V-8HD Controller','The whole Roland V-8HD, on a screen',[V]),'hog-remote':('Hog Remote','One-tap lighting for a Hog 4 console',[H]),'wing-easy-mode':('WING Easy Mode','One tap for a mic. Done puts the board back.',[W]),'stage-designer':('Stage Designer','Plan your lighting on a photo of your own stage',[S]),'contact':('Contact','Questions, ideas, or something not working?',[G,S,W]),'tip':("If you'd like to leave a tip",'Free apps for live production and church tech booths',[S])}
CSS='''*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;background:#0F1216;color:#E8EAED;font-family:Inter,Arial,sans-serif;position:relative}
.t{position:absolute;left:56px;right:56px;top:44px}.b{display:flex;gap:14px;align-items:center;font-weight:700;font-size:26px;color:#C3C9D1}.b i{display:block;width:9px;height:26px;border-radius:3px}
h1{font-size:62px;line-height:1.06;letter-spacing:-.025em;font-weight:800;margin-top:20px}p{font-size:29px;color:#F2A93B;font-weight:600;margin-top:12px}
.s{position:absolute;left:56px;right:56px;bottom:-30px;display:flex;gap:18px;justify-content:center;align-items:flex-start}.s img{border-radius:16px;border:1px solid #2F3742;box-shadow:0 20px 60px #000a;display:block;object-fit:cover;object-position:top left}'''
with sync_playwright() as p:
    g=p.chromium.launch(executable_path='/usr/bin/google-chrome').new_page(viewport={'width':1200,'height':630})
    for n,(t,d,im) in P_.items():
        top=300 if len(t)>30 else 235;hh=660-top;k=len(im);tag=''.join(f'<img src="{i}" style="width:{(1088-18*(k-1))//k}px;height:{hh}px">' for i in im)
        if n=='gostream-switch':tag=f'<img src="{im[0]}" style="width:360px;height:{hh}px">'
        g.set_content(f'<style>{CSS}</style><div class="t"><div class="b"><span style="display:flex;gap:4px"><i style="background:#C92A2F"></i><i style="background:#2FB774"></i><i style="background:#F2A93B"></i></span>Tech Booth Apps</div><h1>{html.escape(t)}</h1><p>{html.escape(d)}</p></div><div class="s">{tag}</div>');g.wait_for_timeout(150);g.screenshot(path=R+f'og/{n}.jpg',type='jpeg',quality=86)
        s=open(R+n+'.html').read();s=re.sub(r'<!--og-->.*?<!--/og-->\n?','',s,flags=re.S);desc=re.search(r'<meta name="description" content="([^"]*)"',s).group(1);u=U+('/' if n=='index' else '/'+n);title=html.escape(t if n in('index','switchers','lighting','sound','tip') else t+' — Tech Booth Apps',quote=True)
        tags=f'<!--og--><link rel="canonical" href="{u}">\n<meta property="og:type" content="website">\n<meta property="og:site_name" content="Tech Booth Apps">\n<meta property="og:url" content="{u}">\n<meta property="og:title" content="{title}">\n<meta property="og:description" content="{desc}">\n<meta property="og:image" content="{U}/og/{n}.jpg">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="{html.escape(t+". "+d,quote=True)}">\n<meta name="twitter:card" content="summary_large_image"><!--/og-->\n'
        open(R+n+'.html','w').write(s.replace('</head>',tags+'</head>',1))
