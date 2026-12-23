'use strict';
// Provider-specific network calls never get a tenant or price from an untrusted client.
// Normalised payments use integer paise; existing settlement/ledger code stays authoritative.
const crypto = require('node:crypto');
const razor = require('../utils/razorpay');
const {decrypt} = require('../utils/secretBox');
const {fail} = require('../modules/operations/services/operations');
const providers = ['razorpay','cashfree','payu'];
const sha = s => crypto.createHash('sha512').update(s).digest('hex');
const equal = (a,b) => typeof b==='string' && Buffer.byteLength(a)===Buffer.byteLength(b) && crypto.timingSafeEqual(Buffer.from(a),Buffer.from(b));
function paise(value) {
 const m=String(value).match(/^(\d{1,12})(?:\.(\d{1,2}))?$/);
 if(!m) throw fail(400,'Invalid provider amount');
 const n=Number(m[1])*100+Number((m[2]||'').padEnd(2,'0'));
 if(!Number.isSafeInteger(n)||n<1) throw fail(400,'Invalid provider amount');
 return n;
}
const rupees=n=>{if(!Number.isSafeInteger(n)||n<1)throw fail(400,'Invalid payment amount');return Math.floor(n/100)+'.'+String(n%100).padStart(2,'0');};
const modeOf=c=>c.provider==='razorpay'||!c.provider?(c.keyId?.startsWith('rzp_live_')?'live':'test'):c.mode;
const fingerprint=c=>crypto.createHash('sha256').update(JSON.stringify([c.provider||'razorpay',modeOf(c),c.keyId,c.keySecret])).digest('hex');
function enabledForNew(c) {
 if(c.provider && c.provider!=='razorpay' && (process.env.ENABLE_ALTERNATIVE_PAYMENT_GATEWAYS!=='true'||(modeOf(c)==='live'&&process.env.ALLOW_ALTERNATIVE_LIVE_PAYMENTS!=='true'))) throw fail(503,'This payment provider is not enabled on the server');
}
function fromConfig(cfg,{existing=false}={}) {
 if(!cfg?.keyId||!cfg.keySecretEnc||(!cfg.enabled&&!existing))return null;
 const c={provider:cfg.provider||'razorpay',mode:cfg.mode,keyId:cfg.keyId,keySecret:decrypt(cfg.keySecretEnc),webhookSecret:cfg.webhookSecretEnc?decrypt(cfg.webhookSecretEnc):null};
 if(!providers.includes(c.provider)||!['test','live'].includes(modeOf(c)))throw fail(503,'Payment provider unavailable');
 if(!existing)enabledForNew(c);
 return c;
}
function assertOrder(row,c) {
 if((row.provider||'razorpay')!==(c.provider||'razorpay')||(row.providerMode&&row.providerMode!==modeOf(c))||
    (row.gatewayFingerprint&&row.gatewayFingerprint!==fingerprint(c))) throw fail(409,'Restore the original gateway credentials before reconciliation');
}
const orderFields=c=>({provider:c.provider||'razorpay',providerMode:modeOf(c),gatewayFingerprint:fingerprint(c)});
const publicCheckout=(c,order)=>({provider:c.provider||'razorpay',mode:modeOf(c),orderId:order.id,
 ...(c.provider==='cashfree'?{paymentSessionId:order.paymentSessionId}:c.provider==='payu'?{form:order.form}:{keyId:c.keyId})});
async function jsonRequest(url,opts) {
 let response;try{response=await fetch(url,{...opts,signal:AbortSignal.timeout(15000)});}catch{throw fail(502,'Payment provider unavailable');}
 if(!response.ok)throw fail(502,'Payment provider rejected the request');
 return response.json();
}
const cf=(c,method,path,body)=>jsonRequest((modeOf(c)==='test'?'https://sandbox.cashfree.com':'https://api.cashfree.com')+'/pg'+path,{
 method,headers:{'x-client-id':c.keyId,'x-client-secret':c.keySecret,'x-api-version':'2025-01-01','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined
});
async function payuCommand(c,command,var1,extra={}) {
 return jsonRequest((modeOf(c)==='test'?'https://test.payu.in':'https://info.payu.in')+'/merchant/postservice.php?form=2',
 {method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({key:c.keyId,command,var1,hash:sha([c.keyId,command,var1,c.keySecret].join('|')),...extra})});
}
const phone=v=>String(v||'').replace(/\D/g,'').replace(/^91(?=\d{10}$)/,'');
const field=v=>String(v||'').replace(/[|\r\n]/g,' ').trim().slice(0,100);
function buyerFields(customer) {
 const p=phone(customer?.phone), email=field(customer?.email),name=field(customer?.name);
 if(!/^\d{10}$/.test(p)||!/^\S+@\S+\.\S+$/.test(email)||!name)throw fail(400,'A valid payer name, email and Indian phone number are required for this gateway');
 return {name,email,phone:p};
}
function callbackUrl(c,tenantId,kind) {
 const base=String(process.env.PUBLIC_API_URL||'').replace(/\/$/,'');
 if(!/^https:\/\/[^/?#]+$/.test(base))throw fail(503,'Set PUBLIC_API_URL to the public HTTPS API origin');
 return base+'/api/'+(kind==='canteen'?'canteen-webhooks/':'online-fees/webhook/')+tenantId;
}
function payuForm(c,{id,amount,customer,tenantId,kind}) {
 const b=buyerFields(customer), url=callbackUrl(c,tenantId,kind);
 const f={key:c.keyId,txnid:id,amount:rupees(amount),productinfo:'Campus '+kind,firstname:b.name,email:b.email,phone:b.phone,surl:url,furl:url};
 f.hash=sha([f.key,f.txnid,f.amount,f.productinfo,f.firstname,f.email,...Array(10).fill(''),c.keySecret].join('|'));
 return {action:(modeOf(c)==='test'?'https://test.payu.in':'https://secure.payu.in')+'/_payment',fields:f};
}
async function createOrder(c,{id,amount,receipt,notes={},customer,tenantId,kind}) {
 enabledForNew(c);rupees(amount);
 if(!c.provider||c.provider==='razorpay')return razor.callWith(c,'POST','/orders',{amount,currency:'INR',receipt,notes});
 if(c.provider==='payu')return {id,form:payuForm(c,{id,amount,customer,tenantId,kind})};
 const b=buyerFields(customer);
 const result=await cf(c,'POST','/orders',{order_id:id,order_amount:Number(rupees(amount)),order_currency:'INR',
 customer_details:{customer_id:id,customer_name:b.name,customer_email:b.email,customer_phone:b.phone},
 order_meta:{notify_url:callbackUrl(c,tenantId,kind)}});
 if(result.order_id!==id||!result.payment_session_id)throw fail(502,'Provider order creation could not be confirmed');
 return {id,paymentSessionId:result.payment_session_id};
}
async function testCredentials(c) {
 if(c.provider==='razorpay')return razor.callWith(c,'GET','/orders?count=1');
 // Read-only probe against a deliberately absent merchant order. Cashfree's 404
 // is not proof of credentials, so require a successful existing-order API call
 // during actual sandbox checkout instead. PayU verify_payment has no money effect.
 if(c.provider==='payu')return payuCommand(c,'verify_payment','etech_config_probe');
 return null;
}
async function fetchPayment(c,orderId,paymentId) {
 if(!c.provider||c.provider==='razorpay')return razor.callWith(c,'GET','/payments/'+encodeURIComponent(paymentId));
 if(c.provider==='cashfree'){
  const rows=await cf(c,'GET','/orders/'+encodeURIComponent(orderId)+'/payments');
  if(!Array.isArray(rows))throw fail(502,'Invalid provider response');
  const matches=rows.filter(x=>x.payment_status==='SUCCESS'&&x.order_id===orderId&&x.payment_currency==='INR'&&(!paymentId||String(x.cf_payment_id)===String(paymentId)));
  if(matches.length!==1)throw fail(409,'A single successful payment is required');
  const x=matches[0];return {id:String(x.cf_payment_id),order_id:x.order_id,amount:paise(x.payment_amount),currency:'INR',status:'captured',method:x.payment_group,amount_refunded:0};
 }
 const response=await payuCommand(c,'verify_payment',orderId),x=response.transaction_details?.[orderId];
 if(!x||x.txnid!==orderId||x.status!=='success'||x.unmappedstatus!=='captured'||!x.mihpayid||(paymentId&&String(x.mihpayid)!==String(paymentId)))throw fail(409,'Payment is not confirmed');
 // Hosted checkout is configured INR-only with no surcharges or split settlement.
 return {id:String(x.mihpayid),order_id:x.txnid,amount:paise(x.transaction_amount??x.amt),currency:'INR',status:'captured',method:({UPI:'upi',CC:'card',DC:'card',NB:'netbanking'})[x.mode],amount_refunded:0};
}
async function verifyClient(c,orderId,paymentId,signature) {
 if(!c.provider||c.provider==='razorpay'){
  if(!razor.verifyPaymentSignature(orderId,paymentId,signature,c.keySecret))throw fail(400,'Invalid payment signature');
  return {id:paymentId}; // existing Razorpay settlement fetches/captures again
 }
 // Polling is authorised by ownership of the stored order; no browser-supplied
 // amount, status, or payment identifier is treated as proof.
 return fetchPayment(c,orderId,paymentId||null);
}
function webhook(c,req) {
 const b=req.body||{};
 if(!c.provider||c.provider==='razorpay'){
  if(!razor.verifyWebhookSignature(req.rawBody,req.get('x-razorpay-signature'),c.webhookSecret))throw fail(400,'Invalid signature');
  return {event:b.event,payment:b.payload?.payment?.entity,refund:b.payload?.refund?.entity,dispute:b.payload?.dispute?.entity};
 }
 if(c.provider==='cashfree'){
  const stamp=req.get('x-webhook-timestamp');
  if(!/^\d{10,13}$/.test(stamp||'')||!req.rawBody||!equal(crypto.createHmac('sha256',c.keySecret).update(stamp).update(req.rawBody).digest('base64'),req.get('x-webhook-signature')))throw fail(400,'Invalid signature');
  if(b.type!=='PAYMENT_SUCCESS_WEBHOOK')return {};
  const p=b.data?.payment,o=b.data?.order;
  if(p?.payment_status!=='SUCCESS'||!o?.order_id||!p.cf_payment_id)return {};
  return {event:'payment.captured',payment:{id:String(p.cf_payment_id),order_id:o.order_id}};
 }
 if(b.key!==c.keyId||typeof b.txnid!=='string'||typeof b.status!=='string'||[b.additionalCharges,b.additional_charges,b.splitInfo,b.split_info].some(Boolean))throw fail(400,'Unsupported or invalid PayU response');
 const hash=sha([c.keySecret,b.status,...Array(5).fill(''),b.udf5||'',b.udf4||'',b.udf3||'',b.udf2||'',b.udf1||'',b.email||'',b.firstname||'',b.productinfo||'',b.amount||'',b.txnid,b.key].join('|'));
 if(!equal(hash,b.hash))throw fail(400,'Invalid signature');
 if(b.status!=='success'||!b.mihpayid)return {};
 return {event:'payment.captured',payment:{id:String(b.mihpayid),order_id:b.txnid}};
}
const capture=(c,pid,amount)=>{if(c.provider&&c.provider!=='razorpay')throw fail(409,'Payment must be captured by the provider');return razor.callWith(c,'POST','/payments/'+encodeURIComponent(pid)+'/capture',{amount,currency:'INR'});};
async function refund(c,row) {
 assertOrder(row,c);
 if(c.provider==='cashfree'){
  const r=await cf(c,'POST','/orders/'+encodeURIComponent(row.providerOrderId)+'/refunds',{refund_id:'cw_'+row.id,refund_amount:Number(rupees(row.amountPaise))});
  if(r.refund_id!=='cw_'+row.id||r.order_id!==row.providerOrderId||paise(r.refund_amount)!==row.amountPaise)throw fail(502,'Refund response needs reconciliation');
  return {id:r.refund_id,status:r.refund_status==='SUCCESS'?'processed':'pending'};
 }
 if(c.provider==='payu'){
  const token=row.id.slice(0,23);
  const r=await payuCommand(c,'cancel_refund_transaction',row.providerPaymentId,{var2:token,var3:rupees(row.amountPaise)});
  if(String(r.status)!=='1'||!r.request_id)throw fail(502,'Refund needs provider reconciliation');
  return {id:String(r.request_id),status:'pending'};
 }
 return razor.callWith(c,'POST','/payments/'+row.providerPaymentId+'/refund',{amount:row.amountPaise,notes:{canteenTopupId:row.id}},{'X-Refund-Idempotency':'cw_refund_'+row.id});
}
async function refunds(c,row) {
 assertOrder(row,c);
 if(c.provider==='cashfree'){
  const r=await cf(c,'GET','/orders/'+encodeURIComponent(row.providerOrderId)+'/refunds/'+encodeURIComponent('cw_'+row.id));
  if(r.refund_id!=='cw_'+row.id||r.order_id!==row.providerOrderId)return [];
  return [{id:r.refund_id,amount:paise(r.refund_amount),status:({SUCCESS:'processed',FAILED:'failed'})[r.refund_status]||'pending',notes:{canteenTopupId:row.id}}];
 }
 if(c.provider==='payu'){
  // An ambiguous response without a provider request ID is intentionally manual.
  if(!row.refundId)throw fail(409,'Review the refund in the provider dashboard');
  const r=await payuCommand(c,'check_action_status',row.refundId),x=r.transaction_details?.[row.refundId];
  if(!x||String(x.mihpayid)!==row.providerPaymentId||String(x.request_id)!==row.refundId||String(x.action).toLowerCase()!=='refund')return [];
  return [{id:row.refundId,amount:paise(x.amt),status:({SUCCESS:'processed',FAILURE:'failed'})[String(x.status).toUpperCase()]||'pending'}];
 }
 return (await razor.callWith(c,'GET','/payments/'+row.providerPaymentId+'/refunds')).items||[];
}
const listPayments=async(c,id)=>c.provider==="razorpay"||!c.provider?(await razor.callWith(c,"GET","/orders/"+encodeURIComponent(id)+"/payments")).items||[]:[await fetchPayment(c,id)];
module.exports={listPayments,providers,modeOf,fromConfig,enabledForNew,assertOrder,orderFields,publicCheckout,createOrder,testCredentials,fetchPayment,verifyClient,webhook,capture,refund,refunds,paise,rupees,payuForm};
