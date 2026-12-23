import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {parse} from '@babel/parser';
const files=[];
function list(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const loc=path.join(dir,e.name);if(e.isDirectory())list(loc);else if(e.name.endsWith('.jsx'))files.push(loc);}}
list('src');
const missed=[];let tables=0,rowButtons=0,dataActions=0;
const tag=n=>n?.type==='JSXElement'?n.openingElement.name.name:null;
function visit(n,parents,fn){if(!n||typeof n!=='object')return;if(Array.isArray(n)){for(const v of n)visit(v,parents,fn);return;}
 if(typeof n.type==='string'){fn(n,parents);parents=[...parents,n];}
 for(const [k,v] of Object.entries(n))if(!['loc','start','end','extra','comments','tokens'].includes(k)&&v&&typeof v==='object')visit(v,parents,fn);
}
for(const file of files){
 const ast=parse(fs.readFileSync(file,'utf8'),{sourceType:'module',plugins:['jsx']});
 visit(ast,[],(n,parents)=>{
   if(tag(n)==='table')tables++;
   if(tag(n)==='button'&&parents.some(p=>tag(p)==='td')){
      rowButtons++;
      if(!parents.some(p=>['TableActions','RowActions','form'].includes(tag(p))))missed.push(file+':'+n.loc.start.line);
   }
   if(n.type==='ObjectExpression'){
      const key=n.properties.find(p=>p.key?.name==='key')?.value?.value;
      const label=n.properties.find(p=>p.key?.name==='label')?.value?.value;
      const render=n.properties.find(p=>p.key?.name==='render')?.value;
      if(render&&/^(action|actions|options|manage)$/i.test(String(label||key))){
        dataActions++;
        if(!/^(actions?)$/i.test(String(key)))missed.push(file+':'+n.loc.start.line+' unmapped DataTable action column');
      }
   }
 });
}
assert.deepEqual(missed,[],'Every explicit table command button must use the shared row action menu or stay in its form');
const component=fs.readFileSync('src/components/ui/TableActions.jsx','utf8');
assert.match(component,/data-confirmation-handled/);
assert.match(component,/window\.confirm\(/);
assert.match(component,/secondary\.length/);
assert.match(component,/ArrowDown/);
assert.match(component,/Escape/);
console.log(`Table action coverage: ${tables} table declarations, ${rowButtons} explicit row buttons, ${dataActions} DataTable action definitions; zero unwrapped command buttons. Read-only data links and form controls remain inline.`);
