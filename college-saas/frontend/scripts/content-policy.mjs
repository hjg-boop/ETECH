function origins(value, localhost = false) {
  return [...new Set((value || '').split(',').filter(v=>v.trim()).map(v=>{
    const u = new URL(v.trim());
    if (u.username || u.password || (u.protocol !== 'https:' && !(localhost && u.protocol === 'http:' && ['localhost','127.0.0.1'].includes(u.hostname)))) throw new Error('Expected an HTTPS origin in the content policy.');
    return u.origin;
  }))].join(' ');
}
export function contentPolicy(env) {
  const api = origins(env.VITE_API_URL || 'http://localhost:5000', true);
  const storage = origins(env.VITE_STORAGE_ORIGINS || 'https://res.cloudinary.com,https://api.cloudinary.com');
  const checkout = origins(env.VITE_RAZORPAY_CHECKOUT_ORIGIN || 'https://checkout.razorpay.com');
  const gateway = origins(env.VITE_RAZORPAY_ORIGINS || 'https://api.razorpay.com,https://checkout.razorpay.com');
  const alternativeScripts=origins(env.VITE_ALTERNATIVE_PAYMENT_SCRIPT_ORIGINS||'https://sdk.cashfree.com');
  const alternative=origins(env.VITE_ALTERNATIVE_PAYMENT_ORIGINS||'https://sdk.cashfree.com,https://sandbox.cashfree.com,https://api.cashfree.com,https://payments.cashfree.com,https://test.payu.in,https://secure.payu.in');
  const google = 'https://accounts.google.com';
  return [
    "default-src 'self'", "object-src 'none'", "base-uri 'self'",
    "script-src 'self' "+checkout+' '+alternativeScripts+' '+google+' https://www.gstatic.com',
    "style-src 'self' 'unsafe-inline' "+google+' https://fonts.googleapis.com',
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' blob: data: "+[api,storage,gateway,alternative,origins(env.VITE_IMAGE_ORIGINS)].join(' '),
    "connect-src 'self' "+[api,storage,checkout,gateway,alternative,google].join(' '),
    "frame-src 'self' blob: "+[storage,checkout,gateway,alternative,google,'https://www.openstreetmap.org'].join(' '),
    "form-action 'self' "+gateway+" "+alternative, "worker-src 'self' blob:"
  ].join('; ');
}
