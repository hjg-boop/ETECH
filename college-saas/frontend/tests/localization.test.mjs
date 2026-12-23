import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tr, TELUGU_UI } from '../src/utils/language.js';
const missing=[];
for(const role of ['student','parent','faculty','accountant']){
 const folder=path.resolve('src/features',role,'pages');
 for(const file of fs.readdirSync(folder).filter(f=>f.endsWith('.jsx'))){
  const source=fs.readFileSync(path.join(folder,file),'utf8');
  for(const match of source.matchAll(/<LocalizedText>([^<{}]+)<\/LocalizedText>/g)){
   const text=match[1].replaceAll('&amp;','&').replaceAll('&gt;','>').replaceAll('&lt;','<');
   if(tr(text,'te')===text)missing.push(`${role}/${file}: ${text}`);
  }
 }
}
assert.deepEqual(missing,[], 'Every literal LocalizedText must have a Telugu translation');
for(const [key,value] of Object.entries(TELUGU_UI))assert.ok(value.trim(),key);
assert.equal(tr('Student','en'),'Student');
assert.equal(tr('Example student name','te'),'Example student name');
assert.match(tr('· Academic year','te'),/విద్యా సంవత్సరం/);
const staffProfile = fs.readFileSync(new URL('../src/features/staff/pages/StaffMyProfile.jsx', import.meta.url),'utf8');
const profileKeys = [...staffProfile.matchAll(/\bt\("([^"]+)"\)/g)].map(match=>match[1]);
assert.deepEqual(profileKeys.filter(key=>tr(key,'te')===key), [], 'New staff profile literal keys require Telugu translations');
console.log('Telugu literal key coverage passed for four role directories. Dynamic/server messages require separate coverage.');
for(const key of ['Fee due','Nothing due','Upload','Payment collected','Waiting for signal','Invalid payment signature','Payment is not confirmed','Profile updated','No notices yet.','Update Attendance','Installment schedule created','ERP Data Migration'])assert.notEqual(tr(key,'te'),key);
assert.match(tr('Payment exceeds the outstanding balance of Rs. 120.25','te'),/120\.25/);
assert.match(tr('Tuition is already fully paid.','te'),/Tuition.*చెల్లించారు/);

// Coverage of the new explicit static and parameterized labels across source files.
import { formatMessage, localizeApiError } from '../src/utils/language.js';
import { SIDEBAR_LINKS } from '../src/utils/sidebarLinks.js';
const sourceKeys=new Set();
function collect(dir){
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    const file=path.join(dir,entry.name);
    if(entry.isDirectory())collect(file);
    else if(entry.name.endsWith('.jsx')){
      const content=fs.readFileSync(file,'utf8');
      for(const m of content.matchAll(/<(?:UiText|LocalizedText)>([^<{}]+)<\/(?:UiText|LocalizedText)>/g))
        sourceKeys.add(m[1].replaceAll('&amp;','&').replaceAll('&gt;','>').replaceAll('&lt;','<').replaceAll('&#123;','{').replaceAll('&#125;','}').trim().replace(/\s+/g,' '));
      for(const m of content.matchAll(/\b(?:uiTranslate|uiMessage|translate|translateMessage)\(("(?:[^"\\]|\\.)*")/g))
        sourceKeys.add(JSON.parse(m[1]));
    }
  }
}
collect(path.resolve('src'));
for(const links of Object.values(SIDEBAR_LINKS))for(const {label,group} of links){sourceKeys.add(label);if(group)sourceKeys.add(group);}
const unlocalized=[...sourceKeys].filter(key=>/[a-zA-Z]{2}/.test(key)&&tr(key,'te')===key&&!['UPI','INR','PDF','CSV','Excel','Razorpay','Cashfree','PayU','B.Tech','M.Tech','MBA','SGPA','CGPA','OTP','HOD'].includes(key.trim()));
assert.deepEqual(unlocalized,[],'Explicit UI and parameterized label keys must have Telugu translations');
assert.equal(formatMessage('Hi, {0}',['Ananya'],'en'),'Hi, Ananya');
assert.equal(formatMessage('Hi, {0}',['Ananya'],'te'),'నమస్కారం, Ananya');
assert.match(formatMessage('Choose a period for {0} to review attendance.',['2026-12-20'],'te'),/2026-12-20.*హాజరు/);
assert.match(localizeApiError('You are not assigned to teach this subject for this class','te',403),/కేటాయింపు లేదు/);
assert.match(localizeApiError('Unknown backend detail','te',409),/రికార్డు మారింది.*Unknown backend detail/);
assert.equal(localizeApiError('Unknown backend detail','en',409),'Unknown backend detail');
assert.equal(tr('constructor','te'),'constructor','Dictionary must not read inherited prototype properties');
console.log('Telugu static, dynamic-template and sidebar key coverage:',sourceKeys.size,'explicit keys; unknown API errors receive Telugu guidance and original detail.');
