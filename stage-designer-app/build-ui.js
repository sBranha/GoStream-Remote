'use strict';
// The program shows the same Stage Designer as the website: this copies it out of ../site, so there is only one to look after.
const fs = require('fs'), path = require('path');
const site = path.join(__dirname, '..', 'site'), ui = path.join(__dirname, 'ui');
fs.rmSync(ui, { recursive: true, force: true }); fs.mkdirSync(path.join(ui, 'img'), { recursive: true });
['stage-designer.css', 'stage-designer.js', 'stage-gear.js', 'stage-fixtures.js', 'stage-demo.json', 'site.css', 'img/stage-demo.jpg'].forEach((f) => fs.copyFileSync(path.join(site, f), path.join(ui, f)));
let html = fs.readFileSync(path.join(site, 'stage-designer.html'), 'utf8');
html = html.replace(/<script>window\.va =[\s\S]*?insights\/script\.js"><\/script>\s*/, '');   // no visitor counting in the program
html = html.replace(/<!--clip-->[\s\S]*?<!--\/clip-->/, '').replace(/<script defer src="\/clips\.js"><\/script>\s*/, '');   // the clip is for the website
if (/_vercel/.test(html)) throw new Error('visitor counting is still in the page');
fs.writeFileSync(path.join(ui, 'stage-designer.html'), html);
console.log('ui ready');
