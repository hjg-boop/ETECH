const crypto=require('crypto');
function cardCode(kind,id){
 const key=process.env.CARD_SIGNING_KEY||(process.env.NODE_ENV!=='production'?process.env.JWT_SECRET:null);
 if(!key) throw Error('Card signing key required');
 return crypto.createHmac('sha256',key).update(kind+':'+id).digest('hex').slice(0,24);
}
function verifyCard(kind,id,code){
 if(!/^[a-f0-9]{24}$/.test(id)||!/^[a-f0-9]{24}$/.test(code))return false;
 return crypto.timingSafeEqual(Buffer.from(cardCode(kind,id)),Buffer.from(code));
}
module.exports={cardCode,verifyCard};
