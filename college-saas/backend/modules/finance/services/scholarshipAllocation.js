// Store/display values in rupees at the API boundary; perform every allocation in integer paise.
const { Decimal } = require('@prisma/client/runtime/library');
function paise(value) {
  const amount = new Decimal(value == null ? 0 : String(value)).times(100).toNumber();
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Invalid monetary amount');
  return amount;
}
const rupees = value => value / 100;
function credit(rows) {
  return (rows || []).reduce((sum, row) => sum + paise(row.receivedAmount), 0);
}
function accountFunding(account) {
  const unpaid = Math.max(0, paise(account.totalAmount) - paise(account.paidAmount));
  const received = credit(account.scholarships), applied = Math.min(unpaid, received);
  return { balance:rupees(unpaid-applied), scholarshipApplied:rupees(applied), unallocatedScholarship:rupees(received-applied) };
}
function allocate(rows, received, paidField) {
  return rows.map(row => {
    const unpaid = Math.max(0, paise(row.amount)-paise(row[paidField]));
    const applied = Math.min(unpaid, received);
    received -= applied;
    return {...row, scholarshipApplied:rupees(applied),balance:rupees(unpaid-applied)};
  });
}
function priority(head) {
  if (head.label?.startsWith('Late fine:')) return 3;
  return head.category === 'college' ? 0 : 1;
}
function headAllocation(account) {
  const sorted=[...(account.heads || [])].sort((a,b)=>priority(a)-priority(b) ||
    (+new Date(a.createdAt||0)- +new Date(b.createdAt||0)) || String(a.id).localeCompare(String(b.id)));
  return allocate(sorted,credit(account.scholarships),'paid');
}
function installmentAllocation(account, rows) {
  const principal = headAllocation(account).filter(h=>priority(h)<3).reduce((sum,h)=>sum+paise(h.scholarshipApplied),0);
  return allocate([...rows].sort((a,b)=>a.sequence-b.sequence),principal,'paidAmount');
}
const fundingInclude = {heads:{orderBy:{createdAt:'asc'}},scholarships:{select:{receivedAmount:true}}};
async function readFunding(db,tenantId,id) {
  return db.studentFeeAccount.findFirstOrThrow({where:{tenantId,id},include:fundingInclude});
}
module.exports={paise,rupees,accountFunding,headAllocation,installmentAllocation,fundingInclude,readFunding};
