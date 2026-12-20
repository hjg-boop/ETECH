const crypto=require('crypto');
let sentry;
function initialize(){
 if(!process.env.SENTRY_DSN)return;
 sentry=require('@sentry/node');
 sentry.init({dsn:process.env.SENTRY_DSN,sendDefaultPii:false,defaultIntegrations:false,
  beforeSend:event=>({event_id:event.event_id,timestamp:event.timestamp,level:'error',message:'ETECH server error',tags:{service:'etech-api'}})});
}
function logError(error,requestId,status){
 console.error(JSON.stringify({time:new Date().toISOString(),event:'request_error',requestId,status,category:error?.name||'Error'}));
 if(sentry) sentry.captureMessage('ETECH server error','error');
}
function requestId(req,res,next){req.requestId=crypto.randomUUID();res.set('X-Request-Id',req.requestId);next();}
module.exports={initialize,logError,requestId};
