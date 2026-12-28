# Builds /docs and the guide for each app from docs_content.py, and puts the Docs link and "How to use it" buttons on the site.
import re,os,glob,html
from PIL import Image
import docs_content as D
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','site')+'/';U='https://techboothapps.com'
esc=lambda s:html.escape(s,quote=True);plain=lambda s:html.unescape(re.sub(r'<[^>]+>','',s))
ic=open(R+'gostream-remote.html').read();GS=re.search(r'apphead"><img[^>]*src="([^"]+)"',ic).group(1);V8=re.search(r'apphead"><img[^>]*src="([^"]+)"',open(R+'v8hd-controller.html').read()).group(1)
ICO={'/img/gostream.svg':GS,'/img/v8hd.svg':V8}
# the menu and footer of every page (Kids goes straight to /pickup-caller, the only app there)
for f in glob.glob(R+'*.html'):
    s=open(f).read()
    if '/docs"' not in s:
        s=re.sub(r'(<nav aria-label="Sections">.*?<a href="/photos"[^>]*>Photos</a>)',r'\1<a href="/docs">Docs</a>',s,flags=re.S);s=s.replace('<a href="/photos">Photos</a> · <a href="/contact">','<a href="/photos">Photos</a> · <a href="/docs">Docs</a> · <a href="/contact">')
        open(f,'w').write(s)
T=re.sub(r'<!--og-->.*?<!--/og-->\n?','',open(R+'sound.html').read(),flags=re.S).replace(' aria-current="page"','').replace('<a href="/docs">Docs</a><a','<a href="/docs" aria-current="page">Docs</a><a',1)
head,rest=T.split('<main>',1);foot='</main>'+rest.split('</main>',1)[1]
def page(f,url,title,desc,main,og):
    h=re.sub(r'<title>.*?</title>',f'<title>{esc(title)} — Tech Booth Apps</title>',head);h=re.sub(r'(<meta name="description" content=")[^"]*',lambda m:m.group(1)+esc(desc),h)
    tags=''.join(f'<meta property="og:{k}" content="{esc(v)}">\n' for k,v in(('type','website'),('site_name','Tech Booth Apps'),('url',U+url),('title',title),('description',desc),('image',f'{U}/og/{og}.jpg'),('image:width','1200'),('image:height','630')))
    h=h.replace('</head>',f'<link rel="canonical" href="{U+url}">\n{tags}<meta name="twitter:card" content="summary_large_image">\n<link rel="stylesheet" href="/docs.css">\n</head>',1)
    os.makedirs(os.path.dirname(R+f) or '.',exist_ok=True);open(R+f,'w').write(h+'<main>\n'+main+'\n'+foot)
def sec(s,n):
    o=[f'<section class="doc" id="{s["id"]}"><h2>{s["title"]}</h2>']
    if s['what']:o.append(f'<p class="what">{s["what"]}</p>')
    if s['top']:o.append(f'<p class="tip">{s["top"]}</p>')
    if s['pic']:
        w,h=Image.open(R+f'docs/img/{s["pic"]}.jpg').size;tall=h>w*1.1
        o.append(f'<figure{" class=tall" if tall else ""}><img src="/docs/img/{s["pic"]}.jpg" width="{w}" height="{h}" loading="lazy" alt="{esc(n+": "+plain(s["title"]))}"></figure>')
    if s['steps']:o.append('<ol>'+''.join(f'<li><b>{a}</b>'+(f'<span>{b}</span>' if b else '')+'</li>' for a,b in s['steps'])+'</ol>')
    if s['parts']:o.append(('<h3>What each part does</h3>' if s['steps'] else '')+'<dl>'+''.join(f'<div><dt>{a}</dt><dd>{b}</dd></div>' for a,b in s['parts'])+'</dl>')
    if s['note']:o.append(f'<p class="tip">{s["note"]}</p>')
    return '\n'.join(o)+'</section>'
for a in D.A:
    img=ICO.get(a['ico'],a['ico']);k=a['key'];url='/docs/'+k
    top=(f'<img src="{img}" alt="">' if img else '')
    btn=(f'<a class="btn" href="{a["page"]}">Back to {a["name"]}</a>' if a['page'] else '')
    toc=''.join(f'<li><a href="#{s["id"]}">{s["title"]}</a></li>' for s in a['S'])
    main=f'''<div class="wrap docwrap">
<a class="crumb" href="/docs">← All guides</a>
<div class="dochead">{top}<div><span class="eyebrow">{a["tag"]}</span><h1>{"How to use "+a["name"] if a["page"] else a["name"]}</h1></div></div>
<p class="lead">{a["lead"]}</p>
<div class="docbtns"><button class="btn primary" type="button" onclick="document.querySelectorAll('.doc img').forEach(function(i){{i.loading='eager'}});setTimeout(function(){{print()}},300)">Print or save as PDF</button>{btn}</div>
<div class="docgrid"><nav class="toc" aria-label="On this page"><b>On this page</b><ol>{toc}</ol></nav>
<div class="docs">{chr(10).join(sec(s,a["name"]) for s in a["S"])}</div></div></div>'''
    page(f'docs/{k}.html',url,('How to use '+a['name']) if a['page'] else a['name'],a['lead'],main,k if os.path.exists(R+f'og/{k}.jpg') else 'index')
    if not a['page']:continue
    p=R+a['page'][1:]+'.html';s=open(p).read()     # a button on the app's own page
    if f'href="{url}"' not in s:
        b=f'<a class="btn howto" href="{url}">How to use it</a>'
        if k=='stage-designer':
            q='<p>Plan a lighting look on a photo of your own stage.</p></div>';assert q in s;s=s.replace(q,q[:-6]+'</div><!--clip-->'+b.replace('howto','howto sd-howto')+'<!--/clip-->',1)
        else:s=re.sub(r'(<div class="apphead">.*?</div></div>\s*<p class="sub"[^>]*>.*?</p>)',lambda m:m.group(1)+'\n  <p class="howrow">'+b+'</p>',s,count=1,flags=re.S)
        open(p,'w').write(s);print(k,'button',f'href="{url}"' in s)
cats=[];[cats.append(a['cat']) for a in D.A if a['cat'] not in cats]
cards=''.join(f'<h2 class="dcat">{ {"More":"From outside the building","Kids":"Kids pickup","Booth":"Booth Tools"}.get(c,c)}</h2><div class="dlist">'+''.join(f'<a class="dcard" href="/docs/{a["key"]}">'+(f'<img src="{ICO.get(a["ico"],a["ico"])}" alt="">' if a['ico'] else '')+f'<div><b>{a["name"]}</b><span>{a["lead"]}</span></div></a>' for a in D.A if a['cat']==c)+'</div>' for c in cats)
page('docs.html','/docs','Docs: how to use every app','What each Tech Booth app does and how to do it, step by step.',f'''<div class="pagehead"><div class="wrap"><span class="eyebrow"><b></b> Docs</span><h1>How to use everything</h1><p class="lead">What each app does, what every part is for, and how to do it step by step. Every guide can be printed.</p></div></div>
<section style="border-top:0;padding-top:8px"><div class="wrap">{cards}</div></section>''','index')
open(R+'docs.css','w').write('''.howrow{margin:14px 0 0}
.dcat{font-size:20px;margin:30px 0 12px}.dlist{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,330px),1fr));gap:14px}
.dcard{display:flex;gap:16px;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:18px;text-decoration:none;color:inherit}.dcard:hover{border-color:var(--amber)}.dcard img{width:52px;height:52px;border-radius:12px;flex:none}.dcard b{display:block;font-size:18px}.dcard span{color:#B4BBC4;font-size:15px}
.docwrap{padding-top:34px;padding-bottom:70px}.dochead{display:flex;gap:18px;align-items:center;margin:14px 0 10px}.dochead img{width:64px;height:64px;border-radius:14px}.dochead h1{font-size:clamp(28px,4.4vw,44px);margin:4px 0 0;max-width:none}.docwrap .lead{margin:0 0 18px}.docbtns{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:30px}
.docgrid{display:grid;grid-template-columns:250px minmax(0,1fr);gap:44px;align-items:start}nav.toc{display:block;position:sticky;top:84px;margin:0;max-height:calc(100vh - 110px);overflow:auto;width:auto}.toc b{font-size:14px;color:var(--muted)}.toc ol{list-style:none;margin:8px 0 0;padding:0}nav.toc a{display:block;padding:7px 10px;border-radius:8px;font-size:15px;white-space:normal}
section.doc{border:0;padding:0 0 38px;margin:0 0 38px;border-bottom:1px solid var(--line);scroll-margin-top:90px;background:none}section.doc:last-child{border-bottom:0}.doc h2{font-size:27px;margin:0 0 8px}.doc h3{font-size:17px;margin:22px 0 8px}.doc .what{margin:0 0 16px;color:#C6CCD4;font-size:17px;max-width:68ch}
.doc figure{margin:0 0 18px}.doc figure img{display:block;width:100%;height:auto;border:1px solid var(--line);border-radius:12px}.doc figure.tall img{width:auto;max-width:100%;max-height:560px}
.doc ol{counter-reset:d;list-style:none;margin:0;padding:0;display:grid;gap:12px;max-width:760px}.doc ol li{counter-increment:d;position:relative;padding:4px 0 0 46px;min-height:32px}.doc ol li:before{content:counter(d);position:absolute;left:0;top:0;width:32px;height:32px;border-radius:9px;background:#1F252D;color:var(--amber);font-weight:800;display:grid;place-items:center}.doc ol b{font-size:17px}.doc ol span{display:block;color:#B4BBC4;line-height:1.5}.doc ol span b,.doc dd b,.doc p b{font-size:inherit;color:var(--ink)}
.doc dl{margin:0;max-width:820px}.doc dl div{display:grid;grid-template-columns:minmax(130px,220px) 1fr;gap:4px 20px;padding:10px 0;border-top:1px solid var(--line)}.doc dt{font-weight:700}.doc dd{margin:0;color:#B4BBC4}.doc .tip{margin:18px 0 0;padding:12px 16px;border-left:3px solid var(--amber);background:rgba(242,169,59,.08);border-radius:0 10px 10px 0;max-width:760px;color:#D6DBE1}.doc a,.docwrap .what a{color:var(--amber);font-weight:600}
@media (max-width:860px){.docgrid{grid-template-columns:1fr;gap:26px}nav.toc{position:static;max-height:none;order:0;overflow:visible;background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px}}
@media (max-width:560px){.doc dl div{grid-template-columns:1fr}}
@media print{@page{margin:14mm}html,body{background:#fff!important;color:#111!important}header.top,footer,.toc,.docbtns,.crumb{display:none!important}.docwrap{max-width:none;padding:0}.docgrid{display:block}.docwrap *{color:#111!important}.doc h2{font-size:18pt;break-after:avoid}.doc h3{break-after:avoid}.doc ol li:before{background:#eee}.doc li,.doc dl div,.doc figure,.doc .tip{break-inside:avoid}.doc figure img{max-height:95mm;width:auto;max-width:100%}.doc .tip{background:#f4f4f4;border-color:#999}section.doc{padding-bottom:12pt;margin-bottom:12pt;border-color:#ccc}.doc dl div{border-color:#ddd}body{font-size:11pt}.dochead h1{font-size:24pt}}
''')
