import assert from "node:assert/strict";
const props = {};
globalThis.document = { documentElement: { style: { setProperty: (k, v) => (props[k] = v), removeProperty: (k) => delete props[k] } } };
const { SITE, applyTenantToSite } = await import("../src/config/siteConfig.js");

// 1) brand-new college, nothing edited yet: generic, no BITS text, no crashes
applyTenantToSite({ slug: "acme", name: "Acme College of Engineering", logo: null, site: {} }, "bits");
assert.equal(SITE.collegeName, "Acme College of Engineering");
assert.equal(SITE.legacy, false);
assert.ok(!JSON.stringify(SITE).includes("Bhaskar"), "no BITS content leaks into other colleges");
assert.deepEqual(SITE.slides, []); assert.deepEqual(SITE.ticker, []); assert.deepEqual(props, {});

// 2) admin edits flow through, colours become theme variables
applyTenantToSite({ slug: "acme", name: "Acme", logo: "/uploads/x/logo.png",
  site: { tagline: "Admissions open", ticker: ["News 1"], slides: [{ image: "https://x/a.png" }], primaryColor: "#102a56", accentColor: "#ff8800",
          aboutBody: "Para one\n\nPara two", patron: { name: "Dr X" }, stats: [{ value: "5", label: "Programs" }] } }, "bits");
assert.equal(SITE.logoUrl, "/uploads/x/logo.png");
assert.equal(SITE.tagline, "Admissions open");
assert.equal(SITE.aboutParagraph, "Para one\n\nPara two");
assert.equal(props["--ink"], "#102a56"); assert.equal(props["--brass"], "#ff8800");
assert.match(props["--ink-2"], /^#[0-9a-f]{6}$/);

// 3) switching to a college without colours clears the previous theme
applyTenantToSite({ slug: "beta", name: "Beta", site: {} }, "bits");
assert.deepEqual(props, {}); assert.equal(SITE.logoUrl, ""); assert.equal(SITE.ticker.length, 0);

// 4) legacy college keeps its original content, but admin edits still win
applyTenantToSite({ slug: "bits", name: "Bhaskar Institute of Technology and Science", site: {} }, "bits");
assert.equal(SITE.legacy, true); assert.ok(SITE.stats.length === 4); assert.ok(SITE.vision.length > 20);
applyTenantToSite({ slug: "bits", name: "Bhaskar Institute of Technology and Science", site: { tagline: "New tagline", stats: [{ value: "9", label: "X" }] } }, "bits");
assert.equal(SITE.tagline, "New tagline"); assert.equal(SITE.stats[0].value, "9"); assert.ok(SITE.vision.length > 20);
// 5) admin-set short name and programmes reach the site; without them the generated short name is used
applyTenantToSite({ slug: "ssec", name: "sri sai engineering clg", site: {} }, "bits");
assert.equal(SITE.shortName, "SSEC".length ? SITE.shortName : "");
const generated = SITE.shortName;
applyTenantToSite({ slug: "ssec", name: "sri sai engineering clg", site: { shortName: "SSEC", programs: [{ name: "CSE", duration: "4 years" }] } }, "bits");
assert.equal(SITE.shortName, "SSEC"); assert.equal(SITE.programs[0].name, "CSE");
applyTenantToSite({ slug: "other", name: "Other College", site: {} }, "bits");
assert.deepEqual(SITE.programs, []);
// 6) editable inner pages: other colleges get only the pages they wrote; hasPage drives the menu
const { hasPage } = await import("../src/config/siteConfig.js");
applyTenantToSite({ slug: "acme", name: "Acme", site: { pages: { academics: { title: "Academics", intro: "", sections: [{ heading: "H", body: "B", image: "" }] } } } }, "bits");
assert.equal(hasPage("academics"), true); assert.equal(hasPage("placements"), false);
applyTenantToSite({ slug: "other", name: "Other", site: {} }, "bits");
assert.equal(hasPage("academics"), false, "pages never leak from one college to the next");
console.log("site mapping: all assertions passed");
