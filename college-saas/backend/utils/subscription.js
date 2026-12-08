const { PAST_DUE_GRACE_DAYS } = require("../config/plans");

const DAY = 24 * 60 * 60 * 1000;

/**
 * How much of the product a tenant may use right now.
 *   full     - everything their plan allows
 *   readonly - they can log in, view and export, but not create/change data
 *              (expired trial, lapsed payment, cancelled and period over)
 *   blocked  - suspended by the platform admin; nothing works
 * Data is never deleted because a subscription lapsed.
 */
const accessLevel = (tenant, now = new Date()) => {
  switch (tenant.status) {
    case "suspended":
      return "blocked";
    case "active": {
      // Paid for a period (manual payment or subscription renewal). Same grace window as failed payments, so a
      // slightly late renewal webhook or bank transfer doesn't lock the college out. No end date = unmetered.
      if (!tenant.currentPeriodEnd) return "full";
      return now - new Date(tenant.currentPeriodEnd) > PAST_DUE_GRACE_DAYS * DAY ? "readonly" : "full";
    }
    case "trialing":
      return tenant.trialEndsAt && new Date(tenant.trialEndsAt) < now ? "readonly" : "full";
    case "past_due": {
      const since = tenant.pastDueSince ? new Date(tenant.pastDueSince) : now;
      return now - since > PAST_DUE_GRACE_DAYS * DAY ? "readonly" : "full";
    }
    case "canceled":
      return tenant.currentPeriodEnd && new Date(tenant.currentPeriodEnd) > now ? "full" : "readonly";
    default:
      return "readonly";
  }
};

const trialDaysLeft = (tenant, now = new Date()) =>
  tenant.status === "trialing" && tenant.trialEndsAt ? Math.max(0, Math.ceil((new Date(tenant.trialEndsAt) - now) / DAY)) : null;

// Calendar-month arithmetic that clamps (31 Jan + 1 month = 28/29 Feb, not 3 Mar).
const addMonths = (date, months) => {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
};

const daysUntil = (date, now = new Date()) => (date ? Math.ceil((new Date(date) - now) / DAY) : null);

module.exports = { accessLevel, trialDaysLeft, addMonths, daysUntil };
