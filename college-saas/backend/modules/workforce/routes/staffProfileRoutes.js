const router=require('express').Router(),handle=require('express-async-handler');
const db=require('../../../services/db/prisma'),{Prisma}=require('@prisma/client');
const {protect,authorize}=require('../../../middleware/authMiddleware'),{staffRoles}=require('../../../middleware/staffAccess');
const {newId}=require('../../../services/db/id'),{tenantOf,fail,reply,serializable}=require('../../operations/services/operations');
const {effectiveWorkspaces}=require('../services/workspaceGrants'),{balance}=require('../services/leaveBalance');
const {encrypt,decrypt}=require('../../../utils/secretBox');
const {today}=require('../../operations/services/campusWorkflow');
const own=authorize(...staffRoles),staffFilter={in:staffRoles};
const actor=req=>req.user.id;
const date=d=>d.toISOString().slice(0,10);
const money=v=>v?.toFixed(2)||'0.00';
const payrollScope=uid=>({OR:[{staffUserId:uid},{faculty:{userId:uid}}]});
function monthRange(value){
 const month=value||date(today()).slice(0,7);
 if(typeof month!=='string'||!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))throw fail(400,'Choose a valid month');
 const start=new Date(month+'-01T00:00:00Z'),end=new Date(start);end.setUTCMonth(end.getUTCMonth()+1);return {month,start,end};
}
const audit=(tx,req,action,entityId,meta={})=>tx.auditLog.create({data:{id:newId(),tenantId:tenantOf(req),userId:actor(req),role:req.user.role,action,module:'staff_profile',entityType:'StaffProfile',entityId,meta}});
const scope=async req=>{
 const tenantId=tenantOf(req),grants=await effectiveWorkspaces(tenantId,actor(req));
 const principal=grants.get('principal');
 return {team:req.user.role==='admin'||principal?.has('attendance')?'college':req.user.role==='hod'?'department':null,
 salary:req.user.role==='admin'||req.user.role==='accountant'||grants.has('hr_manager')||principal?.has('payroll_review')===true};
};
const filtered=(id,tenantId)=>({id,tenantId,role:staffFilter,status:'active'});
const personalSelect={designation:true,bankLast4:true,identityLast4:true,approvedSalaryRequest:true};
const requestSelect={id:true,userId:true,field:true,displayValue:true,status:true,createdAt:true,reviewedAt:true};
const selectUser={id:true,name:true,phone:true,email:true,photo:true,role:true,department:{select:{name:true}},faculty:{select:{id:true,employeeId:true,designation:true,qualification:true}},staffPersonalProfile:{select:personalSelect}};
router.use(protect,(req,res,next)=>{res.set('Cache-Control','private, no-store');if(req.impersonatedBy)return next(fail(403,'Profile is unavailable in support mode'));next();});
router.get('/mine',own,handle(async(req,res)=>{
 const tenantId=tenantOf(req),uid=actor(req),{month,start,end}=monthRange(req.query.month),year=start.getUTCFullYear(),period={gte:start,lt:end};
 const user=await db.user.findFirst({where:filtered(uid,tenantId),select:selectUser});if(!user)throw fail(404,'Employee not found');
 const [settings,exitCount,terms,changes,shifts,punches,leave,policies,overtime,slip,totals,duties,pending,permissions]=await Promise.all([
   db.collegeSettings.findUnique({where:{tenantId},select:{staffSelfExitEnabled:true}}),
   db.employmentExit.count({where:{tenantId,userId:uid}}),
   db.employmentAction.findMany({where:{tenantId,userId:uid,status:'approved'},orderBy:{createdAt:'desc'},take:20,select:{kind:true,startsOn:true,endsOn:true,probationUntil:true,reference:true,outcome:true}}),
   db.staffProfileChange.findMany({where:{tenantId,userId:uid},select:requestSelect,orderBy:{createdAt:'desc'},take:30}),
   db.staffShift.findMany({where:{tenantId,userId:uid,day:period}}),
   db.staffAttendance.findMany({where:{tenantId,userId:uid,day:period}}),
   db.campusCase.findMany({where:{tenantId,requesterId:uid,kind:'leave',state:'approved',startDate:{lt:end},endDate:{gte:start}},select:{startDate:true,endDate:true,leaveHalfDay:true,leavePolicy:{select:{paid:true,excludeWeekends:true}}}}),
   db.leavePolicy.findMany({where:{tenantId,year},orderBy:{name:'asc'}}),
   db.payrollOvertime.findUnique({where:{tenantId_userId_month:{tenantId,userId:uid,month}},select:{approvedMinutes:true}}),
   db.facultyPayslip.findFirst({where:{tenantId,month,publishedAt:{not:null},...payrollScope(uid)},select:{calculation:true}}),
   db.facultyPayslip.aggregate({where:{tenantId,month:{gte:year+'-01',lte:month},publishedAt:{not:null},...payrollScope(uid)},_sum:{basic:true,allowances:true,deductions:true,netPay:true}}),
   db.examInvigilator.findMany({where:{tenantId,userId:uid,exam:{date:{gte:today()}}},select:{id:true,room:true,exam:{select:{name:true,date:true,time:true}}},orderBy:{exam:{date:'asc'}},take:30}),
   db.approvalCase.count({where:{tenantId,requesterId:uid,status:'pending'}}),scope(req)
 ]);
 const dayMap=new Map(punches.map(p=>[date(p.day),p])),shiftMap=new Map(shifts.map(p=>[date(p.day),p]));
 const leaveDays=[];let taken=0,late=0;const calendar=[];
 for(let d=new Date(start);d<end;d.setUTCDate(d.getUTCDate()+1)){
   const key=date(d),record=dayMap.get(key),shift=shiftMap.get(key),applicable=leave.find(l=>l.startDate<=d&&l.endDate>=d&&!(l.leavePolicy?.excludeWeekends&&[0,6].includes(d.getUTCDay())));
   const leavePart=applicable&&d<=today()?(applicable.leaveHalfDay?.5:1):0;taken+=leavePart;
   if(leavePart)leaveDays.push(key);
   const expected=shift?new Date(key+'T'+shift.startTime+':00+05:30'):null,isLate=!!(expected&&record&&record.checkedInAt>expected);if(isLate)late++;
   calendar.push({day:key,scheduled:!!shift,shift:shift?shift.startTime+'–'+shift.endTime:null,checkedInAt:record?.checkedInAt||null,checkedOutAt:record?.checkedOutAt||null,leave:leavePart,late:isLate,future:d>today()});
 }
 const balances=[];for(const policy of policies){const b=await balance(db,policy,uid);balances.push({name:policy.name,taken:b.approved/2,available:b.available===null?null:b.available/2,reserved:b.reserved/2});}
 const att=slip?.calculation?.attendance;
 const [assignments,timetable]=user.faculty?await Promise.all([
  db.facultyAssignment.findMany({where:{tenantId,facultyId:user.faculty.id},select:{id:true,year:true,semester:true,section:true,subject:{select:{subjectName:true}},branch:{select:{code:true}}},take:200}),
  db.timetableSlot.findMany({where:{tenantId,facultyId:user.faculty.id},select:{id:true,day:true,periodNumber:true,startTime:true,endTime:true,year:true,semester:true,section:true,subject:{select:{subjectName:true}},branch:{select:{code:true}}},orderBy:[{day:'asc'},{periodNumber:'asc'}],take:200})
 ]):[[],[]];
 const latestAppointment=terms.find(t=>['initial','renewal'].includes(t.kind)),probation=terms.find(t=>t.kind==='probation');
 reply(res,'Staff profile',{user,changes,month,exitVisible:!!settings?.staffSelfExitEnabled||exitCount>0,permissions,calendar,attendance:{scheduledDays:shifts.length||null,daysWorked:punches.filter(p=>p.checkedOutAt&&p.checkedOutAt>p.checkedInAt).length,leaveTaken:taken,lateMarks:late,approvedOvertimeMinutes:overtime?.approvedMinutes||0,lossOfPayDays:att?att.scheduledDays-att.paidDays:null,balances},
 salaryYtd:{gross:money((totals._sum.basic||new Prisma.Decimal(0)).plus(totals._sum.allowances||0)),deductions:money(totals._sum.deductions),net:money(totals._sum.netPay)},duties,assignments,timetable,pendingApprovals:pending,documents:{contractEnds:latestAppointment?.endsOn||null,probationEnds:probation?.outcome==='confirmed'||probation?.outcome==='not_confirmed'?null:probation?.probationUntil||latestAppointment?.probationUntil||null,reference:latestAppointment?.reference||null}});
}));
router.patch('/mine/contact',own,handle(async(req,res)=>{
 const phone=String(req.body?.phone??'').trim();if(phone&&!/^\+?[0-9 ()-]{7,20}$/.test(phone))throw fail(400,'Enter a valid phone number');
 const tenantId=tenantOf(req),uid=actor(req);
 await db.$transaction(async tx=>{const changed=await tx.user.updateMany({where:filtered(uid,tenantId),data:{phone:phone||null}});if(!changed.count)throw fail(404,'Employee not found');await audit(tx,req,'Updated staff contact',uid);});
 reply(res,'Contact updated',{});
}));
function normalize(field,value){
 const v=String(value??'').trim();
 if(['name','designation'].includes(field)){if(!v||v.length>100||/[\x00-\x1f]/.test(v))throw fail(400,'Enter text up to 100 characters');return [v,v];}
 if(field==='salary'){if(!/^\d{1,10}(\.\d{1,2})?$/.test(v))throw fail(400,'Enter a valid salary proposal');return [v,new Prisma.Decimal(v).toFixed(2)];}
 if(!['bank_account','identity_number'].includes(field))throw fail(400,'Choose a profile field');
 if(!/^[A-Za-z0-9]{6,30}$/.test(v))throw fail(400,'Use 6 to 30 letters or digits');return [v,'•••• '+v.slice(-4)];
}
router.post('/mine/changes',own,handle(async(req,res)=>{
 const tenantId=tenantOf(req),uid=actor(req),field=req.body?.field,[value,displayValue]=normalize(field,req.body?.value);
 const row=await serializable(async tx=>{
  if(!await tx.user.findFirst({where:filtered(uid,tenantId),select:{id:true}}))throw fail(404,'Employee not found');
  if(await tx.staffProfileChange.findFirst({where:{tenantId,userId:uid,field,status:'pending'}}))throw fail(409,'A request for this field is already pending');
  const id=newId(),created=await tx.staffProfileChange.create({data:{id,tenantId,userId:uid,field,displayValue,requestedEnc:encrypt(value)},select:requestSelect});
  await audit(tx,req,'Requested staff profile change',id,{field});return created;
 });reply(res,'Change submitted for approval',row,201);
}));
router.get('/requests',authorize('admin'),handle(async(req,res)=>{
 const tenantId=tenantOf(req);reply(res,'Profile change requests',await db.staffProfileChange.findMany({where:{tenantId,status:'pending'},select:{...requestSelect,user:{select:{name:true,role:true}}},orderBy:{createdAt:'asc'},take:100}));
}));
router.patch('/requests/:id',authorize('admin'),handle(async(req,res)=>{
 const tenantId=tenantOf(req),decision=req.body?.decision;if(!['approved','rejected'].includes(decision))throw fail(400,'Choose approval or rejection');
 await serializable(async tx=>{
  const change=await tx.staffProfileChange.findFirst({where:{tenantId,id:req.params.id,status:'pending'}});if(!change)throw fail(404,'Pending request not found');
  const target=await tx.user.findFirst({where:filtered(change.userId,tenantId),select:{id:true,faculty:{select:{id:true}}}});if(!target)throw fail(409,'Employee is no longer active');
  if(decision==='approved'){
   const value=decrypt(change.requestedEnc),field=change.field;let patch={};
   if(field==='name')await tx.user.updateMany({where:filtered(target.id,tenantId),data:{name:value}});
   else if(field==='designation'&&target.faculty)await tx.faculty.updateMany({where:{tenantId,id:target.faculty.id,userId:target.id},data:{designation:value}});
   else {if(field==='designation')patch={designation:value};else if(field==='bank_account')patch={bankAccountEnc:encrypt(value),bankLast4:value.slice(-4)};else if(field==='identity_number')patch={identityNumberEnc:encrypt(value),identityLast4:value.slice(-4)};else if(field==='salary')patch={approvedSalaryRequest:new Prisma.Decimal(value)};else throw fail(400,'Unknown change field');
    await tx.staffPersonalProfile.upsert({where:{tenantId_userId:{tenantId,userId:target.id}},create:{tenantId,userId:target.id,...patch},update:patch});}
  }
  await tx.staffProfileChange.update({where:{tenantId_id:{tenantId,id:change.id}},data:{status:decision,reviewedAt:new Date(),reviewedById:actor(req),requestedEnc:null}});
  await audit(tx,req,'Reviewed staff profile change',change.id,{field:change.field,decision});
 });reply(res,'Decision saved',{});
}));
router.get('/settings',authorize('admin'),handle(async(req,res)=>reply(res,'Staff profile settings',{staffSelfExitEnabled:!!(await db.collegeSettings.findUnique({where:{tenantId:tenantOf(req)},select:{staffSelfExitEnabled:true}}))?.staffSelfExitEnabled})));
router.put('/settings',authorize('admin'),handle(async(req,res)=>{
 const tenantId=tenantOf(req),staffSelfExitEnabled=req.body?.staffSelfExitEnabled;if(typeof staffSelfExitEnabled!=='boolean')throw fail(400,'Choose enabled or disabled');
 await db.$transaction(async tx=>{await tx.collegeSettings.upsert({where:{tenantId},create:{tenantId,staffSelfExitEnabled},update:{staffSelfExitEnabled}});await audit(tx,req,'Updated staff exit policy',tenantId,{staffSelfExitEnabled});});reply(res,'Settings saved',{staffSelfExitEnabled});
}));
router.get('/summary',authorize('admin',...staffRoles),handle(async(req,res)=>{
 const tenantId=tenantOf(req),access=await scope(req),{month,start,end}=monthRange(req.query.month);
 const salary=req.query.salary==='true';if(salary&&!access.salary)throw fail(403,'Salary access is not permitted');
 if(!salary&&!access.team)throw fail(403,'Staff summary access is not permitted');
 const where={tenantId,role:staffFilter,status:'active'};
 if(!salary&&access.team==='department'){
  const me=await db.user.findFirst({where:{tenantId,id:actor(req)},select:{departmentId:true}});if(!me?.departmentId)throw fail(403,'No department is assigned');where.OR=[{departmentId:me.departmentId},{faculty:{departmentId:me.departmentId}}];
 }
 const offset=Math.max(0,Math.min(100000,Number(req.query.offset)||0));if(!Number.isInteger(offset))throw fail(400,'Choose a valid offset');
 const users=await db.user.findMany({where,select:{id:true,name:true,role:true,department:{select:{name:true}},faculty:{select:{id:true,designation:true}}},orderBy:[{name:'asc'},{id:'asc'}],skip:offset,take:101});
 const records=users.slice(0,100),ids=records.map(u=>u.id),period={gte:start,lt:end};
 if(salary){
   const slips=await db.facultyPayslip.findMany({where:{tenantId,month,publishedAt:{not:null},OR:[{staffUserId:{in:ids}},{faculty:{userId:{in:ids}}}]},select:{staffUserId:true,faculty:{select:{userId:true}},basic:true,allowances:true,deductions:true,netPay:true}});
   const byId=new Map(slips.map(s=>[s.staffUserId||s.faculty?.userId,{gross:money(s.basic.plus(s.allowances)),deductions:money(s.deductions),net:money(s.netPay)}]));
   return reply(res,'Salary summary',{rows:records.map(u=>({...u,salary:byId.get(u.id)||null})),hasMore:users.length>100});
 }
 const [shifts,punches]=await Promise.all([db.staffShift.groupBy({by:['userId'],where:{tenantId,userId:{in:ids},day:period},_count:true}),db.staffAttendance.groupBy({by:['userId'],where:{tenantId,userId:{in:ids},day:period,checkedOutAt:{not:null}},_count:true})]);
 const sm=new Map(shifts.map(x=>[x.userId,x._count])),pm=new Map(punches.map(x=>[x.userId,x._count]));
 reply(res,'Staff attendance summary',{rows:records.map(u=>({...u,scheduledDays:sm.get(u.id)||null,daysWorked:pm.get(u.id)||0})),hasMore:users.length>100});
}));
module.exports=router;
