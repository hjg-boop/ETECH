// Public URL of a tenant's portal (used in QR codes, reset links, emails).
//   production : https://<slug>.<ROOT_DOMAIN>/<path>
//   dev/legacy : <CLIENT_URL>/<path>?tenant=<slug>   (the SPA remembers ?tenant=)
const tenantUrl = (tenant, path = "/") => {
  const root = process.env.ROOT_DOMAIN;
  const slug = typeof tenant === "string" ? tenant : tenant.slug;
  const customDomain = typeof tenant === "object" ? tenant.customDomain : null;
  const proto = process.env.APP_PROTOCOL || (process.env.NODE_ENV === "production" ? "https" : "http");
  if (customDomain) return `${proto}://${customDomain}${path}`;
  if (root) return `${proto}://${slug}.${root}${path}`;
  const base = process.env.CLIENT_URL?.split(",")[0] || "http://localhost:5173";
  return `${base}${path}${path.includes("?") ? "&" : "?"}tenant=${slug}`;
};

module.exports = { tenantUrl };
