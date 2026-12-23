const express = require("express");
const router = express.Router();

const auth = require("../controllers/postgresAuthController");
const { verifyEmail, resendVerification, googleLogin, getMe, changePassword, forgotPassword, resetPassword, uploadMyPhoto } = auth;
const login = auth.login;
const protect = require("../../../middleware/postgresAuthMiddleware").protectPostgres;
const { createLimiter } = require("../../../middleware/rateLimit");
const { singleImageUpload } = require("../../../middleware/uploadMiddleware");

// Counts only FAILED attempts, so a legitimate user retyping a password
// doesn't get locked out by their own successful login.
const loginLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyFn: (req) => String(req.tenant?._id)+":"+String(req.body?.identifier || "").toLowerCase(),
  countFailuresOnly: true,
  message: "Too many failed login attempts. Please try again in 15 minutes."
});
const forgotLimiter = createLimiter({ windowMs: 15 * 60 * 1000, max: 5, keyFn:r=>String(r.tenant?._id)+":"+String(r.body?.email||r.body?.identifier||"").toLowerCase() });
const googleLoginLimiter = createLimiter({ windowMs: 15 * 60 * 1000, max: 20 });

const { guard, unlock } = require("../../../services/loginDefense");
const mfa = require("../../../services/mfa");
const mfaLimit = createLimiter({windowMs: 15*60*1000, max: 30});
const wrapMfa = fn => require("express-async-handler")((req,res) => fn(req,res,false));
router.post("/mfa/setup", mfaLimit, wrapMfa(mfa.setup));
router.post("/mfa/verify", mfaLimit, guard("totp", wrapMfa(mfa.verify)));
router.post("/login", loginLimiter, guard("password",login));
router.post("/google", googleLoginLimiter, googleLogin);
router.post("/forgot-password", guard("reset-request",forgotPassword));
router.post("/verify-email", createLimiter({ windowMs: 15 * 60 * 1000, max: process.env.NODE_ENV === "test" ? 1000 : 30 }), verifyEmail);
router.post("/resend-verification", protect, createLimiter({ windowMs: 60 * 60 * 1000, max: process.env.NODE_ENV === "test" ? 1000 : 5, keyFn: (req) => String(req.user?._id) }), resendVerification);
router.post("/reset-password/:token", guard("reset-link",resetPassword));
const sessions=require("../../../middleware/browserSession");
router.post("/logout",sessions.logout(false));
router.post("/support-session",require("express-async-handler")(async(req,res)=>{
 const token=req.body?.ticket;
 let claims;
 try {claims=require("jsonwebtoken").verify(token,process.env.JWT_SECRET,{algorithms:["HS256"]});} catch {}
 if(!claims?.imp || claims.scope!=="college" || claims.tid!==req.tenant?._id) return res.status(403).json({success:false});
 const admin=await require("../../../services/db/prisma").user.findFirst({where:{tenantId:claims.tid,id:claims.id,status:"active",role:"admin",tokenVersion:claims.ver}});
 if(!admin)return res.status(403).json({success:false});
 sessions.issue(req,res,token);res.json({success:true});
}));
router.get("/me", protect, getMe);
router.post("/logout-everywhere", protect, require("express-async-handler")(async (req,res) => {
  await require("../../../services/db/prisma").user.updateMany({where:{id:req.user.id,tenantId:req.user.tenantId},data:{tokenVersion:{increment:1}}});
  res.json({success:true});
}));
router.post("/refresh", protect, (req,res) => {
  if (req.sessionClaims.imp || !req.sessionClaims.started || Date.now()/1000-req.sessionClaims.started > 86400)
    return res.status(401).json({success:false,message:"Sign in again"});
  res.json({success:true,data:sessions.issue(req,res,require("../../../utils/generateToken")(req.user.id,req.user.role,req.user.tenantId,
    {version:req.user.tokenVersion,started:req.sessionClaims.started}))});
});
router.post("/mfa/enroll", protect, loginLimiter, require("express-async-handler")(async (req,res) => {
  if(req.user.role!=="admin") return res.status(403).json({success:false,message:"Admin access required"});
  const user=await require("../../../services/db/prisma").user.findFirst({where:{id:req.user.id,tenantId:req.user.tenantId,status:"active"}});
  if(!user || !(await require("bcryptjs").compare(String(req.body.password||""),user.password))) return res.status(401).json({success:false,message:"Incorrect password"});
  if(user.mfaEnabled) return res.status(409).json({success:false,message:"Authenticator already configured"});
  res.json({success:true,data:{challenge:require("../../../services/mfa").challenge(user)}});
}));
router.put("/mfa-policy", protect, require("express-async-handler")(async (req,res) => {
  if(req.user.role!=="admin" || !req.user.mfaEnabled || typeof req.body.required!=="boolean")
    return res.status(403).json({success:false,message:"Enable your authenticator before changing this policy."});
  const days = req.body.graceDays ?? 0;
  if (!Number.isInteger(days) || days < 0 || days > 30) return res.status(400).json({message:"Choose a grace period of 0 to 30 days."});
  const date = req.body.required ? new Date(Date.now() + days * 86400000) : null;
  await require("../../../services/db/prisma").tenant.update({where:{id:req.user.tenantId},data:{adminMfaRequired:req.body.required,adminMfaEnforceAt:date}});
  res.json({success:true});
}));
const net = require("node:net");
router.post("/unlock", protect, require("express-async-handler")(async(req,res)=>{
  if(req.user.role!=="admin" || req.impersonatedBy) return res.sendStatus(403);
  const ip=req.body.ip || null;
  if(ip && (typeof ip !== "string" || !net.isIP(ip))) return res.status(400).json({message:"Enter a valid IP address."});
  const email=String(req.body.email||"").trim().toLowerCase();
  const user=await require("../../../services/db/prisma").user.findFirst({where:{tenantId:req.user.tenantId, email},select:{id:true}});
  if(user) await unlock(req.user.tenantId,user.id,ip);
  res.json({success:true});
}));
router.put("/change-password", protect, changePassword);
router.post("/photo", protect, singleImageUpload("photo"), uploadMyPhoto);

module.exports = router;
