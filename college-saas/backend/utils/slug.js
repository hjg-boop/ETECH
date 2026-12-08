const RESERVED = new Set([
  "www", "api", "app", "admin", "platform", "mail", "email", "support", "help", "billing", "status", "docs", "blog",
  "static", "assets", "cdn", "login", "signup", "register", "dashboard", "demo", "test", "staging", "root", "ftp",
]);

// 3-30 chars, lowercase letters/digits/hyphens, no leading/trailing hyphen. It becomes a DNS label.
const SLUG_RX = /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/;

const normalizeSlug = (s) => String(s || "").trim().toLowerCase();
const validateSlug = (raw) => {
  const slug = normalizeSlug(raw);
  if (!SLUG_RX.test(slug)) return { ok: false, slug, message: "Use 3-30 letters, numbers or hyphens (no hyphen at the start or end)." };
  if (slug.includes("--")) return { ok: false, slug, message: "Avoid consecutive hyphens." };
  if (RESERVED.has(slug)) return { ok: false, slug, message: "That address is reserved. Please choose another." };
  return { ok: true, slug };
};

module.exports = { validateSlug, normalizeSlug, RESERVED };
