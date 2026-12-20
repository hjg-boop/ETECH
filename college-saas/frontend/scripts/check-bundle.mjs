import fs from 'node:fs';
const html=fs.readFileSync('dist/index.html','utf8');
const scripts=[...html.matchAll(/<script[^>]*src="([^"]+\.js)"/g)].map(m=>m[1]);
let total=0;
for(const script of scripts){const bytes=fs.statSync('dist/'+script.replace(/^\//,'')).size;total+=bytes;console.log(`${script}: ${bytes} bytes`);}
if(!scripts.length || total>=500000)throw new Error(`Entry scripts ${total} bytes exceed the 500 KB budget`);
console.log('Entry bundle budget passed (<500,000 uncompressed bytes). Lazy routes are measured separately.');
