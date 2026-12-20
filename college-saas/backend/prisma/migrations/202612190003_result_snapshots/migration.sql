ALTER TABLE "marks" ADD COLUMN "publishedResult" JSONB;
-- Preserve the grade already published. New policy calculations happen only on republication.
UPDATE "marks" m SET "publishedResult" = jsonb_build_object(
  'internal',m.internal,'assignment',m.assignment,'lab',m.lab,'examMarks',m."examMarks",
  'total',m.total,'maxMarks',m."maxMarks",'grade',m.grade,'gradePoints',m."gradePoints",
  'credits',s.credits,'subjectCode',s."subjectCode",'subjectName',s."subjectName",
  'passed',COALESCE(m."gradePoints",0)>0,'publishedAt',m."updatedAt",
  'programType',b."programType",'policy',b."gradingPolicy"
) FROM subjects s, students st, branches b
WHERE m.status='published' AND s.id=m."subjectId" AND s."tenantId"=m."tenantId"
  AND st.id=m."studentId" AND st."tenantId"=m."tenantId"
  AND b.id=st."branchId" AND b."tenantId"=m."tenantId";
