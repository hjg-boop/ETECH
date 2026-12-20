const express = require("express");
const router = express.Router();

const { login, stats, listTenants, updateTenant, deleteTenant, recordPayment, impersonate, listAudit } = require("../controllers/postgres/platformController");
const { protectPlatform } = require("../middleware/platformAuth");
const { createLimiter } = require("../middleware/rateLimit");
const support = require("../controllers/postgres/platformSupportController");
const leads = require("../controllers/postgres/platformLeadsController");
const messaging = require("../controllers/postgres/platformMessagingController");

const { guard, unlock } = require("../services/loginDefense");
const mfa = require("../services/mfa");
const mfaLimit = createLimiter({windowMs: 15*60*1000, max: 30});
const wrapMfa = fn => require("express-async-handler")((req,res) => fn(req,res,true));
router.post("/mfa/setup", mfaLimit, wrapMfa(mfa.setup));
router.post("/mfa/verify", mfaLimit, guard("totp", wrapMfa(mfa.verify), true));
router.post("/login", createLimiter({ windowMs: 15 * 60 * 1000, max: 10, countFailuresOnly: true, message: "Too many failed attempts." }), guard("password",login,true));
router.post("/logout",require("../middleware/browserSession").logout(true));
router.use(protectPlatform);
router.get("/me",(req,res)=>res.json({success:true,data:{id:req.platformAdmin.id,name:req.platformAdmin.name,isPartner:req.platformAdmin.isPartner}}));
router.use("/partner",require("./partnerRoutes"));
router.use((req,res,next)=>{
 if(req.platformAdmin.isPartner&&!((req.method==="POST")&&["/refresh","/logout-everywhere"].includes(req.path)))
   return res.status(403).json({success:false,message:"Platform operator access only"});
 next();
});
const partnerAdmin=require("../controllers/postgres/partnerAdminController");
router.get("/partners",partnerAdmin.list);
router.post("/partners",partnerAdmin.create);
router.patch("/partners/:id",partnerAdmin.update);
const net = require("node:net");
router.post("/unlock",  require("express-async-handler")(async(req,res)=>{
  
  const ip=req.body.ip || null;
  if(ip && (typeof ip !== "string" || !net.isIP(ip))) return res.status(400).json({message:"Enter a valid IP address."});
  const email=String(req.body.email||"").trim().toLowerCase();
  const user=await require("../services/db/prisma").platformAdmin.findFirst({where:{ email},select:{id:true}});
  if(user) await unlock("platform",user.id,ip);
  res.json({success:true});
}));
router.post("/refresh", (req,res)=>{
  const age=Date.now()/1000-req.sessionClaims.started;
  if(!Number.isFinite(age) || age>=7200) return res.status(401).json({message:"Sign in again"});
  const session=require("../middleware/platformAuth").signPlatformToken(req.platformAdmin.id,req.platformAdmin.tokenVersion,req.sessionClaims.started);
  res.json({success:true,data:require("../middleware/browserSession").issue(req,res,session,true)});
});
router.get("/stats", stats);
router.get("/tenants", listTenants);
router.patch("/tenants/:id", updateTenant);
router.post("/tenants/:id/payments", recordPayment);
router.post("/tenants/:id/impersonate", impersonate);
router.delete("/tenants/:id", deleteTenant);
router.get("/audit", listAudit);
router.get("/tenants/:id/audit", require("../controllers/postgres/platformController").tenantAudit);
router.post("/logout-everywhere", require("express-async-handler")(async(req,res)=>{await require("../services/db/prisma").platformAdmin.update({where:{id:req.platformAdmin.id},data:{tokenVersion:{increment:1}}});res.json({success:true});}));
router.get("/support", support.list);
router.get("/support/:id", support.detail);
router.post("/support/:id/messages", support.message);
router.patch("/support/:id", support.update);
router.get("/leads", leads.listLeads);
router.patch("/leads/:id", leads.updateLead);
router.get("/messaging-config", messaging.getConfig);
router.patch("/messaging-config", messaging.saveConfig);
router.post("/messaging-test", createLimiter({ windowMs: 60 * 60 * 1000, max: 10, message: "Too many provider test messages. Try later." }), messaging.sendTest);
router.get("/messaging-templates/msg91", messaging.listMsg91Templates);

module.exports = router;
