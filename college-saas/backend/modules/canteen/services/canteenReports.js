'use strict';
const db=require('../../../services/db/prisma'), {fail}=require('../../operations/services/operations'), w=require('./canteenWallet');
function bounds(from,to) {
 const parse=s=>{if(typeof s!=='string'||!/^\d{4}-\d\d-\d\d$/.test(s)) throw fail(400,'Use YYYY-MM-DD dates');
  const d=new Date(s+'T00:00:00+05:30');
  if(!Number.isFinite(+d)||new Date(+d+330*60000).toISOString().slice(0,10)!==s) throw fail(400,'Invalid date');
  return d;};
 const start=parse(from),end=new Date(+parse(to)+86400000);
 if(end<=start||end-start>366*86400000) throw fail(400,'Choose a range of up to 366 days');
 return {gte:start,lt:end};
}
function localDay(d) {return new Date(+new Date(d)+330*60000).toISOString().slice(0,10);}
const toPaise=n=>Number(n.mul(100).toFixed(0));
async function report(tenantId,from,to,staffId) {
 const date=bounds(from,to);
 const where={tenantId,status:{in:['collected','completed']},createdAt:date,...(staffId?{createdById:staffId}:{})};
 const [orders,liability,flows,waste]=await Promise.all([
  db.canteenOrder.findMany({where,select:{total:true,items:true,paymentMode:true,createdAt:true},take:100001}),
  staffId?Promise.resolve({_sum:{balancePaise:null}}):db.wallet.aggregate({where:{tenantId},_sum:{balancePaise:true}}),
  staffId?Promise.resolve([]):db.walletTransaction.groupBy({by:['type'],where:{tenantId,createdAt:date},_sum:{amountPaise:true}}),
  staffId?Promise.resolve([]):db.canteenStockChange.findMany({where:{tenantId,createdAt:date,kind:'wastage'},select:{productId:true,quantity:true,reason:true},take:100001})
 ]);
 if(orders.length>100000||waste.length>100000) throw fail(413,'Choose a shorter report period');
 const daily={},monthly={},modes={},items={},hours={};let sales=0;
 for(const o of orders) {
  const amount=toPaise(o.total),day=localDay(o.createdAt),hour=new Date(+o.createdAt+330*60000).getUTCHours();
  sales+=amount;daily[day]=(daily[day]||0)+amount;monthly[day.slice(0,7)]=(monthly[day.slice(0,7)]||0)+amount;
  modes[o.paymentMode]=(modes[o.paymentMode]||0)+amount;hours[hour]=(hours[hour]||0)+1;
  for(const line of Array.isArray(o.items)?o.items:[]) {
   const name=String(line.name||line.productId||'Unknown'),qty=Number(line.quantity)||0;
   const amount=Number.isSafeInteger(line.linePaise)?line.linePaise:Math.round(Number(line.lineTotal||0)*100);
   const row=items[name]||{quantity:0,paise:0};row.quantity+=qty;row.paise+=amount;items[name]=row;
  }
 }
 const f=Object.fromEntries(flows.map(x=>[x.type,x._sum.amountPaise||0]));
 return {from,to,salesPaise:sales,orders:orders.length,daily,monthly,modes,items,peakHours:hours,
  walletLiabilityPaise:staffId?null:liability._sum.balancePaise||0,topupPaise:staffId?null:f.topup||0,spendPaise:staffId?null:-(f.purchase||0),
  refundPaise:f.refund||0,wastage:waste};
}
function csvCell(v) {
 let s=String(v??'');if(/^[=+\-@\t\r]/.test(s)) s="'"+s;
 return '"'+s.replace(/"/g,'""')+'"';
}
function reportRows(r) {
 return [['section','name','value','quantity'],['summary','sales_paise',r.salesPaise],['summary','liability_paise',r.walletLiabilityPaise],
  ['summary','topups_paise',r.topupPaise],['summary','spend_paise',r.spendPaise],
  ...Object.entries(r.daily).map(([k,v])=>['daily',k,v]),...Object.entries(r.monthly).map(([k,v])=>['monthly',k,v]),
  ...Object.entries(r.modes).map(([k,v])=>['mode',k,v]),...Object.entries(r.items).map(([k,v])=>['item',k,v.paise,v.quantity]),
  ...Object.entries(r.peakHours).map(([k,v])=>['hour',k,v]),...r.wastage.map(x=>['stock_out',x.productId,x.reason,x.quantity])];
}
function pdf(rows) {
 const PDF=require('pdfkit');
 return new Promise((resolve,reject)=>{
  const doc=new PDF({margin:40}),chunks=[];doc.on('data',c=>chunks.push(c));doc.on('end',()=>resolve(Buffer.concat(chunks)));doc.on('error',reject);
  doc.fontSize(18).text('Canteen sales report').moveDown().fontSize(10);
  for(const row of rows.slice(1)) doc.text(row.map(String).join('  |  '));
  doc.end();
 });
}
async function expectedCash(tx,tenantId,staffId,day) {
 const date=bounds(day,day);
 const r=await tx.canteenOrder.aggregate({where:{tenantId,createdById:staffId,paymentMode:'counter_cash',
  status:{in:['collected','completed']},createdAt:date},_sum:{total:true}});
 return r._sum.total?toPaise(r._sum.total):0;
}
module.exports={bounds,localDay,report,reportRows,csvCell,pdf,expectedCash};
