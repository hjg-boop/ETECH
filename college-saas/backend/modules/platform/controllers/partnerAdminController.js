'use strict';
const wrap=require('express-async-handler'),bcrypt=require('bcryptjs');
const db=require('../../../services/db/prisma'),{newId}=require('../../../services/db/id'),{fail,reply,serializable}=require('../../operations/services/operations');
exports.list=wrap(async(req,res)=>reply(res,'Partners',await db.platformAdmin.findMany({where:{isPartner:true},select:{id:true,name:true,email:true,disabled:true,_count:{select:{partnerColleges:true}}},orderBy:{createdAt:'desc'},take:200})));
exports.create=wrap(async(req,res)=>{
 const name=String(req.body?.name||'').trim(),email=String(req.body?.email||'').trim().toLowerCase(),password=req.body?.password;
 if(name.length<2||name.length>120||email.length>254||!/^\S+@\S+\.\S+$/.test(email)||!require('../../../utils/passwordPolicy')(password))throw fail(400,'Enter name, email and a strong password (12+ characters)');
 const hashed=await bcrypt.hash(password,12);
 try{
  const row=await serializable(async tx=>{
   const p=await tx.platformAdmin.create({data:{id:newId(),name,email,password:hashed,isPartner:true},select:{id:true,name:true,email:true,disabled:true}});
   await tx.platformAudit.create({data:{id:newId(),admin:req.platformAdmin.email,action:'partner:created',detail:{partnerId:p.id}}});return p;
  });reply(res,'Partner created. Authenticator setup required on first login.',row,201);
 }catch(e){if(e.code==='P2002')throw fail(409,'Account already exists');throw e;}
});
exports.update=wrap(async(req,res)=>{
 if(typeof req.body?.disabled!=='boolean')throw fail(400,'Select account status');
 const disabled=req.body.disabled;
 await serializable(async tx=>{
  const changed=await tx.platformAdmin.updateMany({where:{id:req.params.id,isPartner:true},data:{disabled,tokenVersion:{increment:1}}});
  if(!changed.count)throw fail(404,'Partner not found');
  await tx.platformAudit.create({data:{id:newId(),admin:req.platformAdmin.email,action:disabled?'partner:disabled':'partner:enabled',detail:{partnerId:req.params.id}}});
 });reply(res,'Partner status updated',{disabled});
});
