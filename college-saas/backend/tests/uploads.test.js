const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
process.env.JWT_SECRET = "upload-test-secret";
process.env.NODE_ENV = "test";
const { sign, verify, isPublicPath, canSign, signUploadsInText, TTL_SECONDS } = require("../utils/signedUrls");
const { resolveLocalUpload, UPLOAD_DIR } = require("../services/fileStorage");
const { url: cleanUrl } = require("../utils/siteContent");
const app = require("../server");

const T1 = "a".repeat(24);
const T2 = "b".repeat(24);

test("signature binds the exact path and expiry; expired, forged and tampered links fail", () => {
  const rel = `${T1}/doc.pdf`;
  const exp = Math.floor(Date.now() / 1000) + 600;
  const sig = sign(rel, exp);
  assert.equal(verify(rel, exp, sig), true);
  assert.equal(verify(`${T1}/other.pdf`, exp, sig), false, "valid for one file only");
  assert.equal(verify(rel, exp + 1, sig), false, "expiry cannot be extended");
  assert.equal(verify(rel, exp, sig.replace(/.$/, sig.endsWith("0") ? "1" : "0")), false);
  assert.equal(verify(rel, exp, "x".repeat(64)), false);
  assert.equal(verify(rel, exp, undefined), false);
  const past = Math.floor(Date.now() / 1000) - 5;
  assert.equal(verify(rel, past, sign(rel, past)), false, "expired");
});

test("only a college's own folder (and old flat files) can be signed; public/ is never signed", () => {
  assert.equal(canSign(`${T1}/f.pdf`, T1), true);
  assert.equal(canSign(`${T2}/f.pdf`, T1), false, "another college's file is never signed for me");
  assert.equal(canSign("legacy-file.pdf", T1), false);
  assert.equal(isPublicPath(`${T1}/public/logo.png`), true);
  assert.equal(isPublicPath(`${T1}/logo.png`), false);
});

test("JSON text: private upload URLs get signed, public ones, other hosts and foreign tenants do not; no double signing", () => {
  const body = JSON.stringify({
    photo: `https://api.x.com/uploads/${T1}/me.jpg`,
    logo: `https://api.x.com/uploads/${T1}/public/logo.png`,
    rel: `/uploads/${T1}/a%20b.pdf`,
    foreign: `https://api.x.com/uploads/${T2}/secret.pdf`,
    cloud: "https://res.cloudinary.com/demo/image/upload/x.jpg",
    legacy: "https://api.x.com/uploads/1700-abcd-old.pdf",
  });
  const out = JSON.parse(signUploadsInText(body, T1, 1_700_000_000_000));
  const exp = Math.floor(1_700_000_000_000 / 1000) + TTL_SECONDS;
  assert.match(out.photo, new RegExp(`/me\\.jpg\\?exp=${exp}&sig=[a-f0-9]{64}$`));
  assert.equal(out.logo, `https://api.x.com/uploads/${T1}/public/logo.png`);
  assert.ok(out.rel.includes("a%20b.pdf?exp="));
  assert.ok(!out.legacy.includes("?exp="));
  assert.equal(out.foreign, `https://api.x.com/uploads/${T2}/secret.pdf`);
  assert.equal(out.cloud, "https://res.cloudinary.com/demo/image/upload/x.jpg");
  // the signature in the URL really verifies for the decoded path
  const q = new URL(out.photo);
  assert.equal(verify(`${T1}/me.jpg`, q.searchParams.get("exp"), q.searchParams.get("sig"), 1_700_000_000_000), true);
  assert.equal(signUploadsInText(JSON.stringify(out), T1, 1_700_000_000_000), JSON.stringify(out), "already-signed URLs are left alone");
});

test("website content never stores a (soon expired) signature", () => {
  const signed = `https://api.x.com/uploads/${T1}/public/a.png?exp=1700000000&sig=${"a".repeat(64)}`;
  assert.equal(cleanUrl(signed), `https://api.x.com/uploads/${T1}/public/a.png`);
});

test("local file lookup ignores the signature query and refuses path traversal", () => {
  assert.equal(resolveLocalUpload(`https://x/uploads/${T1}/f.pdf?exp=1&sig=2`), path.join(UPLOAD_DIR, T1, "f.pdf"));
  assert.equal(resolveLocalUpload("https://x/uploads/../server.js"), null);
  assert.equal(resolveLocalUpload("https://x/uploads/%2e%2e/%2e%2e/etc/passwd"), null);
  assert.equal(resolveLocalUpload("https://res.cloudinary.com/x.jpg"), null);
});

test("GET /uploads: private files need a valid signature, public ones don't, bad paths are refused", async () => {
  const dir = path.join(UPLOAD_DIR, T1);
  fs.mkdirSync(path.join(dir, "public"), { recursive: true });
  fs.writeFileSync(path.join(dir, "secret.txt"), "private data");
  fs.writeFileSync(path.join(dir, "public", "logo.txt"), "public logo");
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const exp = Math.floor(Date.now() / 1000) + 300;
    const good = `${base}/uploads/${T1}/secret.txt?exp=${exp}&sig=${sign(`${T1}/secret.txt`, exp)}`;
    assert.equal((await fetch(`${base}/uploads/${T1}/secret.txt`)).status, 403, "no signature");
    const ok = await fetch(good);
    assert.equal(ok.status, 200);
    assert.equal(await ok.text(), "private data");
    assert.match(ok.headers.get("cache-control"), /private/);
    assert.equal(ok.headers.get("x-content-type-options"), "nosniff");
    assert.equal((await fetch(`${good}&download=1`)).status, 200, "extra query parameters do not break a valid link");
    assert.equal((await fetch(`${base}/uploads/${T1}/secret.txt?exp=${exp}&sig=${"0".repeat(64)}`)).status, 403, "forged");
    assert.equal((await fetch(`${base}/uploads/${T2}/secret.txt?exp=${exp}&sig=${sign(`${T1}/secret.txt`, exp)}`)).status, 403, "signature is for a different file");
    assert.equal((await fetch(`${base}/uploads/${T1}/public/logo.txt`)).status, 200, "public folder");
    assert.equal((await fetch(`${base}/uploads/${T1}/missing.txt?exp=${exp}&sig=${sign(`${T1}/missing.txt`, exp)}`)).status, 404);
    assert.ok([400, 403, 404].includes((await fetch(`${base}/uploads/%2e%2e/%2e%2e/package.json`)).status), "traversal never serves files");
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Cloudinary signs private uploads and only lends a download for the owning tenant", async (t) => {
  const { runWithTenant } = require("../utils/tenantContext");
  const { storeFile, deleteStoredFile, cloudFile } = require("../services/fileStorage");
  const settings = {
    FILE_STORAGE_PROVIDER: "cloudinary", CLOUDINARY_CLOUD_NAME: "example-cloud",
    CLOUDINARY_API_KEY: "local-test-key", CLOUDINARY_API_SECRET: "local-test-secret",
    CLOUDINARY_FOLDER: "college", PUBLIC_API_URL: "https://backend.example.test",
  };
  const before = Object.fromEntries(Object.keys(settings).map((key) => [key, process.env[key]]));
  Object.assign(process.env, settings);
  t.after(() => { for (const [key, value] of Object.entries(before)) value === undefined ? delete process.env[key] : process.env[key] = value; });
  const realFetch = global.fetch;
  t.mock.method(global, "fetch", async (url, opts) => {
    if (!url.startsWith("https://api.cloudinary.com")) return realFetch(url, opts);
    if (url.endsWith("/destroy")) {
      assert.equal(opts.body.get("type"), "authenticated");
      assert.equal(opts.body.get("invalidate"), "true");
      return Response.json({ result: "ok" });
    }
    assert.match(url, /\/raw\/upload$/);
    assert.equal(opts.body.get("type"), "authenticated");
    const publicId = opts.body.get("public_id");
    return Response.json({ public_id: publicId, resource_type: "raw", type: "authenticated", secure_url: "https://example.test/hidden.pdf" });
  });
  const stored = await runWithTenant(T1, () => storeFile({}, {
    buffer: Buffer.from("synthetic pdf"), originalName: "private.pdf", mimeType: "application/pdf", folder: "docs",
  }));
  assert.match(stored.url, /cloud-files\/aaaaaaaaaaaaaaaaaaaaaaaa\/raw\//);
  const unsigned = new URL(stored.url);
  const rel = unsigned.pathname.replace("/cloud-files/", "");
  assert.equal(cloudFile(rel).publicId, stored.publicId);
  const mismatched = rel.replace(T1, T2);
  assert.equal(cloudFile(mismatched), null);
  assert.equal(JSON.parse(signUploadsInText(JSON.stringify(stored), T2)).url, stored.url);
  const signed = new URL(JSON.parse(signUploadsInText(JSON.stringify(stored), T1)).url);
  const server = await new Promise((resolve) => { const service = app.listen(0, () => resolve(service)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await realFetch(base + unsigned.pathname)).status, 403);
    const redirect = await realFetch(base + signed.pathname + signed.search, { redirect: "manual" });
    assert.equal(redirect.status, 302);
    const destination = new URL(redirect.headers.get("location"));
    assert.equal(destination.hostname, "api.cloudinary.com");
    assert.equal(destination.searchParams.get("type"), "authenticated");
    assert.equal(destination.searchParams.get("public_id"), stored.publicId);
    assert.equal(destination.searchParams.has("format"), false);
    assert.ok(Number(destination.searchParams.get("expires_at")) <= Math.floor(Date.now() / 1000) + 300);
    await deleteStoredFile(stored);
  } finally { await new Promise((resolve) => server.close(resolve)); }
});
