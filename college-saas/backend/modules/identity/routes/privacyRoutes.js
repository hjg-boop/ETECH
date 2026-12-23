const router=require('express').Router(), wrap=require('express-async-handler');
const {protectPostgres}=require('../../../middleware/postgresAuthMiddleware');
const {authorize}=require('../../../middleware/authMiddleware');
const prisma=require('../../../services/db/prisma'), {audit}=require('../../data/services/audit');
const {createLimiter}=require('../../../middleware/rateLimit');
router.use(protectPostgres,authorize('admin'),createLimiter({windowMs:3600000,max:50,keyFn:r=>r.user.id}));
const find=async(req)=>prisma.student.findFirst({where:{tenantId:req.user.tenantId,id:req.params.id},
 include:{user:{select:{id:true,name:true,email:true,phone:true,status:true,photo:true}},branch:{select:{code:true}}}});
router.get('/students/:id/export',wrap(async(req,res)=>{
 const student=await find(req);if(!student)return res.status(404).json({success:false,message:'Student not found'});
 const data=await require('../../people/services/studentPrivacy').exportStudent(prisma,student);
 await audit(req,req.user.tenantId,{module:'privacy',action:'Student data export',entityId:student.id});
 res.set('Cache-Control','no-store').json({success:true,data});
}));
router.post('/students/:id/anonymise',wrap(async(req,res)=>{
 if(req.impersonatedBy || req.body.confirm!==true) return res.status(400).json({success:false,message:'Explicit confirmation required'});
 const student=await find(req);if(!student)return res.status(404).json({success:false,message:'Student not found'});
 const verification=await require('../../people/services/studentPrivacy').anonymise(prisma,req,student);
 res.json({success:true,message:'Anonymisation finished. Review the verification report for retained data and pending files.',data:verification});
}));
router.put('/students/:id/consent',wrap(async(req,res)=>{
 const {channel,granted,evidence}=req.body;
 if(!['sms','whatsapp'].includes(channel)||typeof granted!=='boolean'||(granted&&(!evidence||typeof evidence!=='string'||evidence.length>300)))return res.status(400).json({success:false,message:'Invalid consent'});
 const student=await find(req);if(!student)return res.status(404).json({success:false,message:'Student not found'});
 const key={tenantId:req.user.tenantId,studentId:student.id,channel};
 await prisma.messagingConsent.upsert({where:{tenantId_studentId_channel:key},create:{...key,granted,recordedBy:req.user.id,evidence:evidence||null},update:{granted,recordedBy:req.user.id,evidence:evidence||null}});
 await audit(req,req.user.tenantId,{module:'privacy',action:'Parent messaging consent updated',entityId:student.id,meta:{channel,granted}});
 res.json({success:true});
}));
module.exports=router;
