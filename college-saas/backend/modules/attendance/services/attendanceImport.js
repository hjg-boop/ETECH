'use strict';
const crypto=require('crypto'),XLSX=require('xlsx');
const {newId}=require('../../../services/db/id');
const {fail,serializable}=require('../../operations/services/operations');
const {localClock,dateOnly}=require('./attendanceDayFlow');
const MAX_ROWS=5000,MAX_COLS=16;
const headers={detailed:['RollNumber','Date','Period','SubjectCode','Status'],summary:['RollNumber','SubjectCode','Year','Semester','ClassesHeld','ClassesAttended','DateFrom','DateTo']};
const stable=value=>Array.isArray(value)?value.map(stable):value instanceof Date?value.toISOString():value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])])):value;
const digest=value=>crypto.createHash('sha256').update(JSON.stringify(stable(value))).digest('hex');
const day=value=>new Date(value).toISOString().slice(0,10);
const cell=v=>String(v??'').trim();
const keyOf=(s)=>[s.branchId,s.year,s.semester,s.section,s.subjectId,day(s.date),s.periodNumber].join('|');
const termKey=(studentId,subjectId,year,semester)=>[studentId,subjectId,year,semester].join('|');
const balanceHash=b=>digest([b.studentId,b.subjectId,b.year,b.semester,b.classesHeld,b.classesAttended,b.rangeStart,b.rangeEnd]);
const covered=(balance,date)=>date<=day(balance.rangeEnd)&&(!balance.rangeStart||date>=day(balance.rangeStart));
const yesterday=()=>day(new Date(dateOnly(localClock().day).getTime()-86400000));
function parseDay(input){
 const value=cell(input);
 const m=/^(\d{2})-(\d{2})-(\d{4})$/.exec(value);
 const normalized=m?m[3]+'-'+m[2]+'-'+m[1]:value;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(normalized))throw fail(400,'Use date YYYY-MM-DD or DD-MM-YYYY');
 const d=dateOnly(normalized);
 if(!Number.isFinite(d.getTime())||day(d)!==normalized||normalized<'1900-01-01')throw fail(400,'Invalid calendar date');
 return normalized;
}
function integer(v,min,max,label){
 if(!/^\d+$/.test(cell(v)))throw fail(400,label+' must be a whole number');
 const n=Number(v);if(!Number.isSafeInteger(n)||n<min||n>max)throw fail(400,label+' out of range');return n;
}
// Limit decompression declared by the ZIP central directory before SheetJS opens an XLSX.
function zipBudget(buffer){
 let e=-1;
 for(let i=buffer.length-22;i>=Math.max(0,buffer.length-65557);i--)if(buffer.readUInt32LE(i)===0x06054b50){e=i;break;}
 if(e<0)throw fail(400,'Invalid Excel archive');
 const count=buffer.readUInt16LE(e+10),size=buffer.readUInt32LE(e+12),offset=buffer.readUInt32LE(e+16);
 if(count>500||offset+size>e)throw fail(400,'Excel archive exceeds safety limits');
 let total=0,pos=offset;
 for(let i=0;i<count;i++){
   if(pos+46>e||buffer.readUInt32LE(pos)!==0x02014b50)throw fail(400,'Invalid Excel archive');
   total+=buffer.readUInt32LE(pos+24);
   if(total>32*1024*1024)throw fail(400,'Expanded Excel workbook exceeds 32 MB');
   pos+=46+buffer.readUInt16LE(pos+28)+buffer.readUInt16LE(pos+30)+buffer.readUInt16LE(pos+32);
 }
}
function parseFile(file,kind){
 if(!headers[kind])throw fail(400,'Choose detailed or summary import');
 if(!file)throw fail(400,'Upload an Excel or CSV file');
 if(/\.xlsx$/i.test(file.originalname))zipBudget(file.buffer);
 let book,sheet,rows;
 try{
   book=XLSX.read(file.buffer,{type:'buffer',raw:true,sheetRows:MAX_ROWS+2,cellFormula:true,cellDates:false});
   sheet=book.Sheets[book.SheetNames[0]];
   if(!sheet||!sheet['!ref'])throw Error();
   const bounds=XLSX.utils.decode_range(sheet['!fullref']||sheet['!ref']);
   if(bounds.e.r>=MAX_ROWS+1||bounds.e.c>=MAX_COLS)throw fail(400,'Maximum 5000 data rows and 16 columns');
   rows=XLSX.utils.sheet_to_json(sheet,{header:1,defval:'',raw:true,blankrows:true});
 }catch(error){if(error.statusCode)throw error;throw fail(400,'Cannot read spreadsheet');}
 const cols=rows.shift()?.map(v=>cell(v).toLowerCase())||[];
 const required=headers[kind].filter(h=>!['DateFrom','DateTo'].includes(h)).map(h=>h.toLowerCase());
 if(required.some(h=>!cols.includes(h))||new Set(cols.filter(Boolean)).size!==cols.filter(Boolean).length)throw fail(400,'Missing or duplicate required column headers; use the template');
 const out=[];
 rows.forEach((r,i)=>{
   if(r.every(v=>cell(v)===''))return;
   const values={},formula=[];let tooLong=false;
   cols.forEach((h,j)=>{if(h){const value=cell(r[j]);if(value.length>200)tooLong=true;values[h]=value.slice(0,200);if(sheet[XLSX.utils.encode_cell({r:i+1,c:j})]?.f)formula.push(h);}});
   // Roll numbers must be text; avoid guessing a leading-zero value lost in Excel.
   const rollColumn=cols.indexOf('rollnumber');
   const numericRoll=typeof r[rollColumn]==='number';
   out.push({row:i+2,values,parseError:tooLong?'Cell exceeds 200 characters':formula.length?'Spreadsheet formulas are not allowed':numericRoll?'RollNumber must be stored as text':null});
 });
 if(!out.length||out.length>MAX_ROWS)throw fail(400,'Upload between 1 and 5000 data rows');
 return out;
}
function audit(tx,tenantId,actor,action,id,meta){
 return tx.auditLog.create({data:{id:newId(),tenantId,userId:actor,action,module:'attendance',entityType:'AttendanceImportBatch',entityId:id||null,meta}});
}
async function validate(db,tenantId,kind,rows,replaceLive,endDefault){
 const errors=[],valid=[],bad=new Set();
 const reject=(r,reason)=>{if(!bad.has(r.row)){bad.add(r.row);errors.push({row:r.row,values:r.values,reason});}};
 const rolls=[...new Set(rows.map(r=>r.values.rollnumber))],codes=[...new Set(rows.map(r=>r.values.subjectcode))];
 const [students,subjects]=await Promise.all([
   db.student.findMany({where:{tenantId,rollNumber:{in:rolls}},select:{id:true,rollNumber:true,branchId:true,year:true,semester:true,section:true,studentStatus:true,branch:{select:{code:true,termsPerYear:true,totalYears:true}}}}),
   db.subject.findMany({where:{tenantId,subjectCode:{in:codes}},select:{id:true,subjectCode:true,branchId:true,year:true,semester:true}})
 ]);
 const studentMap=new Map(students.map(s=>[s.rollNumber,s]));
 const subjectMap=new Map(subjects.map(s=>[[s.subjectCode,s.branchId,s.year,s.semester].join('|'),s]));
 const seen=new Map();
 for(const r of rows){
   try{
     if(r.parseError)throw fail(400,r.parseError);
     const v=r.values,s=studentMap.get(v.rollnumber);
     if(!s||!['active','detained'].includes(s.studentStatus))throw fail(400,'RollNumber not found in active enrollment in this college');
     const yr=kind==='summary'||v.year?integer(v.year,1,8,'Year'):s.year;
     const sem=kind==='summary'||v.semester?integer(v.semester,1,24,'Semester'):s.semester;
     if(yr!==s.year||sem!==s.semester||(v.branchcode&&v.branchcode!==s.branch.code)||(v.section&&v.section!==s.section))throw fail(400,'Student is not enrolled in the specified branch, year, term or section');
     const subject=subjectMap.get([v.subjectcode,s.branchId,yr,sem].join('|'));
     if(!subject)throw fail(400,'SubjectCode not mapped to this student’s enrolled branch and term');
     const core={studentId:s.id,subjectId:subject.id,branchId:s.branchId,year:yr,semester:sem,section:s.section};
     let item,unique;
     if(kind==='detailed'){
       const date=parseDay(v.date);if(date>endDefault)throw fail(400,'Only past dates before today can be imported');
       const periodNumber=integer(v.period,1,30,'Period');
       const status={p:'present',present:'present',a:'absent',absent:'absent',l:'late',late:'late'}[v.status.toLowerCase()];
       if(!status)throw fail(400,'Status must be P, A or L (Present, Absent, Late)');
       item={...core,date,periodNumber,status};unique=[s.id,date,periodNumber].join('|');
     }else{
       const classesHeld=integer(v.classesheld,1,10000,'ClassesHeld'),classesAttended=integer(v.classesattended,0,classesHeld,'ClassesAttended');
       const rangeStart=v.datefrom?parseDay(v.datefrom):null,rangeEnd=v.dateto?parseDay(v.dateto):endDefault;
       if(rangeEnd>endDefault||(rangeStart&&rangeStart>rangeEnd))throw fail(400,'Date range must end in the past and start before or on its end');
       item={...core,classesHeld,classesAttended,rangeStart,rangeEnd};unique=termKey(s.id,subject.id,yr,sem);
     }
     if(seen.has(unique)){reject(seen.get(unique),'Duplicate row in this file');throw fail(400,'Duplicate row in this file');}
     seen.set(unique,r);valid.push({row:r,...item});
   }catch(error){if(!error.statusCode)throw error;reject(r,error.message);}
 }
 const subjectIds=[...new Set(valid.map(v=>v.subjectId))],studentIds=[...new Set(valid.map(v=>v.studentId))];
 const [balances,sessions]=await Promise.all([
   db.attendanceOpeningBalance.findMany({where:{tenantId,studentId:{in:studentIds},subjectId:{in:subjectIds}}}),
   db.attendanceSession.findMany({where:{tenantId,branchId:{in:[...new Set(valid.map(v=>v.branchId))]},...(kind==='detailed'?{date:{in:[...new Set(valid.map(v=>v.date))].map(dateOnly)}}:{subjectId:{in:subjectIds},date:{lte:dateOnly(endDefault)}})},select:{id:true,tenantId:true,subjectId:true,branchId:true,year:true,semester:true,section:true,date:true,periodNumber:true,source:true,importBatchId:true,importedById:true,importedAt:true,markedById:true,records:true,updatedAt:true,_count:{select:{earlierLateEvents:true,laterLateEvents:true}}},take:100001})
 ]);
 if(sessions.length>100000)throw fail(400,'Narrow this import to a smaller class or date range');
 const balanceMap=new Map(balances.map(b=>[termKey(b.studentId,b.subjectId,b.year,b.semester),b]));
 const sessionMap=new Map(sessions.map(s=>[keyOf(s),s]));
 const coveredRecords=new Map(),periodRecords=new Map();
 for(const s of sessions)for(const rec of s.records||[]){
   const key=termKey(rec.student,s.subjectId,s.year,s.semester);
   if(!coveredRecords.has(key))coveredRecords.set(key,[]);
   coveredRecords.get(key).push(day(s.date));
   const pk=[rec.student,day(s.date),s.periodNumber].join('|');
   if(!periodRecords.has(pk))periodRecords.set(pk,new Set());
   periodRecords.get(pk).add(keyOf(s));
 }
 const groups=new Map(),opening=[];
 for(const item of valid){
   if(bad.has(item.row.row))continue;
   const balance=balanceMap.get(termKey(item.studentId,item.subjectId,item.year,item.semester));
   if(kind==='summary'){
     if(balance){reject(item.row,'An opening balance already exists for this student, subject and term');continue;}
     if((coveredRecords.get(termKey(item.studentId,item.subjectId,item.year,item.semester))||[]).some(date=>covered(item,date))){
       reject(item.row,'Opening balance overlaps existing recorded attendance; choose a non-overlapping date range');continue;
     }
     const {row,branchId,section,...data}=item;opening.push(data);continue;
   }
   const key=keyOf(item);
   if(balance&&covered(balance,item.date)){reject(item.row,'Date overlaps a historical opening balance');continue;}
   if([...(periodRecords.get([item.studentId,item.date,item.periodNumber].join('|'))||[])].some(k=>k!==key)){reject(item.row,'A different recorded subject already exists for this student and period');continue;}
   if(!groups.has(key))groups.set(key,{rows:[],existing:sessionMap.get(key)||null,session:{branchId:item.branchId,subjectId:item.subjectId,year:item.year,semester:item.semester,section:item.section,date:item.date,periodNumber:item.periodNumber},records:[]});
   const group=groups.get(key);group.rows.push(item.row);group.records.push({student:item.studentId,status:item.status});
 }
 for(const [key,g] of groups){
   if(!g.existing)continue;
   let reason;
   if(g.existing.source!=='live')reason='This session is already imported; undo its original batch first';
   else if(!replaceLive)reason='Live session exists; enable explicit replacement to replace it';
   else if(g.session.date>=endDefault)reason='Yesterday’s live sessions are still in the parent alert correction window; wait one day before replacement';
   else if(g.existing._count.earlierLateEvents||g.existing._count.laterLateEvents)reason='Live session has late-arrival history and cannot safely be replaced';
   else if((g.existing.records||[]).some(r=>r.status==='excused'))reason='Live session contains approved leave and cannot safely be replaced';
   else if((g.existing.records||[]).some(r=>!g.records.some(n=>n.student===r.student)))reason='Replacement must include every student already recorded in the live session';
   if(reason){g.rows.forEach(r=>reject(r,reason));groups.delete(key);}
 }
 const plan={groups:[...groups.values()].map(({rows,...g})=>g),opening};
 const fingerprint=digest({groups:plan.groups.map(g=>({session:g.session,records:g.records,existing:g.existing?.id||null,revision:g.existing?.updatedAt||null})),opening});
 return {errors:errors.sort((a,b)=>a.row-b.row),plan,fingerprint,total:rows.length,accepted:rows.length-errors.length,rejected:errors.length,replacements:plan.groups.filter(g=>g.existing).length};
}
async function preview(tenantId,actor,kind,rows,replaceLive){
 const endDefault=yesterday(),hash=digest([kind,rows.map(r=>r.values)]);
 return serializable(async tx=>{
   const committed=await tx.attendanceImportBatch.findFirst({where:{tenantId,digest:hash,status:'committed'},select:{id:true,rowCount:true}});
   if(committed)return {alreadyImported:true,batchId:committed.id,total:committed.rowCount,accepted:committed.rowCount,rejected:0,errors:[]};
   const result=await validate(tx,tenantId,kind,rows,replaceLive,endDefault);
   let batchId=null;
   if(!result.rejected){
     batchId=newId();
     await tx.attendanceImportBatch.create({data:{id:batchId,tenantId,kind,digest:hash,status:'preview',replaceLive,importedById:actor,rowCount:rows.length,input:{rows,endDefault},previewFingerprint:result.fingerprint}});
   }
   await audit(tx,tenantId,actor,'Attendance import preview',batchId,{kind,total:result.total,rejected:result.rejected,replaceLive});
   return {batchId,total:result.total,accepted:result.accepted,rejected:result.rejected,replacements:result.replacements,errors:result.errors,samples:rows.slice(0,10).map(r=>r.values)};
 },{timeout:60000});
}
async function commit(tenantId,actor,batchId){
 // A concurrent commit can hit the unique session key after taking an older
 // serializable snapshot. Retry the entire transaction, never just the insert.
 for(let attempt=0;attempt<3;attempt++){
 try{return await serializable(async tx=>{
   await tx.$queryRaw`SELECT id FROM tenants WHERE id=${tenantId} FOR UPDATE`;
   const batch=await tx.attendanceImportBatch.findFirst({where:{tenantId,id:batchId}});
   if(!batch)throw fail(404,'Import preview not found');
   if(batch.status==='committed')return {batchId,total:batch.rowCount,imported:batch.rowCount,rejected:0,alreadyImported:true};
   if(batch.status!=='preview'||batch.importedById!==actor)throw fail(409,'Create a new preview before importing');
   if(Date.now()-batch.createdAt.getTime()>24*3600000)throw fail(409,'Preview expired. Upload the file again.');
   const duplicate=await tx.attendanceImportBatch.findFirst({where:{tenantId,digest:batch.digest,status:'committed'}});
   if(duplicate)return {batchId:duplicate.id,total:duplicate.rowCount,imported:duplicate.rowCount,rejected:0,alreadyImported:true};
   const validation=await validate(tx,tenantId,batch.kind,batch.input.rows,batch.replaceLive,batch.input.endDefault);
   if(validation.rejected||validation.fingerprint!==batch.previewFingerprint)throw fail(409,'Attendance or enrollment changed after preview. Preview again.');
   const now=new Date(),snapshot={sessions:[],balances:[]};
   const creates=[];
   for(const g of validation.plan.groups){
     const meta={source:'import',importBatchId:batchId,importedById:actor,importedAt:now,markedById:actor,records:g.records,updatedAt:now};
     const id=g.existing?.id||newId();
     if(g.existing)await tx.attendanceSession.update({where:{tenantId_id:{tenantId,id}},data:meta});
     else creates.push({id,tenantId,...g.session,date:dateOnly(g.session.date),...meta});
     snapshot.sessions.push({id,revision:now.toISOString(),hash:digest(g.records),prior:g.existing?{source:g.existing.source,importBatchId:g.existing.importBatchId,importedById:g.existing.importedById,importedAt:g.existing.importedAt,markedById:g.existing.markedById,records:g.existing.records}:null});
   }
   if(creates.length)await tx.attendanceSession.createMany({data:creates});
   if(validation.plan.opening.length){
     const balances=validation.plan.opening.map(o=>({...o,id:newId(),tenantId,rangeStart:o.rangeStart?dateOnly(o.rangeStart):null,rangeEnd:dateOnly(o.rangeEnd),importBatchId:batchId,importedById:actor,importedAt:now,updatedAt:now}));
     await tx.attendanceOpeningBalance.createMany({data:balances});
     snapshot.balances=balances.map(b=>({id:b.id,revision:now.toISOString(),hash:balanceHash(b)}));
   }
   await tx.attendanceImportBatch.update({where:{tenantId_id:{tenantId,id:batchId}},data:{status:'committed',importedAt:now,undoSnapshot:JSON.parse(JSON.stringify(snapshot)),input:{}}});
   await audit(tx,tenantId,actor,'Attendance import committed',batchId,{kind:batch.kind,rows:batch.rowCount,replacements:validation.replacements});
   return {batchId,total:batch.rowCount,imported:batch.rowCount,rejected:0,alreadyImported:false};
 },{timeout:60000});}catch(error){if(error.code!=='P2002')throw error;}
 }
 throw fail(409,'Attendance changed during import. Preview again.');
}
async function undo(tenantId,actor,batchId){
 return serializable(async tx=>{
   await tx.$queryRaw`SELECT id FROM tenants WHERE id=${tenantId} FOR UPDATE`;
   const batch=await tx.attendanceImportBatch.findFirst({where:{tenantId,id:batchId}});
   if(!batch)throw fail(404,'Import batch not found');
   if(batch.status==='undone')return {batchId,alreadyUndone:true};
   if(batch.status!=='committed'||!batch.undoSnapshot)throw fail(409,'Only committed imports can be undone');
   const snapshot=batch.undoSnapshot;
   const sessions=await tx.attendanceSession.findMany({where:{tenantId,importBatchId:batchId},include:{_count:{select:{earlierLateEvents:true,laterLateEvents:true}}}});
   const balances=await tx.attendanceOpeningBalance.findMany({where:{tenantId,importBatchId:batchId}});
   const sm=new Map(sessions.map(s=>[s.id,s])),bm=new Map(balances.map(b=>[b.id,b]));
   if(sessions.length!==snapshot.sessions.length||balances.length!==snapshot.balances.length||snapshot.sessions.some(r=>{const s=sm.get(r.id);return !s||s.source!=='import'||s.updatedAt.toISOString()!==r.revision||digest(s.records)!==r.hash||s._count.earlierLateEvents||s._count.laterLateEvents;})||snapshot.balances.some(r=>{const b=bm.get(r.id);return !b||b.updatedAt.toISOString()!==r.revision||(r.hash&&balanceHash(b)!==r.hash);}))throw fail(409,'Imported records have been edited or removed since import. Undo is blocked.');
   for(const s of snapshot.sessions.filter(s=>s.prior))await tx.attendanceSession.update({where:{tenantId_id:{tenantId,id:s.id}},data:s.prior});
   await tx.attendanceSession.deleteMany({where:{tenantId,importBatchId:batchId}});
   await tx.attendanceOpeningBalance.deleteMany({where:{tenantId,importBatchId:batchId}});
   await tx.attendanceImportBatch.update({where:{tenantId_id:{tenantId,id:batchId}},data:{status:'undone',undoneAt:new Date(),undoSnapshot:null}});
   await audit(tx,tenantId,actor,'Attendance import undone',batchId,{rows:batch.rowCount});
   return {batchId,alreadyUndone:false};
 },{timeout:60000});
}
module.exports={headers,parseFile,preview,commit,undo,covered,termKey,MAX_ROWS};
