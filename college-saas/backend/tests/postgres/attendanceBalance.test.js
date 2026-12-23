const test=require('node:test'),assert=require('node:assert/strict');
const {countAttendance}=require('../../modules/attendance/services/attendanceBalance');
test('opening balances count once, dated reports never allocate ambiguous summaries',()=>{
 const b={studentId:'s',subjectId:'m',year:1,semester:1,classesHeld:10,classesAttended:8,rangeStart:'2026-01-01',rangeEnd:'2026-01-10'};
 const s=(date,status)=>({subjectId:'m',year:1,semester:1,date,records:[{student:'s',status}]});
 const rows=[s('2026-01-05','absent'),s('2026-01-11','late'),s('2026-01-12','excused')];
 assert.deepEqual(countAttendance(rows,[b]).get('s'),{present:9,total:11,openingHeld:10,openingAttended:8,excludedOpeningHeld:0,excludedOpeningAttended:0});
 assert.equal(countAttendance(rows,[b],{since:'2026-01-05'}).get('s').total,1);
 assert.equal(countAttendance(rows,[b],{since:'2026-01-05'}).get('s').excludedOpeningHeld,10);
 assert.equal(countAttendance(rows,[]).get('s').total,2);
});
