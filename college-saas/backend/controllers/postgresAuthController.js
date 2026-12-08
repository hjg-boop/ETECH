const asyncHandler = require("express-async-handler");
const { randomBytes } = require("node:crypto");
const bcrypt = require("bcryptjs");
const { OAuth2Client } = require("google-auth-library");
const prisma = require("../services/db/prisma");
const { createAuthRepository } = require("../services/postgres/authRepository");
const { audit } = require("../services/postgres/audit");

const { sendEmail } = require("../services/messaging");

const deliver = sendEmail;
const { storeFile, deleteStoredFile } = require("../services/fileStorage");
const { tenantUrl } = require("../utils/tenantUrl");
const { simpleEmail } = require("../utils/emailTemplates");
const { hashToken, issueVerificationToken, sendVerificationEmail } = require("../utils/emailVerification");
const generateToken = require("../utils/generateToken");

const repository = createAuthRepository(prisma);
const googleClient = new OAuth2Client();
const fail = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const reply = (res, message, data = {}) => res.json({ success: true, message, data });
const tenantOf = (req) => String(req.tenant._id);
const userKey = (req) => ({ id: String(req.user._id), tenantId: tenantOf(req) });
const validPassword = (password, min = 6) => typeof password === "string" && password.length >= min && Buffer.byteLength(password) <= 72;

function legacyProfile(row) {
  if (!row) return null;
  const shape = { ...row, _id: row.id, user: row.userId };
  for (const relation of ["branch", "department"]) {
    if (row[relation]) shape[relation] = { ...row[relation], _id: row[relation].id };
  }
  return shape;
}

function principal(user, profile) {
  const { id, name, email, role, phone, photo, emailVerified } = user;
  return { user: { id, name, email, role, phone, photo, emailVerified }, profile: legacyProfile(profile) };
}

async function loggedIn(req, res, user, profile, message) {
  await audit({ user, ip: req.ip }, tenantOf(req), { action: message, module: "auth" });
  reply(res, message, { token: generateToken(user.id, user.role, tenantOf(req)), ...principal(user, profile) });
}

const login = asyncHandler(async (req, res) => {
  const { identifier, password } = req.body || {};
  if (typeof identifier !== "string" || typeof password !== "string" || !identifier.trim() || !password) {
    throw fail(400, "Please enter your email/roll number and password");
  }
  const result = await repository.authenticate(tenantOf(req), identifier, password);
  if (!result) throw fail(401, "Invalid credentials");
  await loggedIn(req, res, result.user, result.profile, "Login successful");
});

const googleLogin = asyncHandler(async (req, res) => {
  const { credential } = req.body || {};
  if (typeof credential !== "string" || !credential || credential.length > 10000) throw fail(400, "A valid Google credential is required");
  if (!process.env.GOOGLE_CLIENT_ID) throw fail(503, "Google sign-in is not configured. Contact the administrator.");
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
    payload = ticket.getPayload();
  } catch {
    throw fail(401, "Google sign-in could not be verified");
  }
  if (!payload?.email || payload.email_verified !== true) throw fail(401, "Google must verify your email address before you can sign in");
  const user = await repository.findByEmail(tenantOf(req), payload.email);
  if (user?.status !== "active") throw fail(403, "No active portal account is registered with this Google email");
  await prisma.user.update({ where: { id: user.id, tenantId: user.tenantId, status: "active" }, data: { lastLoginAt: new Date() } });
  await loggedIn(req, res, user, await repository.findProfile(user), "Google login successful");
});

const getMe = asyncHandler(async (req, res) => {
  reply(res, "OK", principal(req.user, await repository.findProfile(req.user)));
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (typeof currentPassword !== "string" || !validPassword(newPassword)) {
    throw fail(400, "Enter your current password and a new password of at least 6 characters and at most 72 bytes");
  }
  const key = userKey(req);
  const user = await prisma.user.findFirst({ where: key, select: { password: true } });
  if (!user || !(await bcrypt.compare(currentPassword, user.password))) throw fail(401, "Current password is incorrect");
  const result = await prisma.user.updateMany({
    where: { ...key, status: "active", password: user.password },
    data: { password: await bcrypt.hash(newPassword, 10), resetTokenHash: null, resetTokenExpires: null }
  });
  if (!result.count) throw fail(409, "Account credentials changed. Sign in again.");
  await audit(req, tenantOf(req), { module: "auth", action: "Changed password" });
  reply(res, "Password updated");
});

const forgotPassword = asyncHandler(async (req, res) => {
  const message = "If that account exists, a reset link has been generated.";
  const user = await repository.findByEmail(tenantOf(req), req.body?.email);
  if (!user || user.role === "parent" || user.status !== "active") return reply(res, message);
  const token = randomBytes(32).toString("hex");
  const changed = await prisma.user.updateMany({
    where: { id: user.id, tenantId: user.tenantId, status: "active", password: user.password },
    data: { resetTokenHash: hashToken(token), resetTokenExpires: new Date(Date.now() + 30 * 60 * 1000) }
  });
  if (!changed.count) return reply(res, message);
  const resetUrl = tenantUrl(req.tenant, `/reset-password/${token}`);
  const mail = simpleEmail({
    heading: "Reset your password",
    lines: [`Hello ${user.name},`, "This link works for 30 minutes."],
    button: { text: "Reset password", url: resetUrl }
  });
  await deliver({ to: user.email, subject: "Reset your password", ...mail, event: "password-reset" }).catch(() => {});
  reply(res, message, process.env.NODE_ENV === "production" ? {} : { devResetUrl: resetUrl });
});

const resetPassword = asyncHandler(async (req, res) => {
  const { password } = req.body || {};
  if (!validPassword(password)) throw fail(400, "Password must have at least 6 characters and at most 72 bytes");
  const result = await prisma.user.updateMany({
    where: { tenantId: tenantOf(req), status: "active", resetTokenHash: hashToken(req.params.token), resetTokenExpires: { gt: new Date() } },
    data: { password: await bcrypt.hash(password, 10), resetTokenHash: null, resetTokenExpires: null }
  });
  if (!result.count) throw fail(400, "This reset link is invalid or has expired");
  reply(res, "Password reset. You can now log in.");
});

const verifyEmail = asyncHandler(async (req, res) => {
  const token = req.body?.token;
  if (typeof token !== "string" || token.length < 32 || token.length > 128) throw fail(400, "This confirmation link is not valid.");
  const result = await prisma.user.updateMany({
    where: { tenantId: tenantOf(req), status: "active", emailVerified: false, verifyTokenHash: hashToken(token), verifyTokenExpires: { gt: new Date() } },
    data: { emailVerified: true, verifyTokenHash: null, verifyTokenExpires: null }
  });
  if (!result.count) throw fail(400, "This confirmation link is invalid or has expired. Log in and request a new one.");
  reply(res, "Email confirmed. Thank you!");
});

const resendVerification = asyncHandler(async (req, res) => {
  const data = {};
  const token = issueVerificationToken(data);
  const result = await prisma.user.updateMany({ where: { ...userKey(req), status: "active", emailVerified: false }, data });
  if (!result.count) return reply(res, "Your email is already confirmed.");
  const url = await sendVerificationEmail(req.tenant, req.user, token, deliver).catch(() => null);
  reply(res, "We sent you a new confirmation email.", process.env.NODE_ENV === "production" ? {} : { devVerifyUrl: url });
});

const uploadMyPhoto = asyncHandler(async (req, res) => {
  if (!req.file) throw fail(400, "An image file is required");
  const key = userKey(req);
  const stored = await storeFile(req, {
    buffer: req.file.buffer, originalName: req.file.originalname, mimeType: req.file.mimetype, folder: "profile-photos"
  });
  const photo = { url: stored.url, publicId: stored.publicId };
  try {
    // Compare the previous photo so concurrent replacements cannot delete the winning file.
    const current = await prisma.user.findFirstOrThrow({ where: key, select: { photo: true, updatedAt: true } });
    const result = await prisma.user.updateMany({ where: { ...key, updatedAt: current.updatedAt, status: "active" }, data: { photo } });
    if (!result.count) throw fail(409, "Account changed while saving the photo. Try again.");
    if (current.photo?.publicId) await deleteStoredFile(current.photo).catch(() => {});
  } catch (error) {
    await deleteStoredFile(photo).catch(() => {});
    throw error;
  }
  reply(res, "Profile photo updated", photo);
});

module.exports = { login, googleLogin, getMe, changePassword, forgotPassword, resetPassword, verifyEmail, resendVerification, uploadMyPhoto, validPassword };
