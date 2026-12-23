'use strict';
const router=require('express').Router(),wrap=require('express-async-handler'),crypto=require('node:crypto');
const db=require('../../../services/db/prisma'),{newId}=require('../../../services/db/id'),{fail,reply,serializable}=require('../../operations/services/operations');
const {tenantUrl}=require('../../../utils/tenantUrl');
const hash=code=>crypto.createHash('sha256').update(code).digest('hex');
const partnerOnly=(req,res,next)=>req.platformAdmin.isPartner?next():res.status(403).json({success:false,message:'Partner access only'});
router.use(partnerOnly);
router.get('/colleges',wrap(async(req,res)=>{
 const rows=await db.tenant.findMany({where:{partnerId:req.platformAdmin.id},select:{id:true,name:true,slug:true,customDomain:true,status:true,plan:true,trialEndsAt:true,partnerNotes:true},orderBy:{createdAt:'desc'},take:200});
 reply(res,'Your colleges',rows.map(r=>({...r,portalUrl:tenantUrl(r,'/login')})));
}));
// Explicit per-college opt-in, bound to the current partner. Never return student rows.
router.get('/group-overview',wrap(async(req,res)=>{
 const partnerId=req.platformAdmin.id;
 const rows=await db.tenant.findMany({where:{partnerId,groupReportingEnabled:true,groupReportingPartnerId:partnerId,status:{in:['active','trialing']}},select:{id:true,name:true},take:201,orderBy:{name:'asc'}});
 if(rows.length>200)throw fail(409,'Group reporting supports up to 200 shared colleges per view');
 const report=[];
 for (let i=0;i<rows.length;i+=3) report.push(...await Promise.all(rows.slice(i,i+3).map(async r=>{
  const o=await require('../../operations/services/campusGrowth').overview(db,r.id);
  return {id:r.id,name:r.name,students:o.students,faculty:o.faculty,feePaid:o.feePaid,enquiries:o.enquiriesLast30Days,admitted:o.admittedFromThoseEnquiries,attendance:o.attendance.percentage};
 })));
 res.set('Cache-Control','private, no-store');reply(res,'Opted-in college aggregates',report);
}));
router.post('/invites',wrap(async(req,res)=>{
 const partnerId=req.platformAdmin.id;
 const code=crypto.randomBytes(24).toString('base64url'),expiresAt=new Date(Date.now()+7*86400000);
 await serializable(async tx=>{
   const partner=await tx.platformAdmin.findFirst({where:{id:partnerId,isPartner:true,disabled:false}});if(!partner)throw fail(403,'Partner disabled');
   if(await tx.partnerInvite.count({where:{partnerId,usedAt:null,expiresAt:{gt:new Date()}}})>=20)throw fail(409,'Use or wait for existing invitations before creating more');
   const invite=await tx.partnerInvite.create({data:{id:newId(),partnerId,codeHash:hash(code),expiresAt}});
   await tx.platformAudit.create({data:{id:newId(),admin:partner.email,action:'partner:invite',detail:{inviteId:invite.id}}});
 });
 res.set('Cache-Control','no-store');reply(res,'Share this one-time code securely with the college owner',{code,expiresAt},201);
}));
router.patch('/colleges/:id',wrap(async(req,res)=>{
 const partnerId=req.platformAdmin.id,notes=String(req.body?.notes||'').trim();if(notes.length>500)throw fail(400,'Notes must be at most 500 characters');
 const result=await serializable(async tx=>{
  const college=await tx.tenant.findFirst({where:{id:req.params.id,partnerId},select:{id:true,name:true,slug:true}});if(!college)throw fail(404,'College not found');
  const updated=await tx.tenant.updateMany({where:{id:college.id,partnerId},data:{partnerNotes:notes}});
  if(!updated.count)throw fail(404,'College not found');
  await tx.platformAudit.create({data:{id:newId(),admin:req.platformAdmin.email,tenantId:college.id,tenantSlug:college.slug,tenantName:college.name,action:'partner:notes-updated'}});
  return {id:college.id,partnerNotes:notes};
 });reply(res,'Notes saved',result);
}));
module.exports=router;
