// Match the actual deployed backend's route and migration revisions, not just
// the package version (which may have remained unchanged across releases).
export function classifyHealth(status, data, expected) {
 if (status === 404) return "missing";
 if (status === 503) return "unready";
 if (status < 200 || status >= 300) return "unreachable";
 if (!data || typeof data !== "object" || typeof data.success !== "boolean") return "invalid";
 if (!data.success || data.migrations?.current !== true) return "unready";
 if (data.version !== expected.version || data.routeRevision !== expected.routeRevision ||
     data.schemaRevision !== expected.schemaRevision) return "mismatch";
 return "ready";
}
export async function checkApiHealth(base, expected, options = {}) {
 try {
  const response = await (options.fetcher || fetch)(base.replace(/\/+$/, "") + "/health", {
   cache: "no-store", signal: options.signal || AbortSignal.timeout(8000), headers: {Accept: "application/json"}
  });
  let data;
  try { data = await response.json(); } catch { /* An HTML redirect/error is not a healthy API. */ }
  return classifyHealth(response.status, data, expected);
 } catch { return "unreachable"; }
}
// Public marketing pages and the static demo do not need the college API.
export const isOfflinePublicPage = (isMarketing, pathname) =>
 isMarketing && ["/", "/try-demo", "/terms", "/privacy"].includes(pathname);
