const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');let sig='';
const draw=i=>{const H=i.packs.filter(p=>p.help).slice(0,4),h=H.map(p=>`<div class="r"><b>${esc(p.who)} on ${esc(p.name)} needs help</b><button data-n="helpopen" data-b="${p.bus}">Open their sliders</button><button data-n="gotit" data-b="${p.bus}">Got it</button></div>`).join('');if(h!=sig){sig=h;document.querySelector('#l').innerHTML=h}};
mt.onInfo(draw);mt.call('info').then(r=>draw(r.ok));
document.addEventListener('click',e=>{const b=e.target.closest('button');if(b)mt.call(b.dataset.n,b.dataset.b)});
