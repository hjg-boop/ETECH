'use strict';
const router=require('express').Router(), wrap=require('express-async-handler'), db=require('../../../services/db/prisma');
const {protect,authorize}=require('../../../middleware/authMiddleware'),{staffAccess}=require('../../../middleware/staffAccess');
const {requireFeature}=require('../../../middleware/tenantMiddleware');
const {newId}=require('../../../services/db/id'),{fail,reply,serializable}=require('../services/operations');
const g=require('../services/campusGrowth'),{id,str,day,timestamp,pick,studentSelect,audit,findStudent}=g;
const {storeFile,deleteStoredFile}=require('../../../services/fileStorage');
const {singlePlacementPdf}=require('../../../middleware/uploadMiddleware');
const wallet=require('../../canteen/services/canteenWallet'),QR=require('qrcode');
const admin=authorize('admin'),student=authorize('student'),parent=authorize('parent'),admission=staffAccess('admission_officer'),placement=staffAccess('placement_officer'),exams=staffAccess('examination_cell');
const campus=requireFeature('campusTools'), finance=authorize('admin','accountant');
const handle=fn=>wrap(async(req,res)=>fn(req,res,req.user.tenantId));
const page=req=>{const offset=Number(req.query.offset||0);if(!Number.isInteger(offset)||offset<0||offset>1000000)throw fail(400,'Invalid page');return {skip:offset,take:51};};
const paged=rows=>({items:rows.slice(0,50),hasMore:rows.length>50});
const one=async(model,tenantId,recordId,extra={})=>{const row=await model.findFirst({where:{tenantId,id:id(recordId),...extra}});if(!row)throw fail(404,'Record not found');return row;};
router.use(protect,(req,res,next)=>{res.set('Cache-Control','private, no-store');if(req.impersonatedBy)return next(fail(403,'This workspace is not available in support mode'));next();});
router.get('/overview',admin,handle(async(req,res,t)=>reply(res,'Live college overview',await g.overview(db,t))));
router.get('/group-sharing',admin,handle(async(req,res,t)=>{
 const r=await db.tenant.findUnique({where:{id:t},select:{partnerId:true,groupReportingEnabled:true,groupReportingPartnerId:true}});
 reply(res,'Group sharing',{linked:!!r.partnerId,enabled:!!r.partnerId&&r.groupReportingEnabled&&r.partnerId===r.groupReportingPartnerId});
}));
router.put('/group-sharing',admin,handle(async(req,res,t)=>{
 if(typeof req.body.enabled!=='boolean')throw fail(400,'Choose whether to share aggregate metrics');
 await serializable(async tx=>{
  const tenant=await tx.tenant.findUnique({where:{id:t},select:{partnerId:true}});
  if(req.body.enabled&&!tenant.partnerId)throw fail(409,'No institutional partner is linked to this college');
  await tx.tenant.update({where:{id:t},data:{groupReportingEnabled:req.body.enabled,groupReportingPartnerId:req.body.enabled?tenant.partnerId:null}});await audit(tx,req,'Group reporting changed',t,{enabled:req.body.enabled});
 });reply(res,'Sharing preferences saved',{enabled:req.body.enabled});
}));
router.get('/report-schedule',admin,handle(async(req,res,t)=>reply(res,'Report schedule',await db.campusReportSchedule.findUnique({where:{tenantId_userId:{tenantId:t,userId:req.user.id}}}))));
router.put('/report-schedule',admin,handle(async(req,res,t)=>{
 if(typeof req.body.enabled!=='boolean')throw fail(400,'Choose whether to enable the report');
 const user=await db.user.findFirst({where:{tenantId:t,id:req.user.id,emailVerified:true,status:'active'}});
 if(req.body.enabled&&!user)throw fail(403,'Verify your admin email first');
 const nextRunAt=req.body.enabled?timestamp(req.body.nextRunAt):new Date();
 if(req.body.enabled&&(nextRunAt<Date.now()||nextRunAt>Date.now()+7*86400000))throw fail(400,'Schedule the first report in the next seven days');
 const row=await serializable(async tx=>{
  const key={tenantId:t,userId:req.user.id};const r=await tx.campusReportSchedule.upsert({where:{tenantId_userId:key},create:{id:newId(),...key,enabled:req.body.enabled,nextRunAt},update:{enabled:req.body.enabled,nextRunAt}});
  await audit(tx,req,'Daily report schedule changed',r.id,{enabled:r.enabled});return r;
 });reply(res,'Schedule saved',row);
}));

// Existing enquiry records remain the single CRM source. No duplicate lead table.
router.get('/crm',admission,handle(async(req,res,t)=>{
 const state=req.query.status?pick(req.query.status,['new','contacted','admitted','closed'],'status'):null;
 const where={tenantId:t,...(state?{status:state}:{}),...(req.query.due==='1'?{status:{in:['new','contacted']},followUpAt:{lte:new Date()}}:{})};
 const [rows,counts,staff]=await Promise.all([
  db.admissionEnquiry.findMany({where,select:{id:true,name:true,course:true,status:true,applicationStatus:true,followUpAt:true,lastContactAt:true,assignedToId:true,createdAt:true},orderBy:[{followUpAt:{sort:'asc',nulls:'last'}},{id:'asc'}],...page(req)}),
  db.admissionEnquiry.groupBy({by:['status'],where:{tenantId:t},_count:{_all:true}}),
  db.staffWorkspaceGrant.findMany({where:{tenantId:t,workspace:'admission_officer',user:{status:'active'}},select:{user:{select:{id:true,name:true}}},take:200})
 ]);
 reply(res,'Admissions pipeline',{...paged(rows),counts:Object.fromEntries(counts.map(r=>[r.status,r._count._all])),counsellors:staff.map(r=>r.user)});
}));
router.patch('/crm/:id',admission,handle(async(req,res,t)=>{
 const date=req.body.followUpAt?timestamp(req.body.followUpAt):null;
 const assignee=req.body.assignedToId?id(req.body.assignedToId):null;
 const row=await serializable(async tx=>{
  const current=await one(tx.admissionEnquiry,t,req.params.id);
  if(!['new','contacted'].includes(current.status))throw fail(409,'This enquiry is already closed');
  if(assignee&&!await tx.staffWorkspaceGrant.findFirst({where:{tenantId:t,userId:assignee,workspace:'admission_officer',user:{status:'active'}}}))throw fail(400,'Choose an active admission counsellor');
  const update={followUpAt:date,assignedToId:assignee,...(req.body.contacted===true?{status:'contacted',lastContactAt:new Date()}: {})};
  const r=await tx.admissionEnquiry.update({where:{tenantId_id:{tenantId:t,id:current.id}},data:update,select:{id:true,status:true,followUpAt:true,assignedToId:true}});
  await audit(tx,req,'Enquiry follow-up scheduled',current.id);return r;
 });reply(res,'Follow-up saved',row);
}));

router.get('/evidence',admin,handle(async(req,res,t)=>{
 const rows=await db.campusEvidence.findMany({where:{tenantId:t,...(req.query.framework?{framework:pick(req.query.framework,['NAAC','NBA','Other'],'framework')}:{})},orderBy:[{createdAt:'desc'},{id:'asc'}],...page(req)});reply(res,'Evidence',paged(rows));
}));
router.post('/evidence',admin,singlePlacementPdf('file'),handle(async(req,res,t)=>{
 const data={id:newId(),tenantId:t,framework:pick(req.body.framework,['NAAC','NBA','Other'],'framework'),criterion:str(req.body.criterion,'criterion',80),academicYear:str(req.body.academicYear,'academic year',20),title:str(req.body.title,'title'),description:str(req.body.description,'description',1500,true),createdById:req.user.id};
 if(!req.file)throw fail(400,'Attach an evidence PDF');
 const file=await storeFile(req,{buffer:req.file.buffer,originalName:req.file.originalname,mimeType:req.file.mimetype,folder:'accreditation'});
 try{
  const row=await serializable(async tx=>{const r=await tx.campusEvidence.create({data:{...data,file}});await audit(tx,req,'Accreditation evidence uploaded',r.id);return r;});reply(res,'Evidence saved for review',row,201);
 }catch(e){await deleteStoredFile(file).catch(()=>{});throw e;}
}));
router.patch('/evidence/:id',admin,handle(async(req,res,t)=>{
 const status=pick(req.body.status,['submitted','verified','changes_requested'],'review status');
 const row=await serializable(async tx=>{
  const r=await one(tx.campusEvidence,t,req.params.id);
  if(status==='submitted'&&!['draft','changes_requested'].includes(r.status)||status!=='submitted'&&r.status!=='submitted')throw fail(409,'Evidence is not in the required review stage');
  if(status!=='submitted'&&r.createdById===req.user.id)throw fail(409,'A different college administrator must review evidence');
  const result=await tx.campusEvidence.update({where:{tenantId_id:{tenantId:t,id:r.id}},data:{status,reviewedAt:status==='submitted'?null:new Date(),reviewedById:status==='submitted'?null:req.user.id}});
  await audit(tx,req,'Accreditation evidence status changed',r.id,{status});return result;
 });reply(res,'Evidence updated',row);
}));

const kinds=['portfolio','internship','scholarship','alumni','clearance'];
router.get('/development/mine',student,handle(async(req,res,t)=>{
 const s=await findStudent(db,t,req.user,{alumni:true});
 const [records,certificates,outcomes,clubs]=await Promise.all([
  db.campusDevelopment.findMany({where:{tenantId:t,studentId:s.id},orderBy:[{createdAt:'desc'},{id:'asc'}],...page(req)}),
  db.certificate.findMany({where:{tenantId:t,studentId:s.id},select:{id:true,type:true,certificateNumber:true,issueDate:true},orderBy:{issueDate:'desc'},take:50}),
  db.placementOutcome.findMany({where:{tenantId:t,studentId:s.id,verifiedAt:{not:null}},select:{outcome:true,organization:true,jobTitle:true,graduationYear:true},take:10}),
  db.campusClubMember.findMany({where:{tenantId:t,studentId:s.id},select:{club:{select:{id:true,name:true}}},take:100})
 ]);
 reply(res,'Student development',{...paged(records),certificates,outcomes,clubs,studentStatus:s.studentStatus,clearance:await g.clearanceChecks(db,t,s.id)});
}));
router.post('/development/mine',student,handle(async(req,res,t)=>{
 const kind=pick(req.body.kind,kinds,'record type');
 const title=kind==='clearance'?'No dues clearance':str(req.body.title,'title'),description=str(req.body.description,'description',1500,true);
 const startsOn=req.body.startsOn?day(req.body.startsOn):null,endsOn=req.body.endsOn?day(req.body.endsOn):null;
 if(startsOn&&endsOn&&startsOn>endsOn)throw fail(400,'End date must be on or after start');
 if(kind==='internship'&&(!startsOn||!endsOn))throw fail(400,'Enter the internship dates');
 const row=await serializable(async tx=>{
  const s=await findStudent(tx,t,req.user,{alumni:['alumni','portfolio','clearance'].includes(kind)});
  if(kind==='alumni'&&s.studentStatus!=='alumni')throw fail(409,'Alumni registration is for graduated students');
  if(['clearance','alumni'].includes(kind)&&await tx.campusDevelopment.findFirst({where:{tenantId:t,studentId:s.id,kind,status:{in:['submitted','verified']}}}))throw fail(409,'A request already exists');
  const r=await tx.campusDevelopment.create({data:{id:newId(),tenantId:t,studentId:s.id,kind,title,description,organization:str(req.body.organization,'organisation',160,true),startsOn,endsOn}});
  await audit(tx,req,'Student development submitted',r.id,{kind});return r;
 });reply(res,'Submitted for review',row,201);
}));
// A verified clearance is a point-in-time statement, not a permanent waiver.
router.get('/development/mine/:id/clearance-pdf',student,handle(async(req,res,t)=>{
 const result=await serializable(async tx=>{
  const s=await findStudent(tx,t,req.user,{alumni:true});
  const r=await one(tx.campusDevelopment,t,req.params.id,{studentId:s.id,kind:'clearance',status:'verified'});
  if(!(await g.clearanceChecks(tx,t,s.id)).clear)throw fail(409,'Clearance has new outstanding checks');
  await audit(tx,req,'No-dues clearance PDF exported',r.id);return {s,r};
 });
 const PDF=require('pdfkit'),doc=new PDF({size:'A4',margin:48});
 res.set('Content-Type','application/pdf');res.set('Content-Disposition','attachment; filename="no-dues-clearance.pdf"');doc.pipe(res);
 doc.fontSize(23).text('No-dues clearance');doc.moveDown().fontSize(14).text(req.tenant.name||'College');
 doc.moveDown().text('Student: '+req.user.name).text('Roll number: '+result.s.rollNumber).text('Approved: '+result.r.reviewedAt.toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})).text('Reference: '+result.r.id);
 doc.moveDown().text('Recorded fee accounts, library, campus charges and hostel allocation checks were clear at export.').fontSize(11).text('Checked on '+new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+'. This is a point-in-time portal record; contact the college for any additional clearance requirements.');doc.end();
}));
router.get('/development/review',placement,handle(async(req,res,t)=>{
 const allowed=req.user.role==='admin'?kinds:['portfolio','internship','alumni'];
 const kind=req.query.kind?pick(req.query.kind,allowed,'record type'):null;
 const rows=await db.campusDevelopment.findMany({where:{tenantId:t,kind:kind||{in:allowed}},include:{student:{select:studentSelect}},orderBy:[{createdAt:'desc'},{id:'asc'}],...page(req)});
 reply(res,'Development records',paged(rows));
}));
router.patch('/development/:id',placement,handle(async(req,res,t)=>{
 const status=pick(req.body.status,['verified','rejected'],'decision');
 const note=str(req.body.reviewNote,'review note',1000,status==='verified');
 const row=await serializable(async tx=>{
  const r=await one(tx.campusDevelopment,t,req.params.id);
  if(req.user.role!=='admin'&&!['portfolio','internship','alumni'].includes(r.kind))throw fail(403,'This record needs college administrator review');
  if(r.status!=='submitted')throw fail(409,'Record already reviewed');
  if(r.kind==='clearance'&&status==='verified'&&!(await g.clearanceChecks(tx,t,r.studentId)).clear)throw fail(409,'Clear pending fees, loans, fines, service charges and hostel allocation first; at least one fee account must exist');
  const saved=await tx.campusDevelopment.update({where:{tenantId_id:{tenantId:t,id:r.id}},data:{status,reviewNote:note,reviewedAt:new Date(),reviewedById:req.user.id}});
  await audit(tx,req,'Student development reviewed',r.id,{kind:r.kind,status});return saved;
 });reply(res,'Decision recorded',row);
}));

router.get('/clubs',authorize('student','admin'),campus,handle(async(req,res,t)=>{
 const s=req.user.role==='student'?await findStudent(db,t,req.user):null;
 const rows=await db.campusClub.findMany({where:{tenantId:t,...(s?{active:true}:{})},include:{_count:{select:{members:true}},...(s?{members:{where:{studentId:s.id},select:{id:true}}}:{})},orderBy:{name:'asc'},...page(req)});
 reply(res,'Clubs',paged(rows));
}));
router.post('/clubs',admin,campus,handle(async(req,res,t)=>{
 const row=await serializable(async tx=>{const r=await tx.campusClub.create({data:{id:newId(),tenantId:t,name:str(req.body.name,'club name'),description:str(req.body.description,'description',1000,true)}});await audit(tx,req,'Club created',r.id);return r;});reply(res,'Club created',row,201);
}));
router.put('/clubs/:id/membership',student,campus,handle(async(req,res,t)=>{
 if(typeof req.body.join!=='boolean')throw fail(400,'Choose join or leave');
 await serializable(async tx=>{
  const s=await findStudent(tx,t,req.user),club=await one(tx.campusClub,t,req.params.id);
  const key={tenantId:t,clubId:club.id,studentId:s.id};
  if(req.body.join){if(!club.active)throw fail(409,'Club closed');await tx.campusClubMember.upsert({where:{tenantId_clubId_studentId:key},create:{id:newId(),...key},update:{}});}
  else await tx.campusClubMember.deleteMany({where:key});
 });reply(res,'Membership updated',{joined:req.body.join});
}));
router.get('/event-tickets',student,campus,handle(async(req,res,t)=>{
 const rows=await db.campusEventRegistration.findMany({where:{tenantId:t,userId:req.user.id},select:{eventId:true,checkedInAt:true,event:{select:{title:true,startsAt:true,endsAt:true,location:true,published:true}}},orderBy:{createdAt:'desc'},...page(req)});
 reply(res,'Your event registrations',paged(rows));
}));
router.post('/event-tickets/:id/token',student,campus,handle(async(req,res,t)=>{
 await findStudent(db,t,req.user);
 const token=g.crypto.randomBytes(24).toString('hex'),hash=g.crypto.createHash('sha256').update(token).digest('hex');
 const row=await db.campusEventRegistration.updateMany({where:{tenantId:t,eventId:id(req.params.id),userId:req.user.id,checkedInAt:null,event:{published:true,endsAt:{gte:new Date()}}},data:{checkInHash:hash}});
 if(!row.count)throw fail(404,'No active event ticket');
 reply(res,'Show this single-use code to the event organiser',{code:token,qr:await QR.toDataURL(token,{width:240,margin:2})});
}));
router.get('/event-tickets/:id/receipt',student,campus,handle(async(req,res,t)=>{
 const r=await db.campusEventRegistration.findFirst({where:{tenantId:t,eventId:id(req.params.id),userId:req.user.id,checkedInAt:{not:null}},select:{id:true,checkedInAt:true,event:{select:{title:true,startsAt:true,location:true}}}});
 if(!r)throw fail(404,'Verified event check-in not found');
 const PDF=require('pdfkit'),doc=new PDF({size:'A4',margin:48});
 res.set('Content-Type','application/pdf');res.set('Content-Disposition','attachment; filename="event-participation.pdf"');
 doc.pipe(res);doc.fontSize(24).text('Event participation record');doc.moveDown().fontSize(14).text(req.tenant.name||'College');
 doc.moveDown().text(r.event.title).text(r.event.location).text(new Date(r.event.startsAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}));
 doc.moveDown().text('Participant: '+req.user.name).text('Check-in: '+new Date(r.checkedInAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})).text('Record: '+r.id);
 doc.moveDown().fontSize(11).text('Records a verified campus check-in, not course completion or accreditation.');doc.end();
}));
router.post('/event-check-in',admin,campus,handle(async(req,res,t)=>{
 const code=req.body.code;if(typeof code!=='string'||!/^[a-f0-9]{48}$/.test(code))throw fail(400,'Enter the event check-in code');
 const hash=g.crypto.createHash('sha256').update(code).digest('hex'),now=new Date();
 const row=await serializable(async tx=>{
  const r=await tx.campusEventRegistration.findFirst({where:{tenantId:t,checkInHash:hash,checkedInAt:null,event:{published:true,startsAt:{lte:new Date(+now+3600000)},endsAt:{gte:now}}}});
  if(!r||!await tx.student.findFirst({where:{tenantId:t,userId:r.userId,studentStatus:'active',user:{status:'active'}},select:{id:true}}))throw fail(409,'Invalid, used or out-of-window ticket');
  const changed=await tx.campusEventRegistration.updateMany({where:{tenantId:t,id:r.id,checkInHash:hash,checkedInAt:null},data:{checkedInAt:now,checkedInById:req.user.id,checkInHash:null}});
  if(!changed.count)throw fail(409,'Ticket already used');
  await audit(tx,req,'Campus event check-in',r.id);return {eventId:r.eventId,checkedInAt:now};
 });reply(res,'Checked in',row);
}));

router.get('/vendors',admin,campus,handle(async(req,res,t)=>{
 const rows=await db.campusVendor.findMany({where:{tenantId:t},orderBy:{name:'asc'},...page(req)});
 const counts=await db.campusPurchaseOrder.groupBy({by:['supplier','status'],where:{tenantId:t,supplier:{in:rows.map(r=>r.name)}},_count:{_all:true}});
 reply(res,'Vendors',paged(rows.map(r=>({...r,orders:counts.filter(c=>c.supplier===r.name).map(c=>({status:c.status,count:c._count._all}))}))));
}));
router.post('/vendors',admin,campus,handle(async(req,res,t)=>{
 const email=str(req.body.contactEmail,'email',254,true);if(email&&!/^\S+@\S+\.\S+$/.test(email))throw fail(400,'Enter a valid contact email');
 const row=await serializable(async tx=>{const r=await tx.campusVendor.create({data:{id:newId(),tenantId:t,name:str(req.body.name,'vendor name'),category:str(req.body.category,'category'),contactEmail:email}});await audit(tx,req,'Vendor registered',r.id);return r;});reply(res,'Vendor saved',row,201);
}));

// Reuse published periods and existing faculty assignments. The preview does not publish anything.
router.get('/substitutions/slots',admin,handle(async(req,res,t)=>{
 const date=day(req.query.date),weekday=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][date.getUTCDay()];
 const rows=await db.timetableSlot.findMany({where:{tenantId:t,day:weekday},select:{id:true,startTime:true,endTime:true,year:true,semester:true,section:true,branch:{select:{code:true}},subject:{select:{subjectName:true}},faculty:{select:{user:{select:{name:true}}}},substitutions:{where:{date,status:'assigned'},select:{id:true,faculty:{select:{user:{select:{name:true}}}}}}},orderBy:[{startTime:'asc'},{id:'asc'}],...page(req)});
 reply(res,'Published periods',paged(rows));
}));
router.get('/substitutions/options',admin,handle(async(req,res,t)=>reply(res,'Available subject-qualified faculty',await g.substituteOptions(db,t,req.query.slotId,day(req.query.date)))));
router.post('/substitutions',admin,handle(async(req,res,t)=>{
 const date=day(req.body.date);
 if(date<day(g.localDay(new Date())))throw fail(400,'Choose today or a future date');
 const row=await serializable(async tx=>{
  const {slot,options}=await g.substituteOptions(tx,t,req.body.slotId,date);
  if(await tx.campusSubstitution.findFirst({where:{tenantId:t,slotId:slot.id,date}}))throw fail(409,'A substitute is already assigned');
  const choice=req.body.facultyId?options.find(f=>f.id===req.body.facultyId):options[0];
  if(!choice)throw fail(409,'No eligible substitute is free');
  const r=await tx.campusSubstitution.create({data:{id:newId(),tenantId:t,slotId:slot.id,facultyId:choice.id,date,createdById:req.user.id}});
  await audit(tx,req,'Substitute faculty assigned',r.id);return r;
 });reply(res,'Cover assigned',row,201);
}));
router.get('/substitutions/mine',authorize('faculty','hod','student'),handle(async(req,res,t)=>{
 const from=day(g.localDay(new Date()));
 let scope;
 if(req.user.role==='student'){const s=await findStudent(db,t,req.user);scope={slot:{branchId:s.branchId,year:s.year,semester:s.semester,section:s.section}};}
 else {const f=await db.faculty.findFirst({where:{tenantId:t,userId:req.user.id},select:{id:true}});if(!f)throw fail(404,'Faculty profile not found');scope={OR:[{facultyId:f.id},{slot:{facultyId:f.id}}]};}
 const rows=await db.campusSubstitution.findMany({where:{tenantId:t,status:'assigned',date:{gte:from},...scope},select:{id:true,date:true,slot:{select:{startTime:true,endTime:true,year:true,semester:true,section:true,branch:{select:{code:true}},subject:{select:{subjectName:true}},faculty:{select:{user:{select:{name:true}}}}}},faculty:{select:{user:{select:{name:true}}}}},orderBy:[{date:'asc'},{id:'asc'}],...page(req)});
 reply(res,'Substitute timetable notices',paged(rows));
}));
router.get('/faculty-workload',admin,handle(async(req,res,t)=>{
 const [faculty,periods,covers]=await Promise.all([db.faculty.findMany({where:{tenantId:t,user:{status:'active'}},select:{id:true,employeeId:true,user:{select:{name:true}},department:{select:{name:true}}},orderBy:{employeeId:'asc'},...page(req)}),db.timetableSlot.groupBy({by:['facultyId'],where:{tenantId:t},_count:{_all:true}}),db.campusSubstitution.groupBy({by:['facultyId'],where:{tenantId:t,status:'assigned',date:{gte:day(g.localDay(new Date()))}},_count:{_all:true}})]);
 reply(res,'Workload (published periods and future cover)',paged(faculty.map(f=>({...f,weeklyPeriods:periods.find(p=>p.facultyId===f.id)?._count._all||0,futureCovers:covers.find(p=>p.facultyId===f.id)?._count._all||0}))));
}));
router.get('/exam-options',exams,handle(async(req,res,t)=>reply(res,'Exams',paged(await db.exam.findMany({where:{tenantId:t,date:{gte:day(g.localDay(new Date()))}},select:{id:true,name:true,date:true,branch:{select:{code:true}},subject:{select:{subjectName:true}}},orderBy:[{date:'asc'},{id:'asc'}],...page(req)})))));
router.post('/exam-allocation/:id/preview',exams,handle(async(req,res,t)=>reply(res,'Allocation preview',await g.examPlan(db,t,req.params.id,req.body.rooms))));
router.post('/exam-allocation/:id/commit',exams,handle(async(req,res,t)=>{
 if(req.body.confirm!==true)throw fail(400,'Review and explicitly confirm allocation');
 const result=await serializable(async tx=>{
  const plan=await g.examPlan(tx,t,req.params.id,req.body.rooms);
  await tx.examSeat.createMany({data:plan.seats.map(s=>({id:newId(),tenantId:t,examId:plan.examId,studentId:s.studentId,room:s.room,seat:s.seat}))});
  await tx.examInvigilator.createMany({data:plan.invigilators.map(s=>({id:newId(),tenantId:t,examId:plan.examId,userId:s.userId,room:s.room}))});
  await audit(tx,req,'Exam seats and invigilators allocated',plan.examId,{seats:plan.seats.length,invigilators:plan.invigilators.length});
  return {seats:plan.seats.length,invigilators:plan.invigilators.length};
 });reply(res,'Exam allocation saved',result,201);
}));

router.get('/charge-students',finance,campus,handle(async(req,res,t)=>{
 const q=str(req.query.search,'search',120,true);
 if(!q||q.length<2)return reply(res,'Student search',[]);
 const rows=await db.student.findMany({where:{tenantId:t,studentStatus:'active',OR:[{rollNumber:{contains:q,mode:'insensitive'}},{user:{name:{contains:q,mode:'insensitive'}}}]},select:studentSelect,take:25,orderBy:{rollNumber:'asc'}});
 reply(res,'Student search',rows);
}));
router.get('/service-charges',finance,campus,handle(async(req,res,t)=>{
 const rows=await db.campusServiceCharge.findMany({where:{tenantId:t,...(req.query.status?{status:pick(req.query.status,['due','paid','cancelled'],'status')}:{})},include:{student:{select:studentSelect}},orderBy:[{createdAt:'desc'},{id:'asc'}],...page(req)});reply(res,'Campus charges',paged(rows));
}));
router.post('/service-charges',finance,campus,handle(async(req,res,t)=>{
 const category=pick(req.body.category,['printing','campus_service'],'service category'),description=str(req.body.description,'description',240),amountPaise=wallet.paise(req.body.amountPaise),requestKey=wallet.key(req.body.requestKey);
 const row=await serializable(async tx=>{
  const s=await one(tx.student,t,req.body.studentId,{studentStatus:'active'});
  const old=await tx.campusServiceCharge.findUnique({where:{tenantId_requestKey:{tenantId:t,requestKey}}});
  if(old){if(old.studentId!==s.id||old.category!==category||old.description!==description||old.amountPaise!==amountPaise)throw fail(409,'Request key already used');return old;}
  const r=await tx.campusServiceCharge.create({data:{id:newId(),tenantId:t,studentId:s.id,category,description,amountPaise,requestKey,createdById:req.user.id}});
  await audit(tx,req,'Campus service charge created',r.id);return r;
 });reply(res,'Charge created',row,201);
}));
router.patch('/service-charges/:id/cancel',finance,campus,handle(async(req,res,t)=>{
 await serializable(async tx=>{
  const r=await tx.campusServiceCharge.updateMany({where:{tenantId:t,id:id(req.params.id),status:'due'},data:{status:'cancelled'}});
  if(!r.count)throw fail(409,'Only unpaid charges can be cancelled');await audit(tx,req,'Campus charge cancelled',req.params.id);
 });reply(res,'Charge cancelled',{});
}));
router.get('/service-charges/mine',student,campus,handle(async(req,res,t)=>{
 const s=await findStudent(db,t,req.user);
 const [charges,fines,w]=await Promise.all([
  db.campusServiceCharge.findMany({where:{tenantId:t,studentId:s.id},orderBy:[{createdAt:'desc'},{id:'asc'}],...page(req)}),
  db.libraryIssue.findMany({where:{tenantId:t,studentId:s.id,fineState:'pending',finePaise:{gt:0}},select:{id:true,finePaise:true,book:{select:{title:true}}},take:100}),
  db.wallet.findUnique({where:{tenantId_studentId:{tenantId:t,studentId:s.id}},select:{balancePaise:true,status:true}})
 ]);reply(res,'Campus wallet charges',{...paged(charges),fines,wallet:w,walletEnabled:(await wallet.settings(db,t)).walletEnabled});
}));
router.post('/service-charges/:id/pay',student,campus,handle(async(req,res,t)=>{
 const row=await serializable(async tx=>{
  const s=await findStudent(tx,t,req.user),r=await one(tx.campusServiceCharge,t,req.params.id,{studentId:s.id});
  if(r.status==='paid')return r;if(r.status!=='due')throw fail(409,'Charge unavailable');
  await g.debitService(tx,req,s,r.category,r.amountPaise,'charge:'+r.id);
  const result=await tx.campusServiceCharge.update({where:{tenantId_id:{tenantId:t,id:r.id}},data:{status:'paid',paidAt:new Date()}});
  await audit(tx,req,'Campus service wallet payment',r.id);return result;
 });reply(res,'Charge paid',row);
}));
router.post('/library-fines/:id/pay',student,campus,handle(async(req,res,t)=>{
 const row=await serializable(async tx=>{
  const s=await findStudent(tx,t,req.user),r=await one(tx.libraryIssue,t,req.params.id,{studentId:s.id});
  if(r.fineState==='paid'&&r.fineReference==='Wallet:'+r.id)return {id:r.id,paid:true};
  if(r.fineState!=='pending'||r.finePaise<=0)throw fail(409,'No pending fine');
  await g.debitService(tx,req,s,'library_fine',r.finePaise,'fine:'+r.id);
  const updated=await tx.libraryIssue.updateMany({where:{tenantId:t,id:r.id,studentId:s.id,fineState:'pending'},data:{fineState:'paid',fineReference:'Wallet:'+r.id,fineSettledAt:new Date()}});
  if(!updated.count)throw fail(409,'Fine changed');await audit(tx,req,'Library fine wallet payment',r.id);return {id:r.id,paid:true};
 });reply(res,'Fine paid',row);
}));

// Appointment logistics only: no clinical symptoms, diagnosis or prescriptions.
router.get('/clinic/mine',student,handle(async(req,res,t)=>{
 const s=await findStudent(db,t,req.user);reply(res,'My clinic appointments',paged(await db.campusClinicVisit.findMany({where:{tenantId:t,studentId:s.id},orderBy:[{scheduledAt:'desc'},{id:'asc'}],...page(req)})));
}));
router.post('/clinic/mine',student,handle(async(req,res,t)=>{
 const scheduledAt=timestamp(req.body.scheduledAt);if(scheduledAt<Date.now()||scheduledAt>Date.now()+30*86400000)throw fail(400,'Choose an appointment in the next 30 days');
 const row=await serializable(async tx=>{
  const s=await findStudent(tx,t,req.user);
  if(await tx.campusClinicVisit.findFirst({where:{tenantId:t,studentId:s.id,status:{in:['requested','confirmed']}}}))throw fail(409,'An appointment is already open');
  const r=await tx.campusClinicVisit.create({data:{id:newId(),tenantId:t,studentId:s.id,scheduledAt}});await audit(tx,req,'Clinic appointment requested',r.id);return r;
 });reply(res,'Appointment requested',row,201);
}));
router.get('/clinic',admin,handle(async(req,res,t)=>{
 const rows=await db.campusClinicVisit.findMany({where:{tenantId:t},include:{student:{select:studentSelect}},orderBy:[{scheduledAt:'asc'},{id:'asc'}],...page(req)});reply(res,'Clinic appointment scheduling',paged(rows));
}));
router.patch('/clinic/:id',admin,handle(async(req,res,t)=>{
 const status=pick(req.body.status,['confirmed','completed','cancelled'],'appointment status');
 const row=await serializable(async tx=>{
  const r=await one(tx.campusClinicVisit,t,req.params.id);
  if(!(r.status==='requested'&&['confirmed','cancelled'].includes(status)||r.status==='confirmed'&&['completed','cancelled'].includes(status)))throw fail(409,'Invalid appointment transition');
  const result=await tx.campusClinicVisit.update({where:{tenantId_id:{tenantId:t,id:r.id}},data:{status}});await audit(tx,req,'Clinic appointment status changed',r.id,{status});return result;
 });reply(res,'Appointment updated',row);
}));

module.exports=router;
