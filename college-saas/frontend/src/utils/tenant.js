// Which college is this browser tab talking to?
//
//   production : <slug>.<VITE_ROOT_DOMAIN>  -> slug from the hostname
//                <VITE_ROOT_DOMAIN> / www   -> the marketing site (no tenant)
//                any other host             -> a college's custom domain (sent as X-Tenant-Host)
//   local dev  : ?tenant=<slug> is remembered in localStorage
//   legacy     : VITE_DEFAULT_TENANT keeps a pre-SaaS single-college deployment working unchanged
const ROOT = (import.meta.env.VITE_ROOT_DOMAIN || "").toLowerCase();
const DEFAULT_TENANT = (import.meta.env.VITE_DEFAULT_TENANT || "").toLowerCase();
const KEY = "cp_tenant";

export const getTenantRef = () => {
  const host = window.location.hostname.toLowerCase();

  if (ROOT) {
    if (host === ROOT || host === `www.${ROOT}`) return { slug: null, host, isMarketing: true };
    if (host.endsWith(`.${ROOT}`)) return { slug: host.slice(0, -(ROOT.length + 1)), host, isMarketing: false, isCollegeSubdomain:true };
    return { slug: null, host, isMarketing: false }; // custom domain
  }

  // No ROOT_DOMAIN configured: dev / legacy mode.
  const fromUrl = new URLSearchParams(window.location.search).get("tenant")?.toLowerCase();
  const stored = localStorage.getItem(KEY);
  if (fromUrl && fromUrl !== stored) {
    localStorage.setItem(KEY, fromUrl);
    // a token from another college must never be sent to this one
    localStorage.removeItem("cp_token");
    localStorage.removeItem("cp_user");
  }
  const slug = fromUrl || stored || DEFAULT_TENANT || null;
  return { slug, host, isMarketing: !slug };
};

export const rememberTenant = (slug) => localStorage.setItem(KEY, slug);
export const rootDomain = ROOT;
