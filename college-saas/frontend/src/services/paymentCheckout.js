const scripts=new Map();
function load(src,ready){
 if(ready())return Promise.resolve();
 if(!scripts.has(src))scripts.set(src,new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=src;script.onload=()=>ready()?resolve():reject(Error('Payment checkout unavailable'));script.onerror=()=>reject(Error('Could not load payment checkout'));document.head.appendChild(script);
 }).catch(e=>{scripts.delete(src);throw e;}));
 return scripts.get(src);
}
// Callback payload is only a request to check the server's authoritative order.
export async function checkout(order,verify) {
 if(order.provider==='cashfree'){
  await load('https://sdk.cashfree.com/js/v3/cashfree.js',()=>typeof window.Cashfree==='function');
  const sdk=window.Cashfree({mode:order.mode==='live'?'production':'sandbox'});
  const result=await sdk.checkout({paymentSessionId:order.paymentSessionId,redirectTarget:'_modal'});
  if(result?.error)throw Error('Checkout did not complete. Check payment status before retrying.');
  await verify({razorpay_order_id:order.orderId});return;
 }
 if(order.provider==='payu'){
  const action=order.form?.action;
  if(!['https://test.payu.in/_payment','https://secure.payu.in/_payment'].includes(action))throw Error('Invalid checkout destination');
  const form=document.createElement('form');form.action=action;form.method='POST';form.target='_blank';form.rel='noopener noreferrer';
  for(const [name,value] of Object.entries(order.form.fields)){const input=document.createElement('input');input.type='hidden';input.name=name;input.value=String(value);form.append(input);}
  document.body.append(form);form.submit();form.remove();
  // The provider returns in a separate tab. Do not infer payment from opening it.
  return 'pending';
 }
 await load('https://checkout.razorpay.com/v1/checkout.js',()=>typeof window.Razorpay==='function');
 return new Promise((resolve,reject)=>{
  const rz=new window.Razorpay({key:order.keyId,amount:order.amount,currency:order.currency,order_id:order.orderId,
   name:order.name||order.collegeName||'Campus Cloud',description:order.description,prefill:order.prefill,
   handler:async r=>{try{await verify(r);resolve();}catch(e){reject(e);}},modal:{ondismiss:resolve}});
  rz.on('payment.failed',()=>reject(Error('Payment not confirmed. Check status before retrying.')));rz.open();
 });
}
