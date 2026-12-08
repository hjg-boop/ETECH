const test = require("node:test");
const assert = require("node:assert/strict");
const { sanitizeSite, url, LIMITS } = require("../utils/siteContent");

test("urls: only http(s) and our own /uploads paths survive", () => {
  assert.equal(url("https://cdn.example.com/a.png"), "https://cdn.example.com/a.png");
  assert.equal(url("/uploads/abc/logo.png"), "/uploads/abc/logo.png");
  ["javascript:alert(1)", "data:text/html;base64,AAA", "//evil.com/x", "/uploads/../etc/passwd", "ftp://x.com/a", "https://x.com/a b", ""].forEach((bad) =>
    assert.equal(url(bad), "", bad)
  );
});

test("unknown keys are dropped and text is trimmed/capped", () => {
  const { site } = sanitizeSite({ tagline: "  Admissions open  ", heroDescription: "x".repeat(9000), evil: "<script>", __proto__: { a: 1 } });
  assert.equal(site.tagline, "Admissions open");
  assert.equal(site.heroDescription.length, 4000);
  assert.equal(site.evil, undefined);
});

test("lists are capped and entries without an image/logo are removed", () => {
  const many = Array.from({ length: 50 }, (_, i) => ({ image: `https://x.com/${i}.png`, title: `t${i}` }));
  const { site } = sanitizeSite({
    slides: [...many, { title: "no image" }],
    ticker: Array.from({ length: 40 }, (_, i) => `news ${i}`).concat(["", "   "]),
    recruiters: [{ name: "A", logo: "javascript:x" }, { name: "B", logo: "https://x.com/b.png" }],
  });
  assert.equal(site.slides.length, LIMITS.slides);
  assert.equal(site.ticker.length, LIMITS.ticker);
  assert.deepEqual(site.recruiters, [{ name: "B", logo: "https://x.com/b.png" }]);
});

test("a hostile link on a slide is blanked but the slide is kept", () => {
  const { site } = sanitizeSite({ slides: [{ image: "https://x.com/a.png", title: "Hi", link: "javascript:alert(1)" }] });
  assert.equal(site.slides[0].link, "");
  assert.equal(site.slides[0].image, "https://x.com/a.png");
});

test("colours: must be #rrggbb, and the primary must be dark enough for white text", () => {
  assert.deepEqual(sanitizeSite({ primaryColor: "#102a56", accentColor: "#ff8800" }).errors, []);
  assert.match(sanitizeSite({ primaryColor: "red" }).errors[0], /#102a56/);
  assert.match(sanitizeSite({ primaryColor: "#ffff00" }).errors[0], /too light/);
  assert.match(sanitizeSite({ accentColor: "orange" }).errors[0], /Accent/);
  assert.equal(sanitizeSite({ primaryColor: "#102A56" }).site.primaryColor, "#102a56");
});

test("stats need both value and label; why-us needs a title", () => {
  const { site } = sanitizeSite({ stats: [{ value: "5", label: "Programs" }, { value: "9" }, { label: "x" }], whyUs: [{ title: "Faculty", text: "Great" }, { text: "no title" }] });
  assert.deepEqual(site.stats, [{ value: "5", label: "Programs" }]);
  assert.equal(site.whyUs.length, 1);
});

test("empty input yields a safe empty structure", () => {
  const { site, errors } = sanitizeSite(undefined);
  assert.deepEqual(errors, []);
  assert.deepEqual(site.slides, []);
  assert.equal(site.patron.name, "");
});

const { buildSampleSite, academicYear } = require("../utils/sampleSite");

test("sample content: survives the sanitiser intact, uses the college name, has no external assets", () => {
  const site = buildSampleSite("Acme Institute of Technology", new Date("2026-11-17"));
  assert.equal(site.tagline, "Admissions open for 2026-27");
  assert.equal(site.slides.length, 3, "all sample slides pass URL validation");
  assert.ok(site.slides.every((s) => s.image.startsWith("/samples/")));
  assert.match(site.aboutBody, /Acme Institute of Technology/);
  assert.equal(site.whyUs.length, 6);
  assert.equal(site.stats.length, 4);
  assert.deepEqual(site.recruiters, [], "no invented company logos");
  assert.deepEqual(site.accreditations, [], "no invented accreditation logos");
});

test("academic year rolls over in June", () => {
  assert.equal(academicYear(new Date("2026-05-31")), "2025-26");
  assert.equal(academicYear(new Date("2026-06-01")), "2026-27");
  assert.equal(academicYear(new Date("2026-12-31")), "2026-27");
});

test("only the bundled sample slide paths are allowed under /samples", () => {
  assert.equal(url("/samples/slide-1.svg"), "/samples/slide-1.svg");
  ["/samples/../x.svg", "/samples/a.html", "/samples/x/y.svg"].forEach((b) => assert.equal(url(b), "", b));
});

test("programs and short name are sanitised; sample includes example programmes", () => {
  const { site } = sanitizeSite({ shortName: "  SSEC  ", programs: [{ name: "CSE", duration: "4 years", description: "x" }, { duration: "no name" }] });
  assert.equal(site.shortName, "SSEC");
  assert.equal(site.programs.length, 1);
  assert.ok(buildSampleSite("X").programs.length >= 3);
});
