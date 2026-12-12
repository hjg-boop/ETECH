/**
 * Plan catalogue - the single source of truth for limits and feature gates.
 *
 * Prices are PLACEHOLDERS - set your own before launch. `null` limit = unlimited.
 * The marketing page reads this through GET /api/tenants/plans, so changing it
 * here changes the pricing page and the enforcement together.
 */
const FEATURES = {
  core: ["students", "faculty", "departments", "attendance", "marks", "timetable", "notices", "documents", "assignments", "reports"],
  fees: ["fees", "receipts"],
  credentials: ["certificates", "idCards"],
  campus: ["onlineExams", "library", "transport", "hostel"],
  alerts: ["parentAlerts"],
  enterprise: ["customDomain", "prioritySupport", "campusTools"],
};

const PLANS = {
  starter: {
    name: "Starter",
    priceInrMonthly: 2999,
    limits: { students: 300, faculty: 25, messages: 0 },
    features: [...FEATURES.core, ...FEATURES.fees, ...FEATURES.credentials],
  },
  growth: {
    name: "Growth",
    priceInrMonthly: 7999,
    limits: { students: 1500, faculty: 120, messages: 1500 }, // parent SMS/WhatsApp per month (it costs real money to send)
    features: [...FEATURES.core, ...FEATURES.fees, ...FEATURES.credentials, ...FEATURES.campus, ...FEATURES.alerts],
  },
  enterprise: {
    name: "Enterprise",
    priceInrMonthly: null, // contact sales
    limits: { students: null, faculty: null, messages: 10000 },
    features: [...FEATURES.core, ...FEATURES.fees, ...FEATURES.credentials, ...FEATURES.campus, ...FEATURES.alerts, ...FEATURES.enterprise],
  },
};

const TRIAL_PLAN = "growth"; // new signups try the Growth plan...
const TRIAL_DAYS = 14; //       ...for 14 days
const PAST_DUE_GRACE_DAYS = 7; // failed payment -> still full access this long, then read-only

const getPlan = (key) => PLANS[key] || PLANS[TRIAL_PLAN];

// Per-tenant overrides (set by the platform admin) win over the plan defaults.
const limitsFor = (tenant) => ({ ...getPlan(tenant.plan).limits, ...(tenant.limitOverrides || {}) });
const hasFeature = (tenant, feature) => getPlan(tenant.plan).features.includes(feature) || (tenant.featureOverrides || []).includes(feature);

module.exports = { PLANS, TRIAL_PLAN, TRIAL_DAYS, PAST_DUE_GRACE_DAYS, getPlan, limitsFor, hasFeature };
