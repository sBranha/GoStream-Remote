const UA={'User-Agent':'TechBoothApps-map/1.0 (+https://techboothapps.com)'};
module.exports=async(q,r)=>{const o={};try{const m=await(await fetch('https://api.adsb.lol/v2/mil',{headers:UA})).json();o.all=m.ac.map(x=>[x.hex,x.flight,x.r,x.t,x.desc,x.ownOp,x.lat&&1,x.alt_baro,x.gs]);o.one=m.ac.find(x=>x.lat&&x.gs>150);
const a=m.ac.filter(x=>x.lat&&x.gs>100).slice(0,4).map(x=>x.hex);
for(const h of a)for(const u of [`https://api.adsbdb.com/v0/aircraft/${h}`,`https://hexdb.io/api/v1/aircraft/${h}`,`https://api.planespotters.net/pub/photos/hex/${h}`])try{const z=await fetch(u,{headers:UA,signal:AbortSignal.timeout(6000)}),t=await z.text();o[u]=[z.status,z.headers.get('access-control-allow-origin'),t.slice(0,900)]}catch(e){o[u]=e.message}}catch(e){o.e=e.message}r.status(200).json(o)};
