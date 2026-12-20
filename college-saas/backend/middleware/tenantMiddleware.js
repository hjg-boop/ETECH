const jwt = require("jsonwebtoken");
const asyncHandler = require("express-async-handler");

const { findPostgresTenant } = require("../services/db/tenantDirectory");
const { runWithTenant } = require("../utils/tenantContext");
const { accessLevel } = require("../utils/subscription");
const { hasFeature, getPlan } = require("../config/plans");

// Routes that work with no tenant (marketing signup, platform back-office, webhooks).
const EXEMPT = [/^\/canteen-webhooks\//, /^\/health/, /^\/platform/, /^\/demo-requests/, /^\/billing\/webhook/, /^\/online-fees\/webhook\//, /^\/messaging\/whatsapp\/inbound$/, /^\/campus-modules\/devices\/ingest$/, /^\/tenants\/(signup|slug-available|plans)/];
// While a tenant is read-only these still work (so they can log in and pay).
const READONLY_ALLOWED = [/^\/auth\//, /^\/billing\//, /^\/enquiries\/?$/, /^\/transport\/driver\//];
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const findById = (id) =>
findPostgresTenant({ id: String(id) });

const findBySlug = (slug) =>
findPostgresTenant({ slug });

const findByDomain = (host) =>
findPostgresTenant({ customDomain: host });

const subdomainOf = (hostname = "") => {
  const root = process.env.ROOT_DOMAIN;
  if (!root || !hostname.endsWith(`.${root}`)) return null;
  const sub = hostname.slice(0, -(root.length + 1));
  return sub && !sub.includes(".") && !["www", "api", "app"].includes(sub) ? sub : null;
};

const deny = (res, status, code, message) => res.status(status).json({ success: false, code, message });

/**
 * Resolves WHICH college this request is for and runs the rest of the request
 * inside that tenant's context. Prisma queries use the resolved college ID.
 *
 * Authenticated requests: the tenant comes from the signed `tid` claim in the
 * JWT - a client cannot choose it. If the X-Tenant header disagrees, 403.
 * Anonymous requests (login, public pages): X-Tenant slug / subdomain / custom domain.
 */
const tenantContext = asyncHandler(async (req, res, next) => {
  if (EXEMPT.some((rx) => rx.test(req.path))) return next();

  let tid = null;
  const credential = require("./browserSession").token(req);
  if (credential) {
    try {
      const decoded = jwt.verify(credential, process.env.JWT_SECRET);
      if (decoded.tid && decoded.scope !== "platform") tid = decoded.tid;
    } catch {

      /* invalid/expired token: `protect` will answer 401; fall back to slug below */}
  }

  const slug = (req.get("x-tenant") || subdomainOf(req.hostname) || "").toLowerCase().trim();
  const host = (req.get("x-tenant-host") || "").toLowerCase().trim();

  let tenant = null;
  if (tid) {
    tenant = await findById(tid);
    if (tenant && slug && tenant.slug !== slug && !(host && tenant.customDomain === host)) {
      return deny(res, 403, "TENANT_MISMATCH", "This session belongs to a different college. Please log in again.");
    }
  } else if (slug) {
    tenant = await findBySlug(slug);
  } else if (host) {
    tenant = await findByDomain(host);
  }

  if (!tenant) return deny(res, 404, "TENANT_NOT_FOUND", "College not found. Check the address you were given.");

  const level = accessLevel(tenant);
  if (level === "blocked") return deny(res, 403, "TENANT_SUSPENDED", "This college's account is suspended. Please contact support.");
  if (level === "readonly" && !SAFE_METHODS.has(req.method) && !READONLY_ALLOWED.some((rx) => rx.test(req.path))) {
    return deny(res, 402, "SUBSCRIPTION_READONLY", "This college's subscription has ended, so the portal is read-only. An administrator can renew under Billing.");
  }

  req.tenant = tenant;
  req.accessLevel = level;
  runWithTenant(tenant, next);
});

// Route-level plan gate:  router.use(requireFeature("hostel"))
const requireFeature = (feature) => (req, res, next) => {
  if (hasFeature(req.tenant, feature)) return next();
  deny(res, 402, "FEATURE_NOT_IN_PLAN", `This feature is not included in the ${getPlan(req.tenant.plan).name} plan. Upgrade to enable it.`);
};

module.exports = { tenantContext, requireFeature, subdomainOf };
