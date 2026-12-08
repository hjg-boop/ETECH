/**
 * SITE CONFIGURATION
 * -------------------
 * Everything about *this specific college* — its name, contact info,
 * homepage copy, and stats — lives here. Change values in this file to
 * rebrand the entire site; you should not need to touch any component code.
 *
 * See README-CUSTOMIZATION.md at the project root for a full walkthrough.
 */

export const SITE = {
  // Shown in the navbar, sidebar, login card, and browser tab (update
  // index.html's <title> separately for the browser tab — see README).
  collegeName: "Bhaskar Institute of Technology and Science",
  shortName: "BITS Rayachoty",

  // Single letter or short mark shown in the little logo badge in the
  // navbar/sidebar/login screen.
  logoMark: "B",

  // Hero section on the public homepage.
  tagline: "Admissions Open for 2026–2027 · EAPCET Code: BITS",
  heroDescription:
    "Build your knowledge, develop practical skills, and prepare for a successful career with quality engineering education at Bhaskar Institute of Technology and Science.",

  vision:
    "To become a leading engineering institution recognized for quality education, research, innovation, creativity, critical thinking, ethical responsibility, and the development of future-ready professionals.",

  mission: [
    "Provide quality and industry-oriented engineering education.",
    "Develop technically skilled and responsible engineers.",
    "Encourage practical learning, research, and innovation.",
    "Provide modern educational facilities and learning resources.",
    "Develop communication, teamwork, leadership, and professional skills.",
    "Encourage student participation in technical and extracurricular activities.",
    "Create opportunities for internships, training, and career development.",
    "Prepare students to address real-world technological and social challenges.",
  ],

  approvals: ["AICTE Approved", "Affiliated to Jawaharlal Nehru Technological University Anantapur (JNTUA)"],

  // Diploma programs run alongside the B.Tech branches but aren't modeled as
  // Department/Branch records in this system (different duration/structure) —
  // they're shown on the homepage as informational listings only.
  diplomaPrograms: ["DCME", "DECE", "DEEE", "DAI & ML"],

  // "About" stat tiles on the homepage.
  stats: [
    { value: "5", label: "B.Tech Programs" },
    { value: "4", label: "Diploma Programs" },
    { value: "2024", label: "Established" },
    { value: "JNTUA", label: "Affiliated To" },
  ],

  aboutParagraph:
    "Bhaskar Institute of Technology and Science (BITS) is an engineering institution located at Bandlapalle, Rayachoty, Andhra Pradesh. The institution is committed to providing quality technical and professional education while developing students' technical knowledge, practical skills, creativity, innovation, communication abilities, and professional confidence. BITS focuses on creating an environment where students can learn through academics, practical laboratory work, projects, workshops, seminars, extracurricular activities, industry interaction, and career-development programs. The institution aims to develop technically skilled and responsible professionals who can contribute positively to society and the nation.",

  // "Important links" list on the homepage (display text only — not live links).
  importantLinks: [
    "Academic calendar",
    "Examination cell",
    "Scholarship portal",
    "Anti-ragging policy",
    "Placement cell",
  ],

  // Contact section + footer.
  address: "Bhaskar Institute of Technology and Science (BITS), Bandlapalle, Rayachoti - 516270, Andhra Pradesh, India",
  contactEmail: "bhaskarinstituteoftechnology@gmail.com",
  contactPhone: "+91 97010 30321",
  contactPhoneAlt: "+91 79817 02122, +91 99630 05134",

  // Course table blurb on the homepage.
  courseDuration: "4 years / 8 semesters",
  courseIntake: "60",
};

export default SITE;

// ---------------------------------------------------------------------------
// MULTI-TENANT BRANDING
// The object above is the ORIGINAL college's content (kept as BITS_SITE so that
// deployment is unchanged). For any other college the public site is generic and
// built from that college's Settings. SITE is mutated in place (before the app
// renders) so every existing `import { SITE }` keeps working.
// ---------------------------------------------------------------------------
const BITS_SITE = JSON.parse(JSON.stringify(SITE));

const initials = (name) => name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w) && w.length > 2).map((w) => w[0].toUpperCase()).join("").slice(0, 6);

// Admin-edited content (Website & Branding) wins over the defaults above, but only where the admin filled something in.
const nonEmpty = (v) => (Array.isArray(v) ? v.length > 0 : Boolean(v));
const EMPTY_EXTRAS = {
  logoUrl: "", primaryColor: "", accentColor: "", ticker: [], slides: [], aboutHeading: "", patron: {}, banners: [],
  recruiters: [], accreditations: [], whyUs: [], social: {}, programs: [], pages: {},
};

// Mix two #rrggbb colours (used to derive the lighter navy shade from the admin's primary colour).
const mix = (a, b, t) => {
  const p = (h, i) => parseInt(h.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(p(a, i) * (1 - t) + p(b, i) * t).toString(16).padStart(2, "0")).join("")}`;
};

// Has the college written this inner page? (drives the menu and which version of the page is shown)
export const hasPage = (slug) => Boolean(SITE.pages && SITE.pages[slug]);

export const applyTheme = (primary, accent) => {
  const root = document.documentElement.style;
  ["--ink", "--ink-2", "--brass", "--brass-dark", "--teal"].forEach((v) => root.removeProperty(v));
  if (primary) { root.setProperty("--ink", primary); root.setProperty("--ink-2", mix(primary, "#ffffff", 0.12)); }
  if (accent) { root.setProperty("--brass", accent); root.setProperty("--brass-dark", mix(accent, "#000000", 0.2)); root.setProperty("--teal", accent); }
};

export const applyTenantToSite = (tenant, legacySlug = "") => {
  const base =
    legacySlug && tenant.slug === legacySlug
      ? BITS_SITE
      : {
          collegeName: tenant.name,
          shortName: tenant.name.length <= 20 ? tenant.name : initials(tenant.name) || tenant.name.slice(0, 20),
          logoMark: tenant.name.trim()[0]?.toUpperCase() || "C",
          tagline: "",
          heroDescription: `Welcome to ${tenant.name}.`,
          vision: "",
          mission: [],
          approvals: [],
          diplomaPrograms: [],
          stats: [],
          aboutParagraph: "",
          importantLinks: [],
          address: tenant.address || "",
          contactEmail: tenant.email || "",
          contactPhone: tenant.phone || "",
          contactPhoneAlt: "",
          courseDuration: "",
          courseIntake: "",
        };
  const site = tenant.site || {};
  const next = { ...EMPTY_EXTRAS, ...base, logoUrl: tenant.logo || "", legacy: Boolean(legacySlug && tenant.slug === legacySlug) };
  ["tagline", "heroDescription", "vision", "mission", "stats"].forEach((k) => { if (nonEmpty(site[k])) next[k] = site[k]; });
  if (nonEmpty(site.aboutBody)) next.aboutParagraph = site.aboutBody;
  ["programs", "ticker", "slides", "banners", "recruiters", "accreditations", "whyUs", "aboutHeading", "primaryColor", "accentColor"].forEach((k) => { if (nonEmpty(site[k])) next[k] = site[k]; });
  if (site.patron && (site.patron.name || site.patron.message || site.patron.photo)) next.patron = site.patron;
  if (site.social && Object.values(site.social).some(Boolean)) next.social = site.social;
  if (site.pages && Object.keys(site.pages).length) next.pages = site.pages;
  if (tenant.name) next.collegeName = tenant.name;
  if (site.shortName) next.shortName = site.shortName; // the short name shown in the menu bar / sidebar (e.g. "SSEC")

  Object.keys(SITE).forEach((k) => delete SITE[k]);
  Object.assign(SITE, next);
  applyTheme(next.primaryColor, next.accentColor);
};
