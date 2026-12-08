import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

const base = new URL(process.env.LOAD_API_URL || "http://127.0.0.1:5000/api/");
assert(["http:", "https:"].includes(base.protocol) && !base.username && !base.password && !base.search && !base.hash);
base.pathname = base.pathname.replace(/\/?$/, "/");
assert(process.env.CONFIRM_SYNTHETIC_LOAD === "YES", "Confirm the URL belongs to your synthetic staging environment");
const file = process.env.LOAD_SESSION_FILE;
assert(file, "Set LOAD_SESSION_FILE to a private JSON fixture file");
const sessions = JSON.parse(await readFile(file, "utf8"));
assert(Array.isArray(sessions) && sessions.length >= 2 && sessions.length <= 50);
assert.equal(new Set(sessions.map(({ tenant }) => tenant)).size, sessions.length, "Use distinct staging colleges");
for (const session of sessions) {
  assert(/^load-[a-z0-9-]+$/.test(session.tenant), "Use synthetic load-* college slugs");
  assert(/^[a-f0-9]{24}$/.test(session.id) && typeof session.token === "string" &&
    Number.isSafeInteger(session.students) && session.students > 0);
}
function integer(key, fallback, max) {
  const n = Number(process.env[key] || fallback);
  assert(Number.isInteger(n) && n >= 1 && n <= max, `Validate ${key} (maximum ${max})`);
  return n;
}
const rate = integer("LOAD_RPS", 20, 100);
const seconds = integer("LOAD_SECONDS", 20, 180);
const workers = integer("LOAD_CONCURRENCY", 24, 96);
const paths = [
  ["dashboard", "dashboard/admin-stats", (data, session) => data?.totalStudents === session.students],
  ["students", "students", (data, session) => Array.isArray(data) && data.length === session.students &&
    data.every((student) => student.tenantId === session.id)],
  ["notifications", "notifications", (data) => Array.isArray(data?.notifications)],
];
const metrics = Object.fromEntries(paths.map(([label]) => [label, { timings: [], errors: {} }]));
const headers = (session) => ({ "X-Tenant": session.tenant, Authorization: `Bearer ${session.token}` });
const ready = await fetch(new URL("ready", base), { signal: AbortSignal.timeout(5000), redirect: "error" });
assert.equal(ready.status, 200, "Staging readiness check failed");
await ready.arrayBuffer();
for (const [i, session] of sessions.entries()) {
  const response = await fetch(new URL("students", base), { headers: headers(session), signal: AbortSignal.timeout(5000), redirect: "error" });
  assert.equal(response.status, 200, `Synthetic session ${i + 1} cannot list students`);
  assert(paths[1][2]((await response.json()).data, session), `Synthetic session ${i + 1} returned unexpected records`);
}
const mismatch = await fetch(new URL("students", base), {
  headers: { ...headers(sessions[0]), "X-Tenant": sessions[1].tenant },
  signal: AbortSignal.timeout(5000), redirect: "error",
});
assert.equal(mismatch.status, 403, "A token must not cross colleges");
await mismatch.arrayBuffer();

const start = performance.now();
let next = 0;
async function worker() {
  while (next < rate * seconds) {
    const index = next++;
    const session = sessions[Math.floor(index / paths.length) % sessions.length];
    const [label, path, valid] = paths[index % paths.length];
    const result = metrics[label];
    const scheduled = start + index * 1000 / rate;
    if (scheduled > performance.now()) await sleep(scheduled - performance.now());
    let code;
    try {
      const response = await fetch(new URL(path, base), { headers: headers(session), signal: AbortSignal.timeout(5000), redirect: "error" });
      if (!response.ok) {
        code = `HTTP ${response.status}`;
        await response.arrayBuffer();
      } else if (!valid((await response.json()).data, session)) {
        code = "Unexpected response";
      } else {
        result.timings.push(performance.now() - scheduled);
      }
    } catch {
      code = "Network or timeout";
    }
    if (code) result.errors[code] = (result.errors[code] || 0) + 1;
  }
}
await Promise.all(Array.from({ length: workers }, worker));
const duration = (performance.now() - start) / 1000;
function percentile(values, fraction) {
  if (!values.length) return null;
  return Math.round(values[Math.ceil(values.length * fraction) - 1]);
}
const endpoints = {};
for (const [label, { timings, errors }] of Object.entries(metrics)) {
  timings.sort((a, b) => a - b);
  endpoints[label] = { passed: timings.length, errors, p50ms: percentile(timings, .5),
    p95ms: percentile(timings, .95), p99ms: percentile(timings, .99) };
}
console.log(JSON.stringify({ colleges: sessions.length, students: sessions.reduce((total, row) => total + row.students, 0),
  requestedRps: rate, actualRps: Math.round(rate * seconds / duration * 10) / 10, requests: rate * seconds,
  seconds: Math.round(duration * 10) / 10, endpoints }, null, 2));
if (Object.values(endpoints).some(({ errors }) => Object.keys(errors).length)) process.exitCode = 1;
