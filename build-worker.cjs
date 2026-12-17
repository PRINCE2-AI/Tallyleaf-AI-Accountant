const fs=require('node:fs');
const path=require('node:path');
const files=['index.html','app.js','language.js','finance.js','ledger.js','style.css','leaf.svg','kitchen.svg'];
const assets=Object.fromEntries(files.map(f=>['/'+f,fs.readFileSync('dist/'+f,'utf8')]));
const engine=['ledger','language','finance'].map(f=>fs.readFileSync('dist/'+f+'.js','utf8')).join('\n');
fs.mkdirSync('dist/server',{recursive:true});
fs.writeFileSync('dist/server/index.js',engine+'\nconst assets='+JSON.stringify(assets)+';\n'+fs.readFileSync('worker.mjs','utf8'));
fs.cpSync('drizzle','dist/drizzle',{recursive:true});
console.log('Built worker and schema migrations.');
