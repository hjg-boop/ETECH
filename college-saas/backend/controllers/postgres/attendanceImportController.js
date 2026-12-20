const asyncHandler=require('express-async-handler'),XLSX=require('xlsx');
const db=require('../../services/db/prisma');
const {tenantOf,fail,reply}=require('../../services/postgres/operations');
const service=require('../../services/postgres/attendanceImport');
const actor=req=>String(req.user.id||req.user._id);
const kindOf=req=>{
 const kind=String(req.query.kind||req.body?.kind||'detailed');
 if(!Object.hasOwn(service.headers,kind))throw fail(400,'Choose detailed or summary import');
 return kind;
};
exports.template=asyncHandler(async(req,res)=>{
 const kind=kindOf(req),format=req.query.format||'xlsx',head=service.headers[kind];
 if(!['xlsx','csv'].includes(format))throw fail(400,'Choose CSV or Excel');
 const help=kind==='detailed'?['RollNumber must be text / రోల్ నంబర్ టెక్స్ట్‌గా ఉండాలి','Date YYYY-MM-DD or DD-MM-YYYY; past dates only / గత తేదీలు మాత్రమే','Period 1–30. Status P (present), A (absent), L (late).']:['RollNumber must be text / రోల్ నంబర్ టెక్స్ట్‌గా ఉండాలి','Use current enrollment year and semester / ప్రస్తుత సంవత్సరం, సెమిస్టర్','ClassesAttended must be <= ClassesHeld. DateFrom and DateTo are optional; no overlap with records.'];
 const sheet=XLSX.utils.aoa_to_sheet([head]);sheet['!cols']=head.map(()=>({wch:22}));
 if(format==='csv'){
   res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="attendance-'+kind+'.csv"'});
   return res.send('\uFEFF'+XLSX.utils.sheet_to_csv(sheet));
 }
 const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,sheet,'Attendance');XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Instructions / సూచనలు'],...help.map(x=>[x])]),'Instructions');
 // Preformat blank input cells as text without creating sample student records.
 const range=XLSX.utils.decode_range('A2:'+XLSX.utils.encode_col(head.length-1)+'101');
 for(let r=range.s.r;r<=range.e.r;r++)for(let c=range.s.c;c<=range.e.c;c++)if(['RollNumber','Date','DateFrom','DateTo','SubjectCode'].includes(head[c]))sheet[XLSX.utils.encode_cell({r,c})]={t:'s',v:'',z:'@'};
 sheet['!ref']='A1:'+XLSX.utils.encode_col(head.length-1)+'101';
 res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').attachment('attendance-'+kind+'.xlsx').send(XLSX.write(book,{type:'buffer',bookType:'xlsx'}));
});
exports.preview=asyncHandler(async(req,res)=>{
 const kind=kindOf(req),rows=service.parseFile(req.file,kind);
 reply(res,'Attendance import preview',await service.preview(tenantOf(req),actor(req),kind,rows,req.body.replaceLive==='true'));
});
exports.commit=asyncHandler(async(req,res)=>reply(res,'Attendance import committed',await service.commit(tenantOf(req),actor(req),String(req.params.id))));
exports.undo=asyncHandler(async(req,res)=>reply(res,'Attendance import undone',await service.undo(tenantOf(req),actor(req),String(req.params.id))));
exports.list=asyncHandler(async(req,res)=>reply(res,'Attendance import history',await db.attendanceImportBatch.findMany({where:{tenantId:tenantOf(req),status:{in:['committed','undone']}},orderBy:{createdAt:'desc'},take:100,select:{id:true,kind:true,status:true,rowCount:true,replaceLive:true,importedAt:true,undoneAt:true}})));
