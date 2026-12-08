const { AsyncLocalStorage } = require("async_hooks");

/**
 * Per-request tenant context (AsyncLocalStorage).
 *
 * Holds the authenticated college identifier for request-scoped services.
 */
const als = new AsyncLocalStorage();

class TenantContextError extends Error {
  constructor(message = "No tenant in context") {
    super(message);
    this.name = "TenantContextError";
    this.statusCode = 500;
  }
}

const toTenantId = (id) => {
  {
    if (!/^[a-f0-9]{24}$/i.test(String(id))) throw new TenantContextError("Invalid college identifier");
    return String(id);
  }
};

// `tenant` may be a Tenant document/lean object (preferred - lets plan checks
// avoid a second DB hit) or just an id.
const runWithTenant = (tenant, fn) => {
  const isDoc = tenant && typeof tenant === "object" && tenant._id;
  return als.run({ tenantId: toTenantId(isDoc ? tenant._id : tenant), tenant: isDoc ? tenant : null }, fn);
};

const getTenantId = () => als.getStore()?.tenantId || null;
const getTenant = () => als.getStore()?.tenant || null;

// Fail closed: a tenant-scoped query with no tenant must never silently run
// across all tenants.
const requireTenantId = () => {
  const id = getTenantId();
  if (!id) throw new TenantContextError("Tenant-scoped data was accessed without a tenant context");
  return id;
};

module.exports = { runWithTenant, getTenantId, getTenant, requireTenantId, TenantContextError };
