const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('crypto'),XLSX=require('xlsx');
test('historical attendance import: preview, atomic commit, summaries, replacement/undo, no alerts, two tenant isolation',async t=>{
 assert.equal(process.env.CONFIRM_DISPOSABLE_POSTGRES,'YES');
 process.env.NODE_ENV='test';process.env.JWT_SECRET=crypto.randomBytes(32).toString('hex');
 const db=require('../../services/db/prisma'),app=require('../../server'),sign=require('../../utils/generateToken'),{newId}=require('../../services/db/id');
 const {dateOnly,localClock}=require('../../modules/attendance/services/attendanceDayFlow'),{processTenant}=require('../../modules/attendance/services/attendanceDayScheduler');
 const fixtures=[];
 for(let n=0;n<2;n++){
   const id=newId(),slug='historical-'+id,tenant=await db.tenant.create({data:{id,slug,name:'Synthetic college '+n,status:'active',plan:'enterprise'}});
   await db.collegeSettings.create({data:{tenantId:id,alerts:{parentAbsenceAlerts:true,parentChannel:'sms',absenceCutoff:'17:00'}}});
   const department=await db.department.create({data:{id:newId(),tenantId:id,name:'Engineering',code:'ENG'}});
   const branch=await db.branch.create({data:{id:newId(),tenantId:id,departmentId:department.id,name:'CSE',code:'CSE'}});
   const user=(role,suffix)=>db.user.create({data:{id:newId(),tenantId:id,role,name:'Synthetic '+suffix,email:suffix+'@example.invalid',password:'unusable',...(role==='hod'?{departmentId:department.id}:{})}});
   const admin=await user('admin','admin'),teacher=await user('faculty','faculty'),parent=await user('parent','parent'),hod=await user('hod','hod');
   const faculty=await db.faculty.create({data:{id:newId(),tenantId:id,userId:teacher.id,employeeId:'T1',departmentId:department.id}});
   const subject=await db.subject.create({data:{id:newId(),tenantId:id,departmentId:department.id,branchId:branch.id,subjectName:'Maths',subjectCode:'MATH',year:1,semester:1,facultyId:faculty.id}});
   const studentUser=await user('student','student'),student=await db.student.create({data:{id:newId(),tenantId:id,userId:studentUser.id,branchId:branch.id,rollNumber:n===0?'001':'002',year:1,semester:1,parentPhone:'900000000'+n}});
   await db.parentChild.create({data:{tenantId:id,parentId:parent.id,studentId:student.id}});
   await db.messagingConsent.create({data:{tenantId:id,studentId:student.id,channel:'sms',granted:true,recordedBy:parent.id}});
   fixtures.push({...tenant,admin,teacher,studentUser,parent,hod,faculty,branch,subject,student});
 }
 const [a,b]=fixtures;
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 t.after(async()=>{await new Promise(r=>server.close(r));await db.$disconnect();});
 async function call(x,u,path,body,method=body?'POST':'GET',raw=false){
   const headers={'X-Tenant':x.slug,Authorization:'Bearer '+sign(u.id,u.role,x.id,{version:u.tokenVersion})};
   if(body&&!(body instanceof FormData))headers['Content-Type']='application/json';
   const res=await fetch('http://127.0.0.1:'+server.address().port+'/api'+path,{method,headers,body:body instanceof FormData?body:body?JSON.stringify(body):undefined});
   return {status:res.status,data:raw?Buffer.from(await res.arrayBuffer()):await res.json()};
 }
 const upload=(x,kind,csv,replace=false,u=x.admin,excel=false)=>{
   const form=new FormData();form.set('kind',kind);form.set('replaceLive',String(replace));
   form.set('file',new Blob([csv],{type:excel?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'text/csv'}),excel?'attendance.xlsx':'attendance.csv');
   return call(x,u,'/attendance/imports/preview',form);
 };
 const detail='RollNumber,Date,Period,SubjectCode,Status\n',summary='RollNumber,SubjectCode,Year,Semester,ClassesHeld,ClassesAttended,DateFrom,DateTo\n';
 const commit=(x,id,u=x.admin)=>call(x,u,'/attendance/imports/'+id+'/commit',{}),undo=(x,id)=>call(x,x.admin,'/attendance/imports/'+id+'/undo',{});
 const live=async (x,date,period,status='present')=>db.attendanceSession.create({data:{id:newId(),tenantId:x.id,branchId:x.branch.id,subjectId:x.subject.id,year:1,semester:1,section:'A',date:dateOnly(date),periodNumber:period,markedById:x.teacher.id,records:[{student:x.student.id,status}]}});
 // B has same subject but a different roll; A cannot borrow it.
 const before=await upload(a,'detailed',detail+'002,2026-01-01,1,MATH,P\n001,2026-02-30,1,MATH,P\n001,2099-01-01,1,MATH,P\n001,2026-01-01,1,UNKNOWN,P\n001,2026-01-02,1,MATH,P\n001,2026-01-02,1,MATH,A');
 assert.equal(before.status,200,JSON.stringify(before.data));assert.equal(before.data.data.rejected,6);assert.equal(before.data.data.batchId,null);
 assert.equal(await db.attendanceSession.count({where:{tenantId:a.id}}),0);
 const p=await upload(a,'summary',summary+'001,MATH,1,1,10,8,01-01-2026,15-01-2026');
 assert.equal(p.status,200,JSON.stringify(p.data));assert.equal(p.data.data.rejected,0,JSON.stringify(p.data));
 const balanceBatch=p.data.data.batchId;assert.ok(balanceBatch);
 assert.equal(await db.attendanceOpeningBalance.count({where:{tenantId:a.id}}),0);
 assert.equal((await commit(b,balanceBatch)).status,404);
 assert.equal((await commit(a,balanceBatch,a.teacher)).status,403);
 assert.equal((await commit(a,balanceBatch)).status,200);
 assert.equal((await commit(a,balanceBatch)).data.data.alreadyImported,true);
 assert.equal((await upload(a,'summary',summary+'001,MATH,1,1,10,8,01-01-2026,15-01-2026')).data.data.alreadyImported,true);
 assert.equal(await db.attendanceOpeningBalance.count({where:{tenantId:a.id}}),1);
 assert.equal(await db.attendanceOpeningBalance.count({where:{tenantId:b.id}}),0);
 assert.equal(await db.attendanceSession.count({where:{tenantId:a.id}}),0);
 assert.equal((await upload(a,'detailed',detail+'001,2026-01-12,1,MATH,P')).data.data.rejected,1);
 const marked=await call(a,a.teacher,'/attendance/update',{branch:a.branch.id,subject:a.subject.id,year:1,semester:1,section:'A',date:'2026-01-12',periodNumber:1,records:[{student:a.student.id,status:'present'}]},'PUT');assert.equal(marked.status,409);
 await live(a,'2026-01-17',1,'present');
 const detailCsv=detail+'001,16-01-2026,1,MATH,L\n001,2026-01-16,2,MATH,A';
 const preview=await upload(a,'detailed',detailCsv);
 assert.equal(preview.status,200,JSON.stringify(preview.data));assert.equal(preview.data.data.rejected,0,JSON.stringify(preview.data));const detailedBatch=preview.data.data.batchId;
 assert.equal(await db.attendanceSession.count({where:{tenantId:a.id,source:'import'}}),0);
 const concurrent=await Promise.all([commit(a,detailedBatch),commit(a,detailedBatch)]);
 assert.ok(concurrent.every(r=>r.status===200),JSON.stringify(concurrent));
 const mine=await call(a,a.studentUser,'/attendance/mine');assert.equal(mine.status,200);assert.equal(mine.data.data.overall,76.9);
 assert.equal(mine.data.data.subjects[0].total,13);assert.equal(mine.data.data.subjects[0].present,10);
 assert.equal(mine.data.data.openingBalances[0].classesHeld,10);assert.equal(mine.data.data.days.length,2);
 assert.ok(mine.data.data.days.some(d=>d.imported));
 const parent=await call(a,a.parent,'/parent/children/'+a.student.id+'/attendance');assert.equal(parent.data.data.overall,76.9);
 const other=await call(b,b.studentUser,'/attendance/mine');assert.equal(other.data.data.overall,0);
 const hod=await call(a,a.hod,'/attendance/department-overview');assert.equal(hod.status,200,JSON.stringify(hod.data));
 const shortage=await call(a,a.admin,'/attendance/reports/shortage.csv?days=all&threshold=99',undefined,'GET',true);
 assert.equal(shortage.status,200);assert.match(shortage.data.toString(),/"10","13","76.9"/);
 assert.equal((await undo(b,detailedBatch)).status,404);
 assert.equal((await undo(a,detailedBatch)).status,200);
 assert.equal(await db.attendanceSession.count({where:{tenantId:a.id,source:'import'}}),0);
 assert.equal((await call(a,a.studentUser,'/attendance/mine')).data.data.overall,81.8);
 // A live record is not replaced without explicit flag, and full snapshot is restored on undo.
 const liveRow=await db.attendanceSession.findFirst({where:{tenantId:a.id,date:dateOnly('2026-01-17')}});
 const replacement=detail+'001,2026-01-17,1,MATH,A';
 assert.equal((await upload(a,'detailed',replacement)).data.data.rejected,1);
 const rep=await upload(a,'detailed',replacement,true);assert.equal(rep.data.data.replacements,1,JSON.stringify(rep.data));
 assert.equal((await commit(a,rep.data.data.batchId)).status,200);
 const changed=await db.attendanceSession.findUnique({where:{id:liveRow.id}});assert.equal(changed.markedById,a.admin.id);assert.equal(changed.records[0].status,'absent');
 assert.equal((await undo(a,rep.data.data.batchId)).status,200);
 const restored=await db.attendanceSession.findUnique({where:{id:liveRow.id}});assert.equal(restored.markedById,a.teacher.id);assert.equal(restored.records[0].status,'present');assert.equal(restored.source,'live');
 // Dry run cannot commit after a concurrent live edit.
 const stale=await upload(a,'detailed',detail+'001,2026-01-18,1,MATH,P');
 await live(a,'2026-01-18',1);
 assert.equal((await commit(a,stale.data.data.batchId)).status,409);
 // Preview/commit real Excel with leading-zero roll text, then reject undo after a later edit.
 const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['RollNumber','Date','Period','SubjectCode','Status'],['001','2026-01-19',1,'MATH','A']]),'Attendance');
 const excel=await upload(a,'detailed',XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),false,a.admin,true);
 assert.equal(excel.data.data.rejected,0,JSON.stringify(excel.data));const excelBatch=excel.data.data.batchId;
 assert.equal((await commit(a,excelBatch)).status,200);
 await db.attendanceSession.updateMany({where:{tenantId:a.id,importBatchId:excelBatch},data:{records:[{student:a.student.id,status:'present'}]}});
 assert.equal((await undo(a,excelBatch)).status,409);
 assert.equal((await upload(b,'summary',summary+'002,MATH,1,1,10,11,,')).data.data.rejected,1);
 // Real XLSX template and bounded large preview.
 const template=await call(a,a.admin,'/attendance/imports/template?kind=summary&format=xlsx',undefined,'GET',true);
 assert.equal(template.status,200);assert.equal(XLSX.read(template.data,{type:'buffer'}).SheetNames[0],'Attendance');
 const rows=Array.from({length:5000},(_,i)=>['002',new Date(Date.UTC(2000,0,1+Math.floor(i/30))).toISOString().slice(0,10),i%30+1,'MATH','P'].join(','));
 const large=await upload(b,'detailed',detail+rows.join('\n'));assert.equal(large.status,200,JSON.stringify(large.data).slice(0,500));assert.equal(large.data.data.accepted,5000);
 assert.equal((await commit(b,large.data.data.batchId)).data.data.imported,5000);
 assert.equal(await db.attendanceSession.count({where:{tenantId:b.id,source:'import'}}),5000);
 assert.equal((await undo(b,large.data.data.batchId)).status,200);
 assert.equal(await db.attendanceSession.count({where:{tenantId:b.id,source:'import'}}),0);
 const tooMany=await upload(b,'detailed',detail+[...rows,rows[0]].join('\n'));assert.equal(tooMany.status,400);
 const yesterday=new Date(dateOnly(localClock().day).getTime()-86400000).toISOString().slice(0,10);
 const recent=await upload(a,'detailed',detail+'001,'+yesterday+',1,MATH,A');assert.equal((await commit(a,recent.data.data.batchId)).status,200);
 const sends=[];await processTenant(a,{now:new Date(localClock().day+'T23:59:00+05:30'),send:async m=>{sends.push(m);return {status:'sent',provider:'stub'};}});
 assert.equal(sends.length,0);
 assert.equal(await db.messageDelivery.count({where:{tenantId:a.id}}),0);
 assert.equal(await db.attendanceDayNotice.count({where:{tenantId:a.id}}),0);
 assert.ok(await db.auditLog.count({where:{tenantId:a.id,action:'Attendance import committed'}}));
 assert.equal((await undo(a,balanceBatch)).status,200);
 assert.equal(await db.attendanceOpeningBalance.count({where:{tenantId:a.id}}),0);
});
