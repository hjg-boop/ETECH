'use strict';
const router=require('express').Router(),wrap=require('express-async-handler');
const {protectPostgres}=require('../../../middleware/postgresAuthMiddleware'),{authorize}=require('../../../middleware/authMiddleware');
const upload=require('../../../middleware/uploadMiddleware').singleSpreadsheetUpload('file');
const {fail,reply,tenantOf}=require('../../operations/services/operations'),service=require('../services/erpImport');
const db=require('../../../services/db/prisma'),{audit}=require('../services/audit');
router.use(protectPostgres,authorize('admin'));
router.post('/columns',upload,wrap(async(req,res)=>reply(res,'Columns read',{headers:service.sheet(req.file?.buffer).headers,fields:service.FIELDS,required:service.required})));
for(const action of ['preview','commit'])router.post('/'+action,upload,wrap(async(req,res)=>{
 const tenantId=tenantOf(req),tenant=await db.tenant.findUniqueOrThrow({where:{id:tenantId},select:{id:true,plan:true,limitOverrides:true}});
 let mapping;try{mapping=JSON.parse(req.body.mapping||'{}');}catch{throw fail(400,'Invalid column mapping');}
 if(!mapping||Array.isArray(mapping)||typeof mapping!=='object')throw fail(400,'Invalid column mapping');
 const kind=req.body.kind,rows=service.mapped(kind,service.sheet(req.file?.buffer),mapping);
 const result=action==='preview'?await service.preview(tenant,kind,rows):await service.commit(tenant,req.user.id,kind,rows,req.body.digest);
 if(action==='preview')await audit(req,tenantId,{module:'imports',action:'External ERP import preview',meta:{kind,total:result.total,rejected:result.rejected}});
 reply(res,action==='preview'?'Preview complete':'Import committed',result);
}));
module.exports=router;
