const asyncHandler = require("express-async-handler");

const { runWithTenant } = require("../utils/tenantContext");
const { validateSlug } = require("../utils/slug");
const { tenantUrl } = require("../utils/tenantUrl");
const { accessLevel, trialDaysLeft, daysUntil } = require("../utils/subscription");

const { buildSampleSite } = require("../utils/sampleSite");
const { sendEmail } = require("../services/messaging");
const { issueVerificationToken, sendVerificationEmail } = require("../utils/emailVerification");
const { simpleEmail } = require("../utils/emailTemplates");

const { readCollegeSettings } = require("../services/db/collegeSettings");
const { newId } = require("../services/db/id");
const bcrypt = require("bcryptjs");

const LEGAL_VERSION = "2026-11"; // bump when the Terms / Privacy text changes materially
const { PLANS, TRIAL_PLAN, TRIAL_DAYS, getPlan, limitsFor } = require("../config/plans");

const publicPlans = () =>
Object.entries(PLANS).map(([key, p]) => ({ key, name: p.name, priceInrMonthly: p.priceInrMonthly, limits: p.limits, features: p.features }));

// @route GET /api/tenants/plans   (public, no tenant)
const getPlans = (req, res) => res.json({ success: true, message: "Plans", data: { plans: publicPlans(), trialDays: TRIAL_DAYS, trialPlan: TRIAL_PLAN } });

// @route GET /api/tenants/slug-available/:slug   (public, no tenant)
const slugAvailable = asyncHandler(async (req, res) => {
  const v = validateSlug(req.params.slug);
  if (!v.ok) return res.json({ success: true, message: v.message, data: { available: false, reason: v.message } });
  const taken = await require("../services/db/prisma").tenant.findUnique({ where: { slug: v.slug } });
  res.json({ success: true, message: "Checked", data: { available: !taken, reason: taken ? "That address is already taken." : null } });
});

// @desc  Self-serve onboarding: create a college (tenant) + its first admin, on a free trial.
// @route POST /api/tenants/signup   (public, no tenant)
const signup = asyncHandler(async (req, res) => {
  const { collegeName, slug: rawSlug, adminName, email, password, acceptTerms } = req.body || {};
  const fail = (code, msg) => {res.status(code);throw new Error(msg);};

  if (typeof collegeName !== 'string' || collegeName.trim().length < 3 || collegeName.length > 120) fail(400, "Enter your college's name (3-120 characters).");
  if (typeof adminName !== 'string' || adminName.trim().length < 2) fail(400, "Enter the administrator's name.");
  if (typeof email !== "string" || !/^\S+@\S+\.\S+$/.test(email)) fail(400, "Enter a valid administrator email.");
  if (typeof password !== "string" || password.length < 8 || Buffer.byteLength(password) > 72) fail(400, "Password must be at least 8 characters.");
  const v = validateSlug(rawSlug);
  if (!v.ok) fail(400, v.message);
  if (acceptTerms !== true) fail(400, "Please accept the Terms of Service and Privacy Policy to continue.");

  let tenant;
  let verifyToken = null;
  let verifyUser = null;
  {
    const prisma = require("../services/db/prisma");
    const tenantId = newId();
    const tenantData = {
      id: tenantId, name: collegeName.trim(), slug: v.slug, ownerEmail: email.toLowerCase().trim(),
      plan: TRIAL_PLAN, status: "trialing", trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 86400000),
      termsAcceptedAt: new Date(), termsVersion: LEGAL_VERSION
    };
    const admin = {
      id: newId(), tenantId, name: adminName.trim(), email: tenantData.ownerEmail,
      role: "admin", emailVerified: false, password: await bcrypt.hash(password, 10)
    };
    verifyToken = issueVerificationToken(admin);
    try {
      const [createdTenant, createdAdmin] = await prisma.$transaction([
      prisma.tenant.create({ data: tenantData }),
      prisma.user.create({ data: admin }),
      prisma.collegeSettings.create({ data: {
          tenantId, collegeName: tenantData.name, email: tenantData.ownerEmail,
          site: { ...buildSampleSite(tenantData.name), isSample: true }
        } })]
      );
      tenant = { ...createdTenant, _id: createdTenant.id };
      verifyUser = createdAdmin;
    } catch (err) {
      if (err.code === "P2002") fail(409, "That college address is already taken.");
      throw err;
    }
  }

  // Welcome email (fire-and-forget; signup must never fail because of email).
  let devVerifyUrl = null;
  if (verifyUser) devVerifyUrl = await runWithTenant(tenant, () => sendVerificationEmail(tenant, verifyUser, verifyToken)).catch(() => null);
  runWithTenant(tenant, () => {
    const mail = simpleEmail({
      heading: `Welcome, ${adminName.trim()}`,
      lines: [`${tenant.name} is ready. Sign in with this email address and the password you chose.`, `Your free trial runs until ${tenant.trialEndsAt.toLocaleDateString("en-IN")}.`],
      button: { text: "Open your portal", url: tenantUrl(tenant, "/login") }
    });
    return sendEmail({ to: email.toLowerCase().trim(), subject: `Your ${tenant.name} portal is ready`, ...mail, event: "welcome" });
  }).catch(() => {});

  res.status(201).json({
    success: true,
    message: "Your college portal is ready",
    data: { slug: tenant.slug, name: tenant.name, portalUrl: tenantUrl(tenant, "/login"), trialEndsAt: tenant.trialEndsAt, ...(process.env.NODE_ENV !== "production" && devVerifyUrl ? { devVerifyUrl } : {}) }
  });
});

// @desc  Branding + feature flags for the SPA. Public (needed on the login page), so it
//        deliberately exposes nothing about billing.
// @route GET /api/tenants/current
const getCurrent = asyncHandler(async (req, res) => {
  const settings = await readCollegeSettings();
  const t = req.tenant;
  res.json({
    success: true,
    message: "Tenant",
    data: {
      slug: t.slug,
      name: settings?.collegeName || t.name,
      logo: settings?.logo?.url || null,
      address: settings?.address || "",
      email: settings?.email || "",
      phone: settings?.phone || "",
      site: settings?.site || {},
      features: getPlan(t.plan).features.concat(t.featureOverrides || []),
      accessLevel: req.accessLevel
    }
  });
});

// @desc  Plan, usage and trial/renewal state for the Billing page.
// @route GET /api/tenants/usage   (admin)
const getUsage = asyncHandler(async (req, res) => {
  const t = req.tenant;
  let usage;
  {
    const prisma = require("../services/db/prisma");
    const tenantId = String(t._id);
    const [students, faculty, messages] = await Promise.all([
    prisma.student.count({ where: { tenantId, studentStatus: "active" } }),
    prisma.faculty.count({ where: { tenantId } }),
    require("../services/messaging").smsUsageThisMonth()]
    );
    usage = { students, faculty, messages };
  }

  res.json({
    success: true,
    message: "Usage",
    data: {
      plan: t.plan,
      planName: getPlan(t.plan).name,
      status: t.status,
      accessLevel: accessLevel(t),
      trialEndsAt: t.trialEndsAt || null,
      trialDaysLeft: trialDaysLeft(t),
      currentPeriodEnd: t.currentPeriodEnd || null,
      periodDaysLeft: t.status === "active" ? daysUntil(t.currentPeriodEnd) : null,
      autoRenews: Boolean(t.razorpaySubscriptionId) && t.status === "active",
      limits: limitsFor(t),
      usage,
      plans: publicPlans()
    }
  });
});

module.exports = { getPlans, slugAvailable, signup, getCurrent, getUsage };
