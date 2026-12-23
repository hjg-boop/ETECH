const crypto = require('node:crypto');
const { Prisma } = require('@prisma/client');
const storage = require('../../../services/fileStorage');
const { newId } = require('../../../services/db/id');
const privateField = /password|token|secret|otp|hash|encryption|credential/i;
const freeText = new Set(['notes','reason','destination','message','description','comments','feedback','address','fatherName','motherName','parentPhone','contactPhone','emergencyContact','phone','email','answer']);
const documents = new Set(['photo','resume','offerLetter','documents','attachments','answers','responses','files']);
const retained = new Set(['AuditLog','PlatformAudit','WalletTransaction','Payment','CanteenTopup','PrivacyFileDeletion']);
const delegate = model => model.name[0].toLowerCase()+model.name.slice(1);
function linkedModels(student) {
  return Prisma.dmmf.datamodel.models.flatMap(model => {
    if (model.name === 'User' || model.name === 'Student' || !model.fields.some(f=>f.name==='tenantId')) return [];
    const keys = model.fields.filter(f=>['studentId','enrolledStudentId','userId'].includes(f.name));
    if (!keys.length) return [];
    return [{model,where:{tenantId:student.tenantId,OR:keys.map(f=>({[f.name]:f.name==='userId'?student.userId:student.id}))}}];
  });
}
function selectFields(model) {
  return Object.fromEntries(model.fields.filter(f=>f.kind!=='object' && !privateField.test(f.name)).map(f=>[f.name,true]));
}
function fileReferences(value, list = []) {
  if (Array.isArray(value)) for (const child of value) fileReferences(child,list);
  else if (value && typeof value === 'object') {
    if (typeof value.url === 'string') list.push(value);
    for (const child of Object.values(value)) fileReferences(child,list);
  } else if (typeof value === 'string' && /\/(uploads|cloud-files)\//.test(value)) list.push({url:value});
  return list;
}
function ownedFile(reference, tenantId) {
  const url = reference.url;
  if (typeof url !== 'string') return false;
  if (url.includes('/cloud-files/')) return storage.cloudFile(url.split('/cloud-files/')[1].split('?')[0])?.tenant === tenantId;
  if (url.includes('/uploads/')) {
    const path = storage.resolveLocalUpload(url);
    return Boolean(path && path.startsWith(require('node:path').join(storage.UPLOAD_DIR,tenantId)+require('node:path').sep));
  }
  return typeof reference.publicId === 'string' && reference.publicId.split('/').includes(tenantId) &&
    (reference.resourceType === 'r2' || url.startsWith('https://res.cloudinary.com/'));
}
async function exportStudent(db, student) {
  const records = {}, coverage = [];
  for (const {model,where} of linkedModels(student)) {
    const rows = await db[delegate(model)].findMany({where,select:selectFields(model),take:10001});
    records[model.name] = rows.slice(0,10000);
    coverage.push({model:model.name,exported:Math.min(rows.length,10000),truncated:rows.length>10000});
  }
  return {student,records,verification:{coverage,retained:['Shared class records, immutable audit trails, provider logs and backups require a separate retention review.'],files:'Export includes stored references. External file bytes require authorized storage retrieval.'}};
}
async function anonymise(db, req, student) {
  const tenantId = student.tenantId;
  const report = {updated:[],files:[],retained:[...retained],uncovered:['Names inside shared attendance JSON, notices, class records, immutable audit records, external provider logs and backups.']};
  await db.$transaction(async tx => {
    const refs = fileReferences(student.user.photo);
    for (const {model,where} of linkedModels(student)) {
      if (retained.has(model.name)) continue;
      const fields=model.fields.filter(f=>freeText.has(f.name)||documents.has(f.name)||(model.name==="CampusDevelopment"&&["title","organization","reviewNote"].includes(f.name)));
      if (!fields.length) continue;
      const data={}, selection=Object.fromEntries(fields.map(f=>[f.name,true]));
      const rows=await tx[delegate(model)].findMany({where,select:selection,take:10001});
      if(rows.length>10000) throw Object.assign(new Error('This export needs a batch privacy review'),{statusCode:409});
      refs.push(...fileReferences(rows));
      for(const f of fields) {
        if(f.kind==='scalar'&&f.type==='String') data[f.name]=f.isRequired?'[Anonymised]':null;
        if(f.kind==='scalar'&&f.type==='Json') data[f.name]=f.isRequired?{}:Prisma.DbNull;
      }
      if(Object.keys(data).length) {
        const result=await tx[delegate(model)].updateMany({where,data});
        report.updated.push({model:model.name,count:result.count,fields:Object.keys(data)});
      }
    }
    for(const ref of refs) {
      if(!ownedFile(ref,tenantId)) {report.files.push({status:'manual-review',reason:'External or unverified storage ownership'});continue;}
      const reference={url:ref.url,publicId:ref.publicId,resourceType:ref.resourceType};
      const key=crypto.createHash('sha256').update(JSON.stringify(reference)).digest('hex');
      await tx.privacyFileDeletion.upsert({where:{tenantId_referenceHash:{tenantId,referenceHash:key}},create:{id:newId(),tenantId,studentId:student.id,referenceHash:key,reference},update:{}});
    }
    await tx.user.updateMany({where:{tenantId,id:student.userId},data:{name:'Anonymised student',email:student.id+'@anonymous.invalid',phone:null,photo:Prisma.DbNull,status:'inactive',password:crypto.randomBytes(48).toString('hex'),resetTokenHash:null,resetTokenExpires:null,verifyTokenHash:null,verifyTokenExpires:null,mfaSecretEnc:null,mfaPendingSecretEnc:null,mfaRecoveryHashes:[]}});
    await tx.student.updateMany({where:{tenantId,id:student.id},data:{fatherName:null,motherName:null,parentPhone:null}});
    await tx.campusEventRegistration.updateMany({where:{tenantId,userId:student.userId},data:{checkInHash:null}});
    await tx.campusClinicVisit.deleteMany({where:{tenantId,studentId:student.id}});
    await tx.campusClubMember.deleteMany({where:{tenantId,studentId:student.id}});
    await tx.messagingConsent.deleteMany({where:{tenantId,studentId:student.id}});
    await tx.auditLog.create({data:{id:newId(),tenantId,userId:req.user.id,module:'privacy',action:'Student anonymisation completed',entityId:student.id,meta:{models:report.updated}}});
  });
  const deletions=await db.privacyFileDeletion.findMany({where:{tenantId,studentId:student.id,status:{not:'deleted'}}});
  for(const job of deletions) {
    let status='failed';
    try { if(ownedFile(job.reference,tenantId) && await storage.deleteStoredFile(job.reference)) status='deleted'; } catch {}
    await db.privacyFileDeletion.updateMany({where:{tenantId,id:job.id},data:{status,attempts:{increment:1}}});
    report.files.push({id:job.id,status});
  }
  report.complete=report.files.every(f=>f.status==='deleted') && report.uncovered.length===0;
  return report;
}
module.exports={exportStudent,anonymise,ownedFile,linkedModels};
