import json,os
os.chdir(os.path.dirname(os.path.abspath(__file__)));S='../../site/'
p=open('page.html').read().replace('/*ENGINE*/',open('engine.js').read())
open(S+'voice.html','w').write(p)
open(S+'voice.webmanifest','w').write(json.dumps(dict(name='Voice Changer',short_name='Voices',start_url='/voice',scope='/voice',display='standalone',background_color='#1B1524',theme_color='#1B1524',icons=[dict(src=f'/img/voice-{n}.png',sizes=f'{n}x{n}',type='image/png') for n in(192,512)])))
open(S+'img/voice.svg','w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#FF6A45"/><circle cx="33" cy="38" r="7" fill="#1B1524"/><circle cx="67" cy="38" r="7" fill="#1B1524"/><path d="M22 56h56c0 20-11 30-28 30S22 76 22 56Z" fill="#1B1524"/><path d="M36 76c8-7 20-7 28 0-7 8-21 8-28 0Z" fill="#FFC64B"/></svg>')
