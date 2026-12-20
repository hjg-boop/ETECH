const test=require('node:test'), assert=require('node:assert/strict');
const {termRange,validTerm}=require('../utils/programTerms');
const {gradeFor}=require('../utils/teachingRules');
const {cohortYearForStudent}=require('../utils/studentCohort');
test('annual, semester and trimester term ranges',()=>{
 assert.deepEqual(termRange(2,3),{first:4,last:6});
 for(const n of [1,2,3]){assert.equal(validTerm(2,n+1,n),true);assert.equal(validTerm(2,1,n),false);}
});
test('program grading applies only when supplied and lateral fee cohort takes precedence',()=>{
 const policy={passPercent:50,bands:[{min:50,grade:'P',points:5},{min:0,grade:'F',points:0}]};
 assert.equal(gradeFor(45,100,policy).grade,'F');assert.equal(gradeFor(60,100,policy).grade,'P');
 assert.equal(cohortYearForStudent({admissionYear:2026,feeCohortYear:2025}),2025);
});
