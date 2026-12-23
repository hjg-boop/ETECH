import React from "react";
import { Link } from "react-router-dom";
import PublicLayout from "../../../components/public/PublicLayout";
import { SITE } from "../../../config/siteConfig";
import "../../../styles/public-home.css";

const TITLES = { about: "About", academics: "Academics", placements: "Placements", "campus-life": "Campus Life", achievements: "Achievements" };

// An inner page whose content the college's admin edits (Website & Branding > Pages).
const CustomPage = ({ slug }) => {
  const page = SITE.pages?.[slug];
  if (!page) {
    return (
      <PublicLayout>
        <section className="pg-hero"><div className="container"><h1>{TITLES[slug] || "Page"}</h1></div></section>
        <div className="container pg-empty"><p>This page is being prepared. Please check back soon.</p><Link to="/">Back to home</Link></div>
      </PublicLayout>
    );
  }
  return (
    <PublicLayout>
      <section className="pg-hero">
        <div className="container"><h1>{page.title || TITLES[slug]}</h1>{page.intro && <p>{page.intro}</p>}</div>
      </section>
      <div className="container">
        {page.sections.map((s, i) => (
          <section className="pg-section" key={i}>
            <div className={`pg-grid${s.image ? " with-image" : ""}`}>
              {s.image && <div className="pg-img"><img src={s.image} alt={s.heading || ""} loading="lazy" /></div>}
              <div className="pg-text">
                {s.heading && <h2>{s.heading}</h2>}
                {(s.body || "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p, k) => <p key={k}>{p}</p>)}
              </div>
            </div>
          </section>
        ))}
      </div>
    </PublicLayout>
  );
};

export default CustomPage;
