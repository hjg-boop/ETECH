const {audit}=require('../modules/data/services/audit');
module.exports=(req,res,next)=>{
 const path=(req.originalUrl||'').split('?')[0];
 const area=path.match(/^\/api\/([a-z-]+)/)?.[1];
 const watched=new Set(['users','fees','fee-heads','online-fees','settings','staff-access','students','parents','tenants','privacy','auth','billing']);
 const relevant=(req.method!=='GET'&&watched.has(area))||/\/(export|reports)(\/|$)/.test(path);
 if(relevant)res.on('finish',()=>{
  if(req.user&&req.tenant&&res.statusCode<400)void audit(req,req.user.tenantId,{module:area||'operations',action:req.method+' '+(area||'resource')+' completed'});
 });
 next();
};
