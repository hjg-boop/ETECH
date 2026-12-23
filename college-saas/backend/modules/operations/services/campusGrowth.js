'use strict';
const db=require('../../../services/db/prisma'), {newId}=require('../../../services/db/id');
const {fail,serializable}=require('./operations');
const wallet=require('../../canteen/services/canteenWallet');
const {sendEmailRaw}=require('../../../services/providers');
const crypto=require('node:crypto');
const {Prisma}=require('@prisma/client');
const idPattern=/^[a-f0-9]{24}$/i;
const id=value=>{if(typeof value!=='string'||!idPattern.test(value))throw fail(400,'Choose a valid record');return value;};
const str=(value,label,max=160,optional=false)=>{
 if(optional&&(value==null||value===''))return null;
 if(typeof value!=='string'||!value.trim()||value.trim().length>max)throw fail(400,`Enter ${label} (up to ${max} characters)`);
 return value.trim();
};
const day=value=>{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw fail(400,'Choose a valid date');
 const d=new Date(value+'T00:00:00.000Z');
 if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==value)throw fail(400,'Choose a valid date');
 return d;
};
const timestamp=value=>{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T/.test(value)||!/(Z|[+-]\d{2}:\d{2})$/.test(value))throw fail(400,'Choose a date and time with timezone');
 const d=new Date(value);if(!Number.isFinite(+d))throw fail(400,'Choose a valid date and time');return d;
};
const studentSelect={id:true,rollNumber:true,user:{select:{name:true}}};
const pick=(value,values,label)=>{if(!values.includes(value))throw fail(400,`Choose a valid ${label}`);return value;};
const audit=async(tx,req,action,entityId,meta)=>tx.auditLog.create({data:{id:newId(),tenantId:req.user.tenantId,userId:req.user.id,module:'campus-growth',action,entityId,meta:meta||undefined}});
const findStudent=async(tx,tenantId,user,{alumni=false}={})=>{
 const s=await tx.student.findFirst({where:{tenantId,userId:user.id,studentStatus:{in:alumni?['active','alumni']:['active']}}});
 if(!s)throw fail(403,'An eligible student profile is required');return s;
};
const localDay=now=>new Date(now.getTime()+330*60000).toISOString().slice(0,10);
const money=n=>new Prisma.Decimal(n||0);
async function overview(tx,tenantId,now=new Date()){
 const today=day(localDay(now)), since=new Date(today.getTime()-30*86400000);
 const [students,faculty,fee,leads,admitted,followups,marks,attendance,outcomes,maintenance,budgets,clearances]=await Promise.all([
  tx.student.count({where:{tenantId,studentStatus:'active'}}),
  tx.faculty.count({where:{tenantId,user:{status:'active'}}}),
  tx.studentFeeAccount.aggregate({where:{tenantId},_sum:{totalAmount:true,paidAmount:true}}),
  tx.admissionEnquiry.count({where:{tenantId,createdAt:{gte:since}}}),
  tx.admissionEnquiry.count({where:{tenantId,createdAt:{gte:since},status:'admitted'}}),
  tx.admissionEnquiry.count({where:{tenantId,status:{in:['new','contacted']},followUpAt:{lte:now}}}),
  tx.mark.count({where:{tenantId,status:'published'}}),
  tx.attendanceSession.findMany({where:{tenantId,date:today},select:{records:true},take:10001}),
  tx.placementOutcome.groupBy({by:['outcome'],where:{tenantId,verifiedAt:{not:null}},_count:{_all:true}}),
  tx.preventiveMaintenance.count({where:{tenantId,finishedAt:null,due:{lte:today}}}),
  tx.campusBudget.aggregate({where:{tenantId,status:'approved'},_sum:{approvedAmount:true}}),
  tx.campusDevelopment.count({where:{tenantId,kind:'clearance',status:'submitted'}})
 ]);
 let present=0,held=0;
 for(const {records} of attendance.slice(0,10000))for(const r of Array.isArray(records)?records:[]){
  if(['present','absent','late'].includes(r.status)){held++;if(['present','late'].includes(r.status))present++;}
 }
 return {generatedAt:now,students,faculty,feeTotal:money(fee._sum.totalAmount).toFixed(2),feePaid:money(fee._sum.paidAmount).toFixed(2),
  enquiriesLast30Days:leads,admittedFromThoseEnquiries:admitted,followupsDue:followups,publishedMarkRecords:marks,
  attendance:{date:localDay(now),present,held,percentage:held&&! (attendance.length>10000)?Math.round(present*1000/held)/10:null,truncated:attendance.length>10000},
  verifiedOutcomes:Object.fromEntries(outcomes.map(x=>[x.outcome,x._count._all])),maintenanceDue:maintenance,approvedBudget:money(budgets._sum.approvedAmount).toFixed(2),clearancesPending:clearances};
}
async function clearanceChecks(tx,tenantId,studentId){
 const [accounts,loans,fines,charges,hostel]=await Promise.all([
 tx.studentFeeAccount.findMany({where:{tenantId,studentId},select:{totalAmount:true,paidAmount:true,scholarships:{select:{receivedAmount:true}}}}),
 tx.libraryIssue.count({where:{tenantId,studentId,status:'issued'}}),
 tx.libraryIssue.count({where:{tenantId,studentId,fineState:'pending'}}),
 tx.campusServiceCharge.count({where:{tenantId,studentId,status:'due'}}),
 tx.hostelOccupancy.count({where:{tenantId,studentId}})]);
 const due=accounts.reduce((n,a)=>n.add(Prisma.Decimal.max(0,money(a.totalAmount).minus(a.paidAmount).minus(a.scholarships.reduce((sum,s)=>sum.add(s.receivedAmount),money(0))))),money(0));
 return {feeAccounts:accounts.length,feeDue:due.toFixed(2),loans,fines,serviceCharges:charges,hostelAllocations:hostel,clear:accounts.length>0&&due.isZero()&&!loans&&!fines&&!charges&&!hostel};
}
async function debitService(tx,req,student,category,amountPaise,reference){
 const tenantId=student.tenantId;
 const cfg=await wallet.settings(tx,tenantId);
 if(!cfg.walletEnabled)throw fail(403,'Campus wallet is disabled');
 const w=await wallet.ensureWallet(tx,tenantId,student.id);
 if(w.status!=='active')throw fail(409,'Wallet is disabled');
 if(Array.isArray(w.blockedCategories)&&w.blockedCategories.includes(category))throw fail(403,'This category is blocked by parent controls');
 const [gte,lt]=wallet.dayBounds();
 const spent=await tx.walletTransaction.aggregate({where:{tenantId,walletId:w.id,type:'purchase',createdAt:{gte,lt}},_sum:{amountPaise:true}});
 const limit=Math.min(cfg.maxDailyPaise,w.dailyLimitPaise??wallet.MAX,w.parentLimitPaise??wallet.MAX);
 if(-(spent._sum.amountPaise||0)+amountPaise>limit)throw fail(409,'Daily spending limit reached');
 const debit=await wallet.ledger(tx,{tenantId,walletId:w.id,type:'purchase',amountPaise:-wallet.paise(amountPaise),idempotencyKey:'campus-service:'+reference,reference,createdById:req.user.id,note:category});
 if(debit.balanceAfterPaise<=w.lowBalancePaise)await wallet.enqueue(tx,tenantId,student.id,'low_balance','service-low:'+reference);
 return debit;
}
const overlap=(a,b)=>a.startTime<b.endTime&&b.startTime<a.endTime;
const weekday=d=>['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][d.getUTCDay()];
async function substituteOptions(tx,tenantId,slotId,date){
 const slot=await tx.timetableSlot.findFirst({where:{tenantId,id:id(slotId)},include:{branch:{select:{departmentId:true}},subject:{select:{subjectName:true}}}});
 if(!slot||slot.day!==weekday(date))throw fail(400,'Choose a timetable period on the selected date');
 // Subject-qualified and active faculty only; no cross-department assignment.
 const faculty=await tx.faculty.findMany({where:{tenantId,departmentId:slot.branch.departmentId,id:{not:slot.facultyId},user:{status:'active'},assignments:{some:{tenantId,subjectId:slot.subjectId}}},select:{id:true,user:{select:{id:true,name:true}}},orderBy:{employeeId:'asc'},take:501});
 if(faculty.length>500)throw fail(409,'Narrow the department assignment list');
 const ids=faculty.map(f=>f.id);
 const [periods,covers,leaves]=await Promise.all([
 tx.timetableSlot.findMany({where:{tenantId,facultyId:{in:ids},day:slot.day},select:{facultyId:true,startTime:true,endTime:true}}),
 tx.campusSubstitution.findMany({where:{tenantId,facultyId:{in:ids},date,status:'assigned'},select:{facultyId:true,slot:{select:{startTime:true,endTime:true}}}}),
 tx.campusCase.findMany({where:{tenantId,kind:'leave',requesterId:{in:faculty.map(f=>f.user.id)},state:'approved'},select:{requesterId:true,startDate:true,endDate:true}})
 ]);
 const options=faculty.filter(f=>!periods.some(p=>p.facultyId===f.id&&overlap(p,slot))&&!covers.some(p=>p.facultyId===f.id&&overlap(p.slot,slot))&&!leaves.some(l=>l.requesterId===f.user.id&&l.startDate<=date&&l.endDate>=date)).map(f=>({id:f.id,name:f.user.name,periods:periods.filter(p=>p.facultyId===f.id).length+covers.filter(c=>c.facultyId===f.id).length})).sort((a,b)=>a.periods-b.periods||a.name.localeCompare(b.name));
 return {slot,options};
}
async function examPlan(tx,tenantId,examId,rooms){
 const exam=await tx.exam.findFirst({where:{tenantId,id:id(examId)}});
 if(!exam)throw fail(404,'Exam not found');
 if(!Array.isArray(rooms)||!rooms.length||rooms.length>50)throw fail(400,'Enter one to fifty rooms');
 const clean=rooms.map(r=>({room:str(r.room,'room',80),capacity:Number(r.capacity)}));
 if(new Set(clean.map(r=>r.room.toLowerCase())).size!==clean.length||clean.some(r=>!Number.isInteger(r.capacity)||r.capacity<1||r.capacity>200))throw fail(400,'Use unique rooms with capacities from 1 to 200');
 const [existingSeats,existingInvigilators,students,staff,otherSeats,otherInvigilators]=await Promise.all([
  tx.examSeat.count({where:{tenantId,examId}}),tx.examInvigilator.count({where:{tenantId,examId}}),
  tx.student.findMany({where:{tenantId,branchId:exam.branchId,year:exam.year,semester:exam.semester,studentStatus:'active'},select:{id:true,rollNumber:true},orderBy:{rollNumber:'asc'},take:10001}),
  tx.faculty.findMany({where:{tenantId,user:{status:'active'}},select:{userId:true,user:{select:{name:true}}},orderBy:{employeeId:'asc'},take:2001}),
  tx.examSeat.findMany({where:{tenantId,examId:{not:examId},exam:{date:exam.date}},select:{room:true},distinct:['room']}),
  tx.examInvigilator.findMany({where:{tenantId,examId:{not:examId},exam:{date:exam.date}},select:{userId:true},distinct:['userId']})
 ]);
 if(existingSeats||existingInvigilators)throw fail(409,'This exam already has seating or invigilation. Review existing records first.');
 if(!students.length||students.length>10000||staff.length>2000)throw fail(409,'No eligible exam students, or allocation exceeds supported batch size');
 if(clean.some(r=>otherSeats.some(s=>s.room.toLowerCase()===r.room.toLowerCase())))throw fail(409,'A requested room is already booked on this exam date');
 const available=staff.filter(f=>!otherInvigilators.some(r=>r.userId===f.userId));
 if(clean.reduce((n,r)=>n+r.capacity,0)<students.length)throw fail(409,'Room capacity is insufficient');
 let offset=0;const seats=[],invigilators=[];
 for(const room of clean){if(offset>=students.length)break;
  const person=available[invigilators.length];if(!person)throw fail(409,'Not enough free invigilators for this date');
  invigilators.push({userId:person.userId,name:person.user.name,room:room.room});
  students.slice(offset,offset+room.capacity).forEach((s,i)=>seats.push({studentId:s.id,rollNumber:s.rollNumber,room:room.room,seat:i+1}));offset+=room.capacity;
 }
 return {examId,seats,invigilators};
}
async function sendDueReports(now=new Date()){
 const due=await db.campusReportSchedule.findMany({where:{enabled:true,nextRunAt:{lte:now}},take:50,orderBy:{nextRunAt:'asc'}});
 for(const schedule of due){
  // Claim once across backend instances. A crash after claim can skip a day; no duplicate email retry.
  const nextRunAt=new Date(now.getTime()+86400000);
  const claim=await db.campusReportSchedule.updateMany({where:{tenantId:schedule.tenantId,id:schedule.id,enabled:true,nextRunAt:schedule.nextRunAt},data:{nextRunAt,lastAttemptAt:now,lastStatus:'attempting'}});
  if(!claim.count)continue;
  let status='skipped';
  try{
   const user=await db.user.findFirst({where:{tenantId:schedule.tenantId,id:schedule.userId,role:'admin',status:'active',emailVerified:true},select:{email:true}});
   const tenant=await db.tenant.findFirst({where:{id:schedule.tenantId,status:{in:['active','trialing']}},select:{name:true}});
   if(user&&tenant&&process.env.EMAIL_PROVIDER==='resend'&&process.env.RESEND_API_KEY&&process.env.EMAIL_FROM){
    const o=await overview(db,schedule.tenantId,now);
    const result=await sendEmailRaw({to:user.email,subject:'Daily college operations summary',text:`Date: ${o.attendance.date}\nActive students: ${o.students}\nFee collected (account totals): INR ${o.feePaid}\nEnquiry follow-ups due: ${o.followupsDue}\nRecorded attendance: ${o.attendance.percentage??'Unavailable'}\nMaintenance due: ${o.maintenanceDue}\nClearance requests: ${o.clearancesPending}`});
    status=result.status==='sent'&&result.provider==='resend'?'sent':result.status==='failed'?'failed':'skipped';
   }
  }catch{status='failed';}
  await db.campusReportSchedule.updateMany({where:{tenantId:schedule.tenantId,id:schedule.id,lastAttemptAt:now},data:{lastStatus:status}});
 }
}
function startGrowthReports(server){
 const run=()=>sendDueReports().catch(()=>console.error(JSON.stringify({event:'campus_report_scheduler_failed'})));
 const timer=setInterval(run,60000);timer.unref();server.on('close',()=>clearInterval(timer));run();
}
module.exports={id,str,day,timestamp,pick,studentSelect,audit,findStudent,overview,clearanceChecks,debitService,substituteOptions,examPlan,localDay,startGrowthReports,sendDueReports,crypto,serializable};
