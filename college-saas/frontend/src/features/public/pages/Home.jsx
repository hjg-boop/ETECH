import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import PublicLayout from "../../../components/public/PublicLayout";
import { SITE } from "../../../config/siteConfig";
import api, { apiErrorMessage } from "../../../services/api";
import "../../../styles/public-home.css";

const Icon = ({ name, ...props }) => {
  const paths = {
    cap: <><path d="m2 9 10-5 10 5-10 5L2 9Z" /><path d="M6 11v5c3 2 9 2 12 0v-5M22 9v6" /></>,
    building: <><path d="M3 21h18M5 21V8l7-4 7 4v13M9 10h.01M15 10h.01M9 14h.01M15 14h.01M10 21v-4h4v4" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" /></>,
    award: <><circle cx="12" cy="8" r="6" /><path d="m8.2 13-1 8 4.8-2.5 4.8 2.5-1-8" /></>,
    faculty: <><circle cx="12" cy="8" r="4" /><path d="M5 21v-2a7 7 0 0 1 14 0v2M19 8h3M20.5 6.5v3" /></>,
    bulb: <><path d="M9 18h6M10 22h4M8 14a7 7 0 1 1 8 0c-1 .8-1 2-1 2h-6s0-1.2-1-2Z" /><path d="M12 2v1M3.5 5.5l1 1M20.5 5.5l-1 1" /></>,
    briefcase: <><rect x="3" y="7" width="18" height="14" rx="2" /><path d="M8 7V4h8v3M3 12h18M10 12v2h4v-2" /></>,
    people: <><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 15a5 5 0 0 1 5 5" /></>,
  };

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...props}>
      {paths[name]}
    </svg>
  );
};

const CampusIllustration = () => (
  <svg className="landing-campus-art" viewBox="0 0 720 430" role="img" aria-label="Illustration of the BITS Rayachoty campus">
    <defs>
      <linearGradient id="campus-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#9ed1f0" />
        <stop offset="1" stopColor="#e5f1e6" />
      </linearGradient>
      <linearGradient id="campus-building" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#fff5dc" />
        <stop offset="1" stopColor="#e6d5b9" />
      </linearGradient>
    </defs>
    <rect width="720" height="430" fill="url(#campus-sky)" />
    <circle cx="595" cy="83" r="42" fill="#ffe6a4" opacity=".9" />
    <path d="M0 229 130 151l123 94 143-112 152 94 102-66 70 37v93H0Z" fill="#789f9b" opacity=".5" />
    <path d="M0 266 130 203l123 61 143-77 152 73 102-52 70 31v83H0Z" fill="#4f8071" opacity=".64" />
    <path d="M0 315h720v115H0z" fill="#42744f" />
    <path d="M44 307V184h153v123Z" fill="url(#campus-building)" />
    <path d="M28 187h184l-19-24H49Z" fill="#b64c35" />
    <path d="M255 307V141h207v166Z" fill="url(#campus-building)" />
    <path d="M239 144h239l-22-27H260Z" fill="#a94432" />
    <path d="M500 307V190h164v117Z" fill="url(#campus-building)" />
    <path d="M485 193h195l-20-24H506Z" fill="#b64c35" />
    {[0, 1, 2, 3].map((column) => <g key={`left-${column}`} fill="#52829a">
      {[0, 1, 2].map((row) => <rect key={row} x={62 + column * 34} y={204 + row * 34} width="18" height="21" rx="1" />)}
    </g>)}
    {[0, 1, 2, 3, 4].map((column) => <g key={`center-${column}`} fill="#50819b">
      {[0, 1, 2, 3].map((row) => <rect key={row} x={276 + column * 35} y={160 + row * 34} width="19" height="21" rx="1" />)}
    </g>)}
    {[0, 1, 2, 3].map((column) => <g key={`right-${column}`} fill="#52829a">
      {[0, 1, 2].map((row) => <rect key={row} x={522 + column * 33} y={208 + row * 31} width="17" height="19" rx="1" />)}
    </g>)}
    <path d="M0 329q110-30 227 0t239 0 254 0v101H0Z" fill="#477c50" />
    {[36, 218, 472, 682].map((x) => <g key={x}>
      <path d={`M${x} 326v-48`} stroke="#694c37" strokeWidth="9" />
      <circle cx={x} cy="270" r="29" fill="#357447" />
      <circle cx={x - 17} cy="285" r="20" fill="#468853" />
      <circle cx={x + 17} cy="285" r="19" fill="#3b7d4b" />
    </g>)}
    <path d="M300 430 346 306h42l50 124" fill="#cfb896" opacity=".88" />
    <path d="M344 430 364 314h12l28 116" fill="#e5d6bb" opacity=".9" />
  </svg>
);

// External links open as plain anchors, internal ones through the router.
const Go = ({ to, children, ...rest }) =>
  /^https?:\/\//.test(to || "") ? <a href={to} target="_blank" rel="noopener noreferrer" {...rest}>{children}</a> : <Link to={to || "/"} {...rest}>{children}</Link>;

const HeroSlider = ({ slides }) => {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = slides.length;
  useEffect(() => {
    if (n < 2 || paused || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const t = setInterval(() => setI((x) => (x + 1) % n), 6000);
    return () => clearInterval(t);
  }, [n, paused]);
  const s = slides[i % n];
  const frame = (
    <div className="hm-slide-frame">
      <img src={s.image} alt={s.title || `Slide ${i + 1}`} />
      {(s.title || s.caption) && <div className="hm-slide-caption">{s.title && <h2>{s.title}</h2>}{s.caption && <p>{s.caption}</p>}</div>}
    </div>
  );
  return (
    <section className="hm-hero" aria-roledescription="carousel" aria-label="Highlights" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      {s.link ? <Go to={s.link} style={{ display: "block", color: "inherit" }}>{frame}</Go> : frame}
      {n > 1 && (
        <>
          <button className="hm-arrow prev" aria-label="Previous slide" onClick={() => setI((x) => (x - 1 + n) % n)}>&#8249;</button>
          <button className="hm-arrow next" aria-label="Next slide" onClick={() => setI((x) => (x + 1) % n)}>&#8250;</button>
          <div className="hm-dots">{slides.map((_, k) => <button key={k} aria-label={`Go to slide ${k + 1}`} aria-current={k === i % n} onClick={() => setI(k)} />)}</div>
        </>
      )}
    </section>
  );
};

const PlainHero = () => (
  <section className="hm-hero hm-hero-plain">
    {SITE.legacy && <div style={{ position: "absolute", inset: 0, opacity: 0.35 }}><CampusIllustration /></div>}
    <div className="container" style={{ position: "relative" }}>
      {SITE.tagline && <span className="hm-kicker">{SITE.tagline}</span>}
      <h1>{SITE.collegeName}</h1>
      {SITE.heroDescription && <p>{SITE.heroDescription}</p>}
      <Link to="/fee-details" className="hm-btn hm-btn-primary">Fee details</Link>
      <Link to="/login" className="hm-btn hm-btn-ghost">Portal login</Link>
    </div>
  </section>
);

const Scroller = ({ items, render }) => {
  const ref = useRef(null);
  const by = (d) => ref.current?.scrollBy({ left: d * 320, behavior: "smooth" });
  return (
    <div style={{ position: "relative" }}>
      <button className="hm-arrow prev" aria-label="Scroll left" onClick={() => by(-1)}>&#8249;</button>
      <div className="hm-accred-track" ref={ref}>{items.map(render)}</div>
      <button className="hm-arrow next" aria-label="Scroll right" onClick={() => by(1)}>&#8250;</button>
    </div>
  );
};

const goEnquiry = (course) => {
  if (course) window.dispatchEvent(new CustomEvent("enquiry-course", { detail: course }));
  document.getElementById("enquiry")?.scrollIntoView({ behavior: "smooth", block: "start" });
};
const telHref = () => (SITE.contactPhone ? `tel:${SITE.contactPhone.replace(/[^\d+]/g, "")}` : "");

// Admissions enquiry for prospective students and parents. Lands in the admin's "Admission Enquiries" inbox.
const EnquiryForm = () => {
  const [f, setF] = useState({ name: "", phone: "", email: "", course: "", message: "", isParent: false, website: "" });
  const [state, setState] = useState({ busy: false, done: false, error: "" });
  useEffect(() => {
    const on = (e) => setF((x) => ({ ...x, course: e.detail }));
    window.addEventListener("enquiry-course", on);
    return () => window.removeEventListener("enquiry-course", on);
  }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setState({ busy: true, done: false, error: "" });
    try {
      await api.post("/enquiries", f);
      setState({ busy: false, done: true, error: "" });
    } catch (err) {
      setState({ busy: false, done: false, error: apiErrorMessage(err) });
    }
  };
  if (state.done) return <div className="hm-ok" role="status"><strong>Thank you!</strong> {SITE.shortName} has received your enquiry and will contact you soon.</div>;
  return (
    <form className="hm-form" onSubmit={submit}>
      <div className="row">
        <div><label htmlFor="enq-name">Your name *</label><input id="enq-name" value={f.name} onChange={set("name")} required minLength={2} maxLength={100} autoComplete="name" /></div>
        <div><label htmlFor="enq-phone">Phone / WhatsApp *</label><input id="enq-phone" type="tel" inputMode="tel" value={f.phone} onChange={set("phone")} required autoComplete="tel" /></div>
      </div>
      <div className="row">
        <div><label htmlFor="enq-email">Email (optional)</label><input id="enq-email" type="email" value={f.email} onChange={set("email")} autoComplete="email" /></div>
        <div>
          <label htmlFor="enq-course">Course of interest</label>
          {(SITE.programs || []).length > 0 ? (
            <select id="enq-course" value={f.course} onChange={set("course")}>
              <option value="">Not sure yet</option>
              {SITE.programs.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
            </select>
          ) : <input id="enq-course" value={f.course} onChange={set("course")} maxLength={120} />}
        </div>
      </div>
      <label htmlFor="enq-msg">Message (optional)</label>
      <textarea id="enq-msg" rows={3} value={f.message} onChange={set("message")} maxLength={1000} />
      <label className="hm-check"><input type="checkbox" checked={f.isParent} onChange={set("isParent")} /> I am a parent / guardian</label>
      {/* honeypot: hidden from people, bots fill it */}
      <div className="hm-hp" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></label></div>
      {state.error && <p className="hm-err" role="alert">{state.error}</p>}
      <button type="submit" className="hm-btn hm-btn-primary" disabled={state.busy}>{state.busy ? "Sending..." : "Request a call back"}</button>
    </form>
  );
};

const WHY_ICONS = ["cap", "faculty", "building", "bulb", "briefcase", "people"];

const Home = () => {
  const slides = SITE.slides || [];
  const paragraphs = (SITE.aboutParagraph || "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const patron = SITE.patron || {};
  const hasPatron = patron.name || patron.message || patron.photo;
  const stats = (SITE.stats || []).filter((s) => s.value && s.label);

  return (
    <PublicLayout>
      {slides.length ? <HeroSlider slides={slides} /> : <PlainHero />}

      <div className="hm-strip">
        <div className="container hm-strip-inner">
          <strong>{SITE.tagline || `Join ${SITE.shortName}`}</strong>
          <div>
            <button type="button" className="hm-btn hm-btn-light" onClick={() => goEnquiry()}>Apply / Enquire now</button>
            <Link to="/fee-details" className="hm-btn hm-btn-outline-light">Fee details</Link>
            {telHref() && <a href={telHref()} className="hm-btn hm-btn-outline-light">Call us</a>}
          </div>
        </div>
      </div>

      {(paragraphs.length > 0 || hasPatron) && (
        <section className="hm-section">
          <div className="container hm-about">
            <div>
              <h2 className="hm-title">{SITE.aboutHeading || `About ${SITE.shortName}`}</h2>
              <div style={{ height: 14 }} />
              {paragraphs.map((p, k) => <p key={k}>{p}</p>)}
              {SITE.vision && <p><strong>Vision: </strong>{SITE.vision}</p>}
            </div>
            {hasPatron && (
              <aside className="hm-patron" aria-label={patron.title || "Message"}>
                {patron.photo && <img src={patron.photo} alt={patron.name || "Chief patron"} />}
                <div className="hm-patron-body">
                  {patron.name && <strong>{patron.name}</strong>}
                  {patron.title && <small>{patron.title}</small>}
                  {patron.message && <p>{patron.message}</p>}
                </div>
              </aside>
            )}
          </div>
        </section>
      )}

      {stats.length > 0 && (
        <section className="hm-stats" aria-label="College at a glance">
          <div className="container hm-stats-grid">
            {stats.map((s) => <div key={s.label}><strong>{s.value}</strong><span>{s.label}</span></div>)}
          </div>
        </section>
      )}

      {(SITE.programs || []).length > 0 && (
        <section className="hm-section">
          <div className="container">
            <h2 className="hm-title">Programmes Offered</h2>
            <p className="hm-sub">Find the course that fits your ambition</p>
            <div className="hm-programs">
              {SITE.programs.map((p) => (
                <article className="hm-program" key={p.name}>
                  <h3>{p.name}</h3>
                  <div>{p.duration && <span className="hm-pill">{p.duration}</span>}{p.intake && <span className="hm-pill">Intake: {p.intake}</span>}</div>
                  {p.description && <p>{p.description}</p>}
                  <button type="button" className="hm-link-btn" onClick={() => goEnquiry(p.name)}>Enquire about this course &rarr;</button>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {(SITE.banners || []).length > 0 && (
        <section className="hm-section tint">
          <div className="container">
            <h2 className="hm-title">Events &amp; Achievements</h2>
            <p className="hm-sub">What's happening on campus</p>
            <div className="hm-banners">
              {SITE.banners.map((b, k) => {
                const body = <><img src={b.image} alt={b.title || `Banner ${k + 1}`} loading="lazy" />{b.title && <span>{b.title}</span>}</>;
                return b.link ? <Go key={k} to={b.link} className="hm-banner">{body}</Go> : <div key={k} className="hm-banner">{body}</div>;
              })}
            </div>
          </div>
        </section>
      )}

      {(SITE.recruiters || []).length > 0 && (
        <section className="hm-section">
          <div className="container">
            <h2 className="hm-title">Our Recruiters</h2>
            <p className="hm-sub">Companies that have visited</p>
            <div className="hm-logos">
              {SITE.recruiters.map((r, k) => <div className="hm-logo" key={k} title={r.name}><img src={r.logo} alt={r.name || "Recruiter"} loading="lazy" /></div>)}
            </div>
          </div>
        </section>
      )}

      {(SITE.accreditations || []).length > 0 && (
        <section className="hm-accred">
          <div className="container">
            <h2 className="hm-title">Rankings and Accreditations</h2>
            <p className="hm-sub">Approvals, affiliations and recognitions</p>
            <Scroller items={SITE.accreditations} render={(a, k) => <div className="hm-accred-item" key={k} title={a.name}><img src={a.logo} alt={a.name || "Accreditation"} loading="lazy" /></div>} />
          </div>
        </section>
      )}

      {(SITE.whyUs || []).length > 0 && (
        <section className="hm-section">
          <div className="container">
            <h2 className="hm-title">Why Choose Us</h2>
            <p className="hm-sub">Why apply at {SITE.shortName}</p>
            <div className="hm-why">
              {SITE.whyUs.map((w, k) => (
                <div className="hm-why-item" key={k}>
                  <span className="hm-why-icon"><Icon name={WHY_ICONS[k % WHY_ICONS.length]} /></span>
                  <h3>{w.title}</h3>
                  {w.text && <p>{w.text}</p>}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="hm-section tint" id="enquiry">
        <div className="container hm-enquiry">
          <div>
            <h2 className="hm-title">Admissions open - talk to us</h2>
            <div style={{ height: 14 }} />
            <p style={{ color: "var(--grey-700)", lineHeight: 1.7, margin: "0 0 10px" }}>Students and parents: leave your details and our admissions team will call you back to guide you on courses, fees and the admission process.</p>
            <ul>
              <li>Guidance on courses and eligibility</li>
              <li>Complete fee structure, published online</li>
              <li>Campus visit and answers to every question</li>
            </ul>
            <Link to="/fee-details" className="hm-link-btn">See the fee details &rarr;</Link>
            <Link to="/apply" className="hm-link-btn" style={{ marginLeft: 12 }}>Apply online &rarr;</Link>
          </div>
          <EnquiryForm />
        </div>
      </section>

      <section className="hm-contact">
        <div className="container hm-contact-grid">
          <div>
            <h2 style={{ margin: 0, color: "#fff" }}>Get in touch</h2>
            {SITE.address && <p>{SITE.address}</p>}
            {(SITE.contactPhone || SITE.contactEmail) && <p>{[SITE.contactPhone, SITE.contactEmail].filter(Boolean).join("  ·  ")}</p>}
          </div>
          <div>
            <Link to="/fee-details" className="hm-btn hm-btn-primary">View fee details</Link>
            <Link to="/login" className="hm-btn hm-btn-ghost">Portal login</Link>
          </div>
        </div>
      </section>
      <div className="hm-float">
        <button type="button" className="enq" style={{ border: 0, cursor: "pointer", borderRadius: 999, padding: "11px 18px", fontWeight: 600, fontSize: 14, boxShadow: "0 6px 20px rgba(0,0,0,.25)" }} onClick={() => goEnquiry()}>Apply / Enquire</button>
        {telHref() && <a className="call" href={telHref()}>Call us</a>}
      </div>
    </PublicLayout>
  );
};

export default Home;
