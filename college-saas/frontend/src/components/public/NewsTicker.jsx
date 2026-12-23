import React from "react";
import { SITE } from "../../config/siteConfig";
import "../../styles/public-home.css";

// Scrolling highlights bar under the navbar ("Admissions open for 2026-27", ...). Admin-editable.
const NewsTicker = () => {
  const items = SITE.ticker || [];
  if (!items.length) return null;
  // The list is rendered twice so the -50% marquee loops seamlessly.
  return (
    <div className="hm-ticker" role="region" aria-label="College highlights">
      <div className="container hm-ticker-inner">
        <span className="hm-ticker-tag">Latest</span>
        <div className="hm-ticker-viewport">
          <div className="hm-ticker-track">
            {[...items, ...items].map((t, i) => <span key={i} aria-hidden={i >= items.length}>{t}</span>)}
          </div>
        </div>
      </div>
    </div>
  );
};

export default NewsTicker;
