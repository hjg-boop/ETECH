'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const g=require('../../services/paymentGateway');
const c={provider:'cashfree',mode:'test',keyId:'simulated-id',keySecret:'simulated-secret'};
const p={provider:'payu',mode:'test',keyId:'simulated-key',keySecret:'simulated-salt'};
const hash=s=>crypto.createHash('sha512').update(s).digest('hex');
const req=(body,headers,rawBody)=>({body,get:k=>headers[k],rawBody});
test('gateway amount, provider and mode binding reject tampering',()=>{
 assert.equal(g.paise('123.45'),12345);assert.equal(g.rupees(12345),'123.45');
 for(const v of ['1.234','1e4','NaN','-1'])assert.throws(()=>g.paise(v));
 const row=g.orderFields(c);g.assertOrder(row,c);
 for(const cfg of [{...c,mode:'live'},{...c,keySecret:'other'},{...c,provider:'payu'}])assert.throws(()=>g.assertOrder(row,cfg));
});
test('Cashfree authenticates exact raw bytes and only maps success events',()=>{
 const b={type:'PAYMENT_SUCCESS_WEBHOOK',data:{order:{order_id:'order-1'},payment:{cf_payment_id:123,payment_status:'SUCCESS'}}};
 const raw=Buffer.from(JSON.stringify(b)),stamp='1780000000000';
 const sig=crypto.createHmac('sha256',c.keySecret).update(stamp).update(raw).digest('base64'),h={'x-webhook-timestamp':stamp,'x-webhook-signature':sig};
 assert.deepEqual(g.webhook(c,req(b,h,raw)).payment,{id:'123',order_id:'order-1'});
 assert.throws(()=>g.webhook({...c,keySecret:'tenant-b'},req(b,h,raw)));
 assert.throws(()=>g.webhook(c,req(b,h,Buffer.concat([raw,Buffer.from(' ')]))));
});
test('PayU reverse hash authenticates signed fields and rejects additional charges',()=>{
 const b={key:p.keyId,txnid:'o1',status:'success',mihpayid:'p1',amount:'10.00',firstname:'Test',email:'example@example.test',productinfo:'Campus fee'};
 b.hash=hash([p.keySecret,'success',...Array(10).fill(''),b.email,b.firstname,b.productinfo,b.amount,b.txnid,b.key].join('|'));
 assert.equal(g.webhook(p,req(b,{})).payment.order_id,'o1');
 assert.throws(()=>g.webhook(p,req({...b,amount:'11.00'},{})));
 assert.throws(()=>g.webhook({...p,keySecret:'other'},req(b,{})));
 assert.throws(()=>g.webhook(p,req({...b,additionalCharges:'1'},{})));
});
test('alternative provider verifies authoritative captured order and does not trust browser amount',async()=>{
 const old=global.fetch;
 try{
  global.fetch=async()=>({ok:true,json:async()=>[{order_id:'o1',payment_currency:'INR',cf_payment_id:45,payment_status:'SUCCESS',payment_amount:10.25}]});
  const actual=await g.verifyClient(c,'o1');assert.equal(actual.amount,1025);assert.equal(actual.id,'45');
  await assert.rejects(g.verifyClient(c,'o2'));
  await assert.rejects(g.verifyClient(c,'o1','not-the-payment'));
  global.fetch=async()=>({ok:true,json:async()=>({transaction_details:{o1:{txnid:'o1',mihpayid:'99',status:'success',unmappedstatus:'captured',transaction_amount:'12.00'}}})});
  assert.equal((await g.verifyClient(p,'o1')).amount,1200);
  await assert.rejects(g.verifyClient(p,'o2'));
 }finally{global.fetch=old;}
});
