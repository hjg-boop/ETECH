import assert from 'node:assert/strict';
import {contentPolicy} from '../scripts/content-policy.mjs';
const p=contentPolicy({VITE_API_URL:'https://api.college.example/api',VITE_STORAGE_ORIGINS:'https://files.college.example'});
for (const directive of ['connect-src','img-src']) {
 const values=p.split('; ').find(s=>s.startsWith(directive));
 assert.ok(values.includes('https://api.college.example'));
 assert.ok(values.includes('https://files.college.example'));
}
for (const directive of ['script-src','frame-src','connect-src']) assert.ok(p.split('; ').find(s=>s.startsWith(directive)).includes('https://checkout.razorpay.com'));
assert.throws(()=>contentPolicy({VITE_STORAGE_ORIGINS:'javascript:alert(1)'}));
console.log('Content policy origin checks passed');
const alternatives=contentPolicy({VITE_ALTERNATIVE_PAYMENT_SCRIPT_ORIGINS:'https://sdk.cashfree.com',VITE_ALTERNATIVE_PAYMENT_ORIGINS:'https://sandbox.cashfree.com,https://test.payu.in'});
assert.match(alternatives,/script-src[^;]+https:\/\/sdk\.cashfree\.com/);
assert.match(alternatives,/form-action[^;]+https:\/\/test\.payu\.in/);
assert.throws(()=>contentPolicy({VITE_ALTERNATIVE_PAYMENT_ORIGINS:'javascript:alert(1)'}));
