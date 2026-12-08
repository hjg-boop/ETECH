// "Support mode": a platform admin signed in as a college admin for a short time. It is deliberately NOT the
// full account - it can look around and fix content, but cannot take over or monetise the college.
const BLOCK_ANY_METHOD = [/^\/api\/tenants\/export/]; // taking the college's data out
const BLOCK_WRITES = [
  /^\/api\/auth\/change-password/, // locking the real admin out
  /^\/api\/users/, // creating/resetting staff accounts = a back door
  /^\/api\/parents/,
  /^\/api\/billing/,
  /^\/api\/messaging/, // sending SMS costs money
];

const impersonationBlocked = (method, path) => {
  if (BLOCK_ANY_METHOD.some((rx) => rx.test(path))) return true;
  return method !== "GET" && method !== "HEAD" && BLOCK_WRITES.some((rx) => rx.test(path));
};

module.exports = { impersonationBlocked };
