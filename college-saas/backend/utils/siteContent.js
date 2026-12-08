/**
 * Public website content a college admin can edit (hero slides, ticker, about, logos ...).
 * Everything coming from the admin goes through sanitizeSite(): unknown keys are dropped,
 * text is trimmed and length-capped, lists are capped, and every URL must be http(s) or one of
 * our own /uploads paths (so `javascript:` links can never reach a visitor's browser).
 */
const MAX = { short: 120, line: 240, text: 4000 };
const PAGE_SLUGS = ["about", "academics", "placements", "campus-life", "achievements"];
const LIMITS = { pageSections: 12, programs: 12, ticker: 20, slides: 8, banners: 12, recruiters: 30, accreditations: 20, whyUs: 6, stats: 4, mission: 10 };

const str = (v, max = MAX.line) => (typeof v === "string" ? v.replace(/\s+$/g, "").trim().slice(0, max) : "");

// Allowed: https://..., http://..., or a path under /uploads/. Anything else becomes "".
const url = (v) => {
  // The editor loads URLs that were signed on the way out; keep only the stable part when saving.
  const s = str(v, 600).replace(/\?exp=\d+&sig=[a-f0-9]{64}$/, "");
  if (!s) return "";
  if (/^https?:\/\/[^\s<>"']+$/i.test(s)) return s;
  if (/^\/uploads\/[A-Za-z0-9._\-\/%]+$/.test(s) && !s.includes("..")) return s;
  if (/^\/samples\/[a-z0-9-]+\.svg$/.test(s)) return s; // sample slides shipped with the frontend
  return "";
};

const hex = (v) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim().toLowerCase() : "");

// WCAG relative luminance - the primary colour carries white text, so it must be dark enough.
const luminance = (h) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};

// One editable inner page: a title, an intro and a few heading+text+image sections. null when completely empty.
const pageOf = (p) => {
  if (!p || typeof p !== "object") return null;
  const title = str(p.title, MAX.short);
  const intro = str(p.intro, 600);
  const sections = (Array.isArray(p.sections) ? p.sections : []).slice(0, 60) // bound the work, then keep the first 12 non-empty
    .map((s) => {
      const heading = str(s?.heading, MAX.short), body = str(s?.body, MAX.text), image = url(s?.image);
      return heading || body ? { heading, body, image } : null;
    })
    .filter(Boolean)
    .slice(0, LIMITS.pageSections);
  return title || intro || sections.length ? { title, intro, sections } : null;
};

const list = (arr, max, mapFn) => (Array.isArray(arr) ? arr.slice(0, max).map(mapFn).filter(Boolean) : []);

const sanitizeSite = (input = {}) => {
  const errors = [];
  const primaryColor = hex(input.primaryColor);
  if (input.primaryColor && !primaryColor) errors.push("Primary colour must look like #102a56.");
  if (primaryColor && luminance(primaryColor) > 0.3) errors.push("Primary colour is too light - white text on it would be hard to read. Pick a darker shade.");
  if (input.accentColor && !hex(input.accentColor)) errors.push("Accent colour must look like #1769e0.");

  const site = {
    shortName: str(input.shortName, 20),
    tagline: str(input.tagline, MAX.line),
    heroDescription: str(input.heroDescription, MAX.text),
    primaryColor: errors.length ? "" : primaryColor,
    accentColor: hex(input.accentColor),
    ticker: list(input.ticker, LIMITS.ticker, (t) => str(t, MAX.line) || null),
    slides: list(input.slides, LIMITS.slides, (s) => {
      const image = url(s?.image);
      return image ? { image, title: str(s.title, MAX.short), caption: str(s.caption, MAX.line), link: url(s.link) } : null;
    }),
    aboutHeading: str(input.aboutHeading, MAX.short),
    aboutBody: str(input.aboutBody, MAX.text),
    patron: {
      name: str(input.patron?.name, MAX.short),
      title: str(input.patron?.title, MAX.short),
      message: str(input.patron?.message, MAX.text),
      photo: url(input.patron?.photo),
    },
    stats: list(input.stats, LIMITS.stats, (s) => (str(s?.value, 30) && str(s?.label, MAX.short) ? { value: str(s.value, 30), label: str(s.label, MAX.short) } : null)),
    programs: list(input.programs, LIMITS.programs, (p) =>
      str(p?.name, MAX.short) ? { name: str(p.name, MAX.short), duration: str(p.duration, 40), intake: str(p.intake, 40), description: str(p.description, 400) } : null
    ),
    pages: Object.fromEntries(PAGE_SLUGS.map((slug) => [slug, pageOf(input.pages?.[slug])]).filter(([, v]) => v)),
    banners: list(input.banners, LIMITS.banners, (b) => {
      const image = url(b?.image);
      return image ? { image, title: str(b.title, MAX.short), link: url(b.link) } : null;
    }),
    recruiters: list(input.recruiters, LIMITS.recruiters, (r) => {
      const logo = url(r?.logo);
      return logo ? { name: str(r.name, MAX.short), logo } : null;
    }),
    accreditations: list(input.accreditations, LIMITS.accreditations, (r) => {
      const logo = url(r?.logo);
      return logo ? { name: str(r.name, MAX.short), logo } : null;
    }),
    whyUs: list(input.whyUs, LIMITS.whyUs, (w) => (str(w?.title, MAX.short) ? { title: str(w.title, MAX.short), text: str(w.text, 600) } : null)),
    vision: str(input.vision, MAX.text),
    mission: list(input.mission, LIMITS.mission, (m) => str(m, MAX.line) || null),
    social: {
      website: url(input.social?.website),
      facebook: url(input.social?.facebook),
      instagram: url(input.social?.instagram),
      youtube: url(input.social?.youtube),
      x: url(input.social?.x),
      linkedin: url(input.social?.linkedin),
    },
  };
  return { site, errors };
};

module.exports = { sanitizeSite, url, hex, luminance, LIMITS, PAGE_SLUGS };
