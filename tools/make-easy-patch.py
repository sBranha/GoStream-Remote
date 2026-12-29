# Turns the Easy Patch page we work on into site/easy-patch.html:  make-easy-patch.py <easy-patch.html>
# Nothing people type or drop in leaves their computer: setups go in the browser's own storage and files save as downloads.
import re,sys,os
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','site')+'/'
s=open(sys.argv[1],encoding='utf-8').read()
s=re.sub(r'<title>.*?</title>\n?','',s,count=1);s=re.sub(r'<meta name="claude:[^>]*>\n?','',s)
D='Pick your Behringer or Midas board and digital snake, and see where every cable goes, what to buy, and what to set. Free, in your browser.'
icon=re.search(r'<link rel="icon"[^>]*>',open(R+'sound.html',encoding='utf-8').read()).group(0)
head=f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Easy Patch — Tech Booth Apps</title>
<meta name="description" content="{D}">
<meta name="theme-color" content="#0F1216">
{icon}
<!--og--><link rel="canonical" href="https://techboothapps.com/easy-patch">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Tech Booth Apps">
<meta property="og:url" content="https://techboothapps.com/easy-patch">
<meta property="og:title" content="Easy Patch — Tech Booth Apps">
<meta property="og:description" content="{D}">
<meta property="og:image" content="https://techboothapps.com/og/easy-patch.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Easy Patch. See where every cable goes">
<meta name="twitter:card" content="summary_large_image"><!--/og-->
<style>body{{margin:0}}@media(min-width:1240px){{.tapmore{{display:none}}}}.tba{{display:flex;flex-wrap:wrap;gap:4px 18px;justify-content:space-between;padding:10px 16px;background:#161A20;color:#9AA3AE;font:14px/1.5 Inter,"Segoe UI",Arial,sans-serif}}.tba a{{color:#E8EAED;font-weight:600}}@media print{{.tba{{display:none}}}}</style>
<script>window.claude={{use:function(n){{return Promise.resolve(n!='downloads'?null:{{save:function(f){{var a=document.createElement('a'),u=URL.createObjectURL(new Blob([f.data],{{type:/html$/.test(f.filename)?'text/html':'application/octet-stream'}}));a.href=u;a.download=f.filename;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){{URL.revokeObjectURL(u)}},60000);return Promise.resolve()}}}})}}}};</script>
</head>
<body>
<div class="tba"><a href="/sound">← Tech Booth Apps</a><span>Your setups and files stay on your device. Not made by Behringer or Midas. <a href="/contact">Tell me if something’s wrong</a></span></div>
'''
tail='''
<script>window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };</script>
<script defer src="/_vercel/insights/script.js"></script>
</body>
</html>
'''
open(R+'easy-patch.html','w',encoding='utf-8').write(head+s+tail)
