const test=require('node:test'),assert=require('node:assert/strict');
const {dailySummaries}=require('../../modules/attendance/services/attendanceSummary');
const {localClock,closed,dateOnly}=require('../../modules/attendance/services/attendanceDayFlow');
test('one day per student, duplicate periods do not inflate day counts, absent then present is late',()=>{
 const day=dateOnly('2026-01-05'),s=(p,status)=>({date:day,periodNumber:p,records:[{student:'one',status}]});
 const ds=dailySummaries([s(1,'absent'),s(2,'present'),s(2,'present'),s(3,'excused')]);
 assert.equal(ds.length,1);assert.equal(ds[0].held,2);assert.equal(ds[0].present,1);assert.equal(ds[0].status,'late');assert.equal(ds[0].excused,1);
 const converted=dailySummaries([s(1,'late'),s(2,'present')]);
 assert.equal(converted.length,1);assert.equal(converted[0].present,2);assert.equal(converted[0].status,'late');
 assert.equal(dailySummaries([s(1,'present'),s(2,'absent')])[0].status,'partial');
 assert.equal(dailySummaries([s(1,'unknown')]).length,0);
});
test('day closure uses India local date and configured cutoff',()=>{
 assert.equal(localClock(new Date('2026-01-04T20:00:00Z')).day,'2026-01-05');
 assert.equal(closed(dateOnly('2026-01-05'),{absenceCutoff:'17:00'},new Date('2026-01-05T11:29:00Z')),false);
 assert.equal(closed(dateOnly('2026-01-05'),{absenceCutoff:'17:00'},new Date('2026-01-05T11:30:00Z')),true);
});
