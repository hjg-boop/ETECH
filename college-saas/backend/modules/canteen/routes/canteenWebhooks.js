const express=require('express'), wrap=require('express-async-handler');
const p=require('../services/canteenPayments'), adapter=require('../../../services/paymentGateway');
const router=express.Router();
router.post('/:tenantId',wrap(async(req,res)=>{
 const tenantId=req.params.tenantId;
 if(!/^[a-f0-9]{24}$/i.test(tenantId)) return res.status(404).json({success:false});
 const creds=await p.credentials(tenantId,true);
 const {event,payment,refund,dispute}=adapter.webhook(creds,req);
 if(event==='payment.captured'){
  const row=payment?.order_id&&await require('../../../services/db/prisma').canteenTopup.findFirst({where:{tenantId,providerOrderId:payment.order_id}});
  if(row){adapter.assertOrder(row,creds);await p.creditCaptured(tenantId,creds.provider==='razorpay'?payment:await adapter.fetchPayment(creds,payment.order_id,payment.id));}
 } else if(event==='refund.processed') await p.confirmRefund(tenantId,refund);
 else if(event==='payment.dispute.created') await p.recordDispute(tenantId,dispute);
 res.json({success:true});
}));
module.exports=router;
