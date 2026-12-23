'use strict';
const crypto=require('node:crypto'),bcrypt=require('bcryptjs'),XLSX=require('xlsx');
const db=require('../../../services/db/prisma'),{newId}=require('../../../services/db/id'),{fail,serializable}=require('../../operations/services/operations');
const {limitsFor}=require('../../../config/plans'),{validTerm}=require('../../../utils/programTerms');
const {parseResidence,parseYesNo}=require('../../../utils/studentServices');
const {currentAcademicYear}=require('../../academics/services/academicYear');
const {paise,rupees}=require('../../../services/paymentGateway');
const FIELDS={
 students:['Name','Email','Phone','RollNumber','BranchCode','Year','Semester','Section','AdmissionYear','ResidenceType','UsesCollegeBus','ParentPhone'],
 staff:['Name','Email','Phone','Role','DepartmentCode','EmployeeId','Designation'],
 parents:['Name','Email','Phone','ChildRollNumber'],
 fees:['RollNumber','AcademicYear','OutstandingBalance']
};
const required={students:['Name','Email','RollNumber','BranchCode','Year','Semester','Section','AdmissionYear'],staff:['Name','Email','Role'],parents:['Name','Email','ChildRollNumber'],fees:FIELDS.fees};
const normalize=v=>String(v??'').trim();
const safe=(v,n=180)=>{const s=normalize(v);if(s.length>n||/[\x00-\x1f]/.test(s))throw fail(400,'Invalid or overlong cell');return s;};
function sheet(buffer){
 if(!Buffer.isBuffer(buffer)||buffer.length>5*1024*1024)throw fail(400,'Upload a spreadsheet up to 5 MB');
 let rows;try{
  const w=XLSX.read(buffer,{type:'buffer',sheetRows:202});const s=w.Sheets[w.SheetNames[0]];
  rows=XLSX.utils.sheet_to_json(s,{header:1,defval:'',raw:true,blankrows:false});
 }catch{throw fail(400,'Unable to read spreadsheet');}
 if(rows.length<2||rows.length>201||rows[0].length>80)throw fail(400,'Use 1–200 data rows and at most 80 columns per batch');
 const headers=rows.shift().map(v=>safe(v,100));
 if(headers.some(h=>!h)||new Set(headers).size!==headers.length)throw fail(400,'Column headers must be nonempty and unique');
 return {headers,rows};
}
function mapped(kind,source,mapping={}){
 if(!FIELDS[kind])throw fail(400,'Choose a data type');
 for(const k of required[kind])if(!source.headers.includes(mapping[k]||k))throw fail(400,'Map required column: '+k);
 return source.rows.map((raw,i)=>{
  const cells={};
  for(const k of FIELDS[kind]){
   const col=source.headers.indexOf(mapping[k]||k);
   if(col>=0)cells[k]=safe(raw[col]);
   if(['RollNumber','ChildRollNumber','EmployeeId'].includes(k)&&typeof raw[col]==='number')cells._numericCode=true;
  }
  return {row:i+2,cells};
 });
}
const digest=(kind,rows)=>crypto.createHash('sha256').update(JSON.stringify([kind,rows])).digest('hex');
const mapBy=(rows,key)=>new Map(rows.map(r=>[String(r[key]).toUpperCase(),r]));
async function validate(tx,tenant,kind,rows) {
 const tenantId=tenant.id;
 const [branches,depts,students,users,faculty,years,settings,accounts]=await Promise.all([
  tx.branch.findMany({where:{tenantId},select:{id:true,code:true,totalYears:true,termsPerYear:true}}),
  tx.department.findMany({where:{tenantId},select:{id:true,code:true}}),
  tx.student.findMany({where:{tenantId},select:{id:true,rollNumber:true,studentStatus:true,admissionYear:true}}),
  tx.user.findMany({where:{tenantId},select:{id:true,email:true,role:true,phone:true}}),
  tx.faculty.findMany({where:{tenantId},select:{employeeId:true}}),
  tx.academicYear.findMany({where:{tenantId},select:{label:true,isCurrent:true}}),
  tx.collegeSettings.findUnique({where:{tenantId},select:{currentAcademicYear:true}}),
  kind==='fees'?tx.studentFeeAccount.findMany({where:{tenantId},select:{studentId:true,academicYear:true}}):[]
 ]);
 const b=mapBy(branches,'code'),d=mapBy(depts,'code'),s=mapBy(students,'rollNumber'),u=mapBy(users,'email'),f=mapBy(faculty,'employeeId');
 const current=settings?.currentAcademicYear||years.find(y=>y.isCurrent)?.label||await currentAcademicYear(tenantId);
 const existing=new Set(accounts.map(a=>a.studentId+':'+a.academicYear)),seen=new Set(),valid=[],errors=[];
 const limits=limitsFor(tenant);let countStudents=students.filter(x=>x.studentStatus==='active').length,countFaculty=faculty.length;
 for(const entry of rows){
  const v=entry.cells;
  try{
   if(v._numericCode)throw fail(400,'Store roll and employee numbers as text to preserve leading zeros');
   for(const field of required[kind])if(!v[field])throw fail(400,'Missing '+field);
   let output,key;
   if(kind==='fees'){
    const student=s.get(v.RollNumber.toUpperCase());
    if(!student)throw fail(400,'Student roll number not found in this college');
    if(!/^\d{4}-\d{2}$/.test(v.AcademicYear)||!years.some(y=>y.label===v.AcademicYear)||v.AcademicYear>=current)throw fail(400,'Choose an existing historical academic year (not the current year)');
    const amount=paise(v.OutstandingBalance);if(amount>999999999999)throw fail(400,'Opening balance too large');
    key=student.id+':'+v.AcademicYear;if(existing.has(key))throw fail(409,'Fee account already exists; it will not be overwritten');
    output={studentId:student.id,academicYear:v.AcademicYear,amount:rupees(amount)};
   }else{
    const email=v.Email.toLowerCase();
    if(email.length>254||!/^\S+@\S+\.\S+$/.test(email))throw fail(400,'Invalid email address');
    key=email;
    const prior=u.get(email.toUpperCase());
    if(prior&&!(kind==='parents'&&prior.role==='parent'))throw fail(409,'Email already belongs to an account in this college. Use a different email.');
    if(v.Phone&&!/^\+?\d{7,15}$/.test(v.Phone))throw fail(400,'Invalid phone number');
    output={name:v.Name,email,phone:v.Phone||null};
    if(kind==='students'){
     const branch=b.get(v.BranchCode.toUpperCase()),roll=v.RollNumber.toUpperCase(),year=Number(v.Year),semester=Number(v.Semester),admissionYear=Number(v.AdmissionYear);
     if(!branch||year>branch.totalYears||!validTerm(year,semester,branch.termsPerYear))throw fail(400,'Invalid branch, year or term');
     if(!Number.isInteger(admissionYear)||admissionYear<2000||admissionYear>2100||!new RegExp('^'+String(admissionYear%100).padStart(2,'0')+branch.code.toUpperCase().replace(/[^A-Z0-9]/g,'')+'\\d{3,}$').test(roll))throw fail(400,'Roll number does not match admission year and branch');
     if(s.has(roll)||seen.has('roll:'+roll))throw fail(409,'Duplicate roll number');
     if(limits.students!=null&&countStudents>=limits.students)throw fail(402,'Student limit reached');
     const residence=parseResidence(v.ResidenceType||''),usesCollegeBus=parseYesNo(v.UsesCollegeBus||'');
     if(!residence||usesCollegeBus===null)throw fail(400,'Invalid residence or transport value');
     if(v.ParentPhone&&!/^\+?\d{7,15}$/.test(v.ParentPhone))throw fail(400,'Invalid parent phone');
     output.student={rollNumber:roll,branchId:branch.id,year,semester,admissionYear,section:v.Section.toUpperCase(),residence,usesCollegeBus,parentPhone:v.ParentPhone||null};
    } else if(kind==='staff'){
     const role=v.Role.toLowerCase();
     if(!['faculty','staff','accountant'].includes(role))throw fail(400,'Import faculty, staff or accountant only; assign privileged roles manually');
     const department=d.get((v.DepartmentCode||'').toUpperCase());
     if(v.DepartmentCode&&!department)throw fail(400,'Department not found in this college');
     output.role=role;output.departmentId=department?.id||null;
     if(role==='faculty'){
      if(!department||!v.EmployeeId||f.has(v.EmployeeId.toUpperCase())||seen.has('employee:'+v.EmployeeId.toUpperCase()))throw fail(400,'Faculty requires a valid department and unused employee ID');
      if(limits.faculty!=null&&countFaculty>=limits.faculty)throw fail(402,'Faculty limit reached');
      output.faculty={departmentId:department.id,employeeId:v.EmployeeId,designation:v.Designation||'Assistant Professor'};
     }
    } else {
     const student=s.get(v.ChildRollNumber.toUpperCase());if(!student)throw fail(400,'Linked child not found in this college');
     if(prior&&normalize(prior.phone)!==normalize(v.Phone))throw fail(400,'Existing parent phone differs; review manually');
     output.parentId=prior?.id;output.studentId=student.id;
     key=email+':'+student.id;
     if(prior&&await tx.parentChild.findFirst({where:{tenantId,parentId:prior.id,studentId:student.id}}))throw fail(409,'Parent link already exists');
     // New parent accounts can link only one child per file; subsequent batches link siblings.
     if(!prior&&seen.has('parent:'+email))throw fail(409,'Import first child, then link remaining siblings in a second batch');
    }
   }
   if(seen.has(key))throw fail(409,'Duplicate row');
   seen.add(key);
   if(output.student){countStudents++;seen.add('roll:'+output.student.rollNumber);}
   if(output.faculty){countFaculty++;seen.add('employee:'+output.faculty.employeeId.toUpperCase());}
   if(kind==='parents'&&!output.parentId)seen.add('parent:'+output.email);
   valid.push({row:entry.row,data:output});
  }catch(e){if(!e.statusCode)throw e;errors.push({row:entry.row,error:e.message});}
 }
 return {valid,errors,total:rows.length,validCount:valid.length,rejected:errors.length};
}
async function preview(tenant,kind,rows){
 const r=await validate(db,tenant,kind,rows);
 return {total:r.total,validCount:r.validCount,rejected:r.rejected,errors:r.errors,digest:digest(kind,rows)};
}
async function commit(tenant,actorId,kind,rows,expected){
 const key=digest(kind,rows);if(key!==expected)throw fail(409,'Spreadsheet or mapping changed. Preview again.');
 const tenantId=tenant.id;
 const prior=await db.erpImportBatch.findUnique({where:{tenantId_digest:{tenantId,digest:key}}});
 if(prior)return {...prior.summary,replayed:true};
 // High-entropy undisclosed credentials. No passwords are imported or returned;
 // existing password-reset flow lets each person choose a private password.
 const hashes=kind==='fees'?[]:await Promise.all(rows.map(()=>bcrypt.hash(crypto.randomBytes(32).toString('base64url'),10)));
 const work=async tx=>{
  const old=await tx.erpImportBatch.findUnique({where:{tenantId_digest:{tenantId,digest:key}}});if(old)return {...old.summary,replayed:true};
  const r=await validate(tx,tenant,kind,rows);
  if(r.rejected)throw fail(409,'Some rows are invalid or changed since preview. Correct the rejected rows and preview again. Nothing was imported.');
  for(const [i,{data:v}] of r.valid.entries()){
   if(kind==='fees'){
    const id=newId();
    await tx.studentFeeAccount.create({data:{id,tenantId,studentId:v.studentId,academicYear:v.academicYear,totalAmount:v.amount,importedOpeningBalance:true}});
    await tx.feeAccountHead.create({data:{id:newId(),tenantId,accountId:id,category:'other',label:'Imported opening balance',amount:v.amount,addedById:actorId}});
   }else{
    const id=v.parentId||newId();
    if(!v.parentId)await tx.user.create({data:{id,tenantId,name:v.name,email:v.email,phone:v.phone,password:hashes[i],mustChangePassword:true,role:kind==='students'?'student':kind==='parents'?'parent':v.role,departmentId:v.departmentId||null}});
    if(v.student)await tx.student.create({data:{id:newId(),tenantId,userId:id,...v.student}});
    if(v.faculty)await tx.faculty.create({data:{id:newId(),tenantId,userId:id,...v.faculty}});
    if(kind==='parents')await tx.parentChild.create({data:{tenantId,parentId:id,studentId:v.studentId}});
   }
  }
  const summary={total:r.total,imported:r.validCount,rejected:0};
  const batch=await tx.erpImportBatch.create({data:{id:newId(),tenantId,actorId,digest:key,kind,summary}});
  await tx.auditLog.create({data:{id:newId(),tenantId,userId:actorId,module:'imports',action:'External ERP import committed',entityType:'ErpImportBatch',entityId:batch.id,meta:{kind,...summary}}});
  return summary;
 };
 try{return await serializable(work,{timeout:30000});}
 catch(e){if(e.code==='P2002'){const old=await db.erpImportBatch.findUnique({where:{tenantId_digest:{tenantId,digest:key}}});if(old)return {...old.summary,replayed:true};throw fail(409,'A matching record already exists. Preview again.');}throw e;}
}
module.exports={FIELDS,required,sheet,mapped,preview,commit};
