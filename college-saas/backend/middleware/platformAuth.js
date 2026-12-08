const jwt = require("jsonwebtoken");
const asyncHandler = require("express-async-handler");

const signPlatformToken = (id) => jwt.sign({ pid: String(id), scope: "platform" }, process.env.JWT_SECRET, { expiresIn: "12h" });

// Only a token minted by the platform login (scope: "platform") passes.
// College tokens carry `tid`/no scope and are rejected here.
const protectPlatform = asyncHandler(async (req, res, next) => {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) {res.status(401);throw new Error("Unauthorized");}
  let decoded;
  try {decoded = jwt.verify(h.split(" ")[1], process.env.JWT_SECRET);} catch {res.status(401);throw new Error("Session expired");}
  if (decoded.scope !== "platform" || !decoded.pid) {res.status(403);throw new Error("Platform access only");}
  const admin =
  await require("../services/db/prisma").platformAdmin.findUnique({
    where: { id: String(decoded.pid) }, select: { id: true, email: true, name: true }
  });

  if (!admin) {res.status(401);throw new Error("Unauthorized");}
  req.platformAdmin = admin;
  next();
});

module.exports = { protectPlatform, signPlatformToken };
