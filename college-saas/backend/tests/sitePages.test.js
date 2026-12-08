const test = require("node:test");
const assert = require("node:assert/strict");
const { sanitizeSite, PAGE_SLUGS } = require("../utils/siteContent");
const { buildSampleSite } = require("../utils/sampleSite");

test("inner pages: only known slugs, trimmed, capped, empty ones dropped", () => {
  const { site } = sanitizeSite({ pages: {
    academics: { title: "  Academics ", intro: "x".repeat(900), sections: [{ heading: "H", body: "B", image: "javascript:alert(1)" }, { heading: "", body: "" }, ...Array.from({ length: 30 }, (_, i) => ({ heading: `S${i}`, body: "t" }))] },
    "evil-page": { title: "nope" },
    placements: { title: "", intro: "", sections: [] },
    about: "not an object",
  } });
  assert.deepEqual(Object.keys(site.pages), ["academics"]);
  assert.equal(site.pages.academics.title, "Academics");
  assert.equal(site.pages.academics.intro.length, 600);
  assert.equal(site.pages.academics.sections.length, 12);
  assert.equal(site.pages.academics.sections[0].image, "", "hostile image URL blanked, section kept");
});

test("sample pages survive the sanitiser, use the college name, and invent no achievements", () => {
  const s = buildSampleSite("Acme Institute");
  assert.deepEqual(Object.keys(s.pages).sort(), ["about", "academics", "campus-life", "placements"]);
  assert.ok(!("achievements" in s.pages), "a college must add its own achievements");
  assert.match(s.pages.about.title, /Acme Institute/);
  PAGE_SLUGS.filter((x) => s.pages[x]).forEach((x) => assert.ok(s.pages[x].sections.length >= 2, x));
  assert.ok(!/\b\d{2,}\s?%|ranked|NAAC|award/i.test(JSON.stringify(s.pages)), "no made-up statistics or accolades");
});
