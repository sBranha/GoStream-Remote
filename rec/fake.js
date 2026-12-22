const fs=require('fs'),path=require('path');let s=fs.readFileSync(path.join(__dirname,'../test/fake-gostream.js'),'utf8');
s=s.replace("1: 'In 1', 2: 'In 2', 3: 'In 3', 4: 'In 4'","1: 'Wide', 2: 'Stage left', 3: 'Drums', 4: 'Speaker'").replace("5001: 'MP 1', 5002: 'MP 2'","5001: 'Countdown', 5002: 'Logo'").replace(/6001: 'Multi Source'/g,"6001: 'Multi'");
s=s.replace(/const SHORT = \{[^}]*\}/,"const SHORT = { 1:'WIDE',2:'STAGE L',3:'DRUMS',4:'SPEAKER',4001:'SLIDES',4002:'PIANO',4003:'CHOIR',4004:'CROWD',5001:'COUNT',5002:'LOGO',6001:'MULTI' }").replace("4001: 'AUX 1', 4002: 'AUX 2', 4003: 'AUX 3', 4004: 'AUX 4'","4001: 'Slides', 4002: 'Piano', 4003: 'Choir', 4004: 'Crowd'");
fs.writeFileSync(path.join(__dirname,'../test/fake-rec.js'),s);
require('../test/fake-rec.js').createFake({name:'Main stage',type:2}).listen(19010).then(()=>console.log('listening'));
