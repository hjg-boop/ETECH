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
 // Use AbortController so older mobile browsers don't need AbortSignal.any/timeout.
 const controller = new AbortController();
 const abort = () => controller.abort();
 if (options.signal?.aborted) return "unreachable";
 options.signal?.addEventListener("abort", abort, {once:true});
 const timer = setTimeout(abort, 12000);
 try {
  const response = await (options.fetcher || fetch)(base.replace(/\/+$/, "") + "/health", {
   cache: "no-store", signal: controller.signal, headers: {Accept: "application/json"}
  });
  let data;
  try { data = await response.json(); } catch { /* An HTML redirect/error is not a healthy API. */ }
  return classifyHealth(response.status, data, expected);
 } catch { return "unreachable"; }
 finally {
  clearTimeout(timer);
  options.signal?.removeEventListener("abort", abort);
 }
}
// Public marketing pages and the static demo do not need the college API.
export const isOfflinePublicPage = (isMarketing, pathname) =>
 isMarketing && ["/", "/try-demo", "/terms", "/privacy"].includes(pathname);

// Retry only the idempotent health endpoint, never a login, signup or payment.
// The bounded delay avoids a request storm while a sleeping server starts.
export const HEALTH_RETRY_DELAYS = [2000, 4000, 8000, 15000, 30000];
export function createHealthMonitor({check, onState, schedule = setTimeout, cancel = clearTimeout}) {
 let timer = null;
 let controller = null;
 let stopped = false;
 let status = "pending";
 let failures = 0;
 const clearTimer = () => {
  if (timer !== null) cancel(timer);
  timer = null;
 };
 const retryNow = async () => {
  if (stopped || controller) return;
  clearTimer();
  controller = new AbortController();
  onState({status, checking:true, failures, nextDelayMs:null});
  let result;
  try { result = await check(controller.signal); }
  catch { result = "unreachable"; }
  controller = null;
  if (stopped) return;
  const recovered = result === "ready" && failures > 0;
  status = result;
  if (result === "ready") {
   failures = 0;
   onState({status, checking:false, failures, nextDelayMs:null, recovered});
   return;
  }
  const nextDelayMs = HEALTH_RETRY_DELAYS[Math.min(failures++, HEALTH_RETRY_DELAYS.length - 1)];
  timer = schedule(() => { timer = null; void retryNow(); }, nextDelayMs);
  onState({status, checking:false, failures, nextDelayMs});
 };
 return {
  retryNow,
  // A tab becoming visible may wake a waiting connection; healthy tabs do not poll.
  resume: () => { if (status !== "ready") void retryNow(); },
  stop: () => {
   stopped = true;
   clearTimer();
   controller?.abort();
  }
 };
}
