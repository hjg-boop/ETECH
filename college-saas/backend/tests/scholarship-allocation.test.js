const test=require('node:test');
const assert=require('node:assert/strict');
const {accountFunding,headAllocation,installmentAllocation,paise}=require('../modules/finance/services/scholarshipAllocation');
test('randomized fee allocations conserve paise across payments, refunds, fines and cohort adjustments',()=>{
 let seed=42;
 const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
 for(let run=0;run<5000;run++){
  const heads=Array.from({length:1+random(7)},(_,i)=>{
   const amount=random(1000000),paid=random(amount+1);
   return {id:String(i),category:i?'other':'college',label:i===6?'Late fine: Installment 1':'Fee',amount:amount/100,paid:paid/100};
  });
  // Reversals and cohort changes are reflected in the current charges and cash ledger totals.
  const total=heads.reduce((s,h)=>s+paise(h.amount),0),paid=heads.reduce((s,h)=>s+paise(h.paid),0);
  const received=random(total+10000),account={heads,totalAmount:total/100,paidAmount:paid/100,scholarships:[{receivedAmount:received/100,awardedAmount:(received+1000)/100}]};
  const funding=accountFunding(account),allocated=headAllocation(account);
  assert.equal(total,paid+paise(funding.scholarshipApplied)+paise(funding.balance));
  assert.equal(received,paise(funding.scholarshipApplied)+paise(funding.unallocatedScholarship));
  assert.equal(allocated.reduce((s,h)=>s+paise(h.balance),0),paise(funding.balance));
  for(const h of allocated) assert.equal(paise(h.amount),paise(h.paid)+paise(h.balance)+paise(h.scholarshipApplied));
 }
});
test('pending awards do not reduce fees and credit applies in stable order with fines last',()=>{
 const account={totalAmount:1100,paidAmount:0,scholarships:[{awardedAmount:1000,receivedAmount:600}],heads:[
 {id:'f',label:'Late fine: Installment 1',category:'other',amount:100,paid:0},
 {id:'h',label:'Hostel',category:'hostel',amount:500,paid:0},
 {id:'t',label:'College',category:'college',amount:500,paid:0}]};
 assert.deepEqual(headAllocation(account).map(h=>[h.id,h.balance]),[['t',0],['h',400],['f',100]]);
 const plan=[{sequence:2,amount:500,paidAmount:0},{sequence:1,amount:500,paidAmount:0}];
 assert.deepEqual(installmentAllocation(account,plan).map(i=>i.balance),[0,400]);
 assert.equal(accountFunding({...account,scholarships:[{awardedAmount:5000,receivedAmount:0}]}).balance,1100);
 assert.throws(()=>paise('0.001'));
});
