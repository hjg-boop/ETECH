const express = require("express");
const router = express.Router();

const teaching = require('../controllers/teachingController');
const { getMarksSheet, upsertMarks, getStudentResult, getDepartmentResults } = teaching;
const { authorize } = require("../../../middleware/authMiddleware");
const { protectPostgres } = require("../../../middleware/postgresAuthMiddleware");
const guard = protectPostgres;

router.use(guard);
router.get("/progress-students", require("express-async-handler")(async(req,res)=>{
  const prisma=require("../../../services/db/prisma");
  const {tenantId,role,id}=req.user;
  const where={tenantId};
  if(role==="student") where.userId=id;
  else if(role==="parent") where.parents={some:{tenantId,parentId:id}};
  else if(role==="hod") where.branch={departmentId:req.user.departmentId || "unassigned"};
  else if(role!=="admin") {
    const grants=await require("../../workforce/services/workspaceGrants").effectiveWorkspaces(tenantId,id);
    if(!grants.has("examination_cell")) {
      if(role!=="faculty") return res.sendStatus(403);
      const faculty=await prisma.faculty.findFirst({where:{tenantId,userId:id}});
      const assignments=faculty?await prisma.facultyAssignment.findMany({where:{tenantId,facultyId:faculty.id},select:{branchId:true,year:true,semester:true,section:true}}):[];
      where.AND=[{OR:assignments.length?assignments:[{id:"unassigned"}]}];
    }
  }
  if(req.query.search) where.OR=[{rollNumber:{contains:String(req.query.search),mode:"insensitive"}},{user:{name:{contains:String(req.query.search),mode:"insensitive"}}}];
  const data=await prisma.student.findMany({where:require("../../../utils/programFilter").programWhere(where,req),take:100,orderBy:{rollNumber:"asc"},select:{id:true,rollNumber:true,branch:{select:{programType:true}},user:{select:{name:true}}}});
  res.json({success:true,data});
}));
router.get("/progress/:studentId", require("express-async-handler")(async(req,res)=>{
  const academic=require("../services/academicProgress");
  const student=await academic.studentFor(req,req.params.studentId);
  res.json({success:true,data:await academic.progress(student)});
}));
router.post("/backlogs/:id/republish", authorize("admin"), require("express-async-handler")(async(req,res)=>{
  const {serializable,fail}=require("../../operations/services/operations");
  if(req.impersonatedBy) throw fail(403,"Unavailable in support mode");
  const reason=String(req.body.reason||"").trim();
  const total=Number(req.body.total);
  if(reason.length<5 || reason.length>500 || !Number.isFinite(total) || total<0) throw fail(400,"Enter revised total and a reason");
  await serializable(async tx=>{
    const tenantId=req.user.tenantId;
    const mark=await tx.mark.findFirst({where:{tenantId,id:req.params.id},include:{subject:true,student:{include:{branch:true}}}});
    if(!mark?.publishedResult || mark.publishedResult.passed) throw fail(404,"Published backlog not found");
    if(req.body.publishedAt!==mark.publishedResult.publishedAt) throw fail(409,"The result changed. Refresh before saving");
    if(total>mark.maxMarks) throw fail(400,"Total exceeds maximum marks");
    const academic=require("../services/academicProgress");
    const result=academic.snapshot({...mark,total,internal:0,assignment:0,lab:0,examMarks:total},mark.student.branch,mark.subject);
    await tx.mark.update({where:{tenantId_id:{tenantId,id:mark.id}},data:{total,internal:0,assignment:0,lab:0,examMarks:total,grade:result.grade,gradePoints:result.gradePoints,status:"published",publishedResult:result}});
    await tx.auditLog.create({data:{id:require("../../../services/db/id").newId(),tenantId,userId:req.user.id,module:"results",action:"Backlog result republished",entityId:mark.id,meta:{reason,before:mark.publishedResult,after:result}}});
  });
  res.json({success:true});
}));
router.get("/sheet", authorize("faculty"), getMarksSheet);
router.post("/", authorize("faculty"), upsertMarks);
router.get("/result/mine", authorize("student"), getStudentResult);
router.get("/result/:studentId", authorize("admin", "hod", "faculty"), getStudentResult);
router.get("/department-summary", authorize("admin", "hod"), getDepartmentResults);

module.exports = router;
