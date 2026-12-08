const crypto = require("crypto");
const { tenantUrl } = require("./tenantUrl");
const { sendEmail } = require("../services/messaging");
const { simpleEmail } = require("./emailTemplates");

const VERIFY_HOURS = 48;
const hashToken = (t) => crypto.createHash("sha256").update(String(t)).digest("hex");

// Create a fresh token on the user (caller saves). Returns the raw token to put in the link.
const issueVerificationToken = (user) => {
  const token = crypto.randomBytes(32).toString("hex");
  user.verifyTokenHash = hashToken(token);
  user.verifyTokenExpires = new Date(Date.now() + VERIFY_HOURS * 60 * 60 * 1000);
  return token;
};

const sendVerificationEmail = (tenant, user, token, send = sendEmail) => {
  const url = tenantUrl(tenant, `/verify-email/${token}`);
  const mail = simpleEmail({
    heading: "Confirm your email address",
    lines: [`Hello ${user.name},`, `Please confirm this email address for ${tenant.name}. The link works for ${VERIFY_HOURS} hours.`],
    button: { text: "Confirm email", url },
  });
  return send({ to: user.email, subject: "Confirm your email address", ...mail, event: "verify-email" }).then(() => url);
};

// Middleware: some actions (paying us, sending SMS/WhatsApp) need a confirmed email address.
const requireVerifiedEmail = (req, res, next) => {
  if (req.user && req.user.emailVerified === false) {
    return res.status(403).json({ success: false, code: "EMAIL_NOT_VERIFIED", message: "Please confirm your email address first. We sent you a link; you can request another from the banner at the top of your dashboard." });
  }
  return next();
};

module.exports = { hashToken, issueVerificationToken, sendVerificationEmail, requireVerifiedEmail, VERIFY_HOURS };
