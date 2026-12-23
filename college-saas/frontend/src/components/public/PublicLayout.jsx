import React from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "./PublicNavbar";
import NewsTicker from "./NewsTicker";
import { SITE } from "../../config/siteConfig";

// Shared chrome for every public page: navbar on top, footer at the bottom.
const PublicLayout = ({ children }) => (
  <div className="campus-public" style={{
    "--campus-public-primary": SITE.primaryColor || undefined,
    "--campus-public-accent": SITE.accentColor || undefined,
    "--campus-public-accent-hover": SITE.accentColor ? `color-mix(in srgb, ${SITE.accentColor} 83%, black)` : undefined,
    minHeight: "100vh", display: "flex", flexDirection: "column" }}>
    <PublicNavbar />
    <NewsTicker />
    <main style={{ flex: 1 }}>{children}</main>
    <footer style={{ background: "var(--ink)", color: "rgba(255,255,255,0.7)", padding: "32px 0" }}>
      <div className="container" style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 18 }}>
        <div>
          <div style={{ color: "#fff", fontWeight: 600, marginBottom: 6 }}>{SITE.collegeName}</div>
          <div style={{ fontSize: 13.5, maxWidth: 360 }}>{SITE.address}</div>
        </div>
        <div style={{ fontSize: 13.5, display: "flex", flexDirection: "column", gap: 6 }}>
          <Link to="/" style={{ color: "inherit" }}>Home</Link>
          <Link to="/academics" style={{ color: "inherit" }}>Academics</Link>
          <Link to="/placements" style={{ color: "inherit" }}>Placements</Link>
          <Link to="/campus-life" style={{ color: "inherit" }}>Campus Life</Link>
          <Link to="/achievements" style={{ color: "inherit" }}>Achievements</Link>
          <Link to="/about" style={{ color: "inherit" }}>About</Link>
          <Link to="/fee-details" style={{ color: "inherit" }}>Fee Details</Link>
          <Link to="/login" style={{ color: "inherit" }}>Portal Login</Link>
        </div>
        <div style={{ fontSize: 13.5 }}>
          <div>{SITE.contactEmail}</div>
          <div>{SITE.contactPhone}</div>
          {Object.entries(SITE.social || {}).filter(([, u]) => u).length > 0 && (
            <div style={{ marginTop: 8, display: "flex", gap: 12, flexWrap: "wrap" }}>
              {Object.entries(SITE.social).filter(([, u]) => u).map(([k, u]) => (
                <a key={k} href={u} target="_blank" rel="noopener noreferrer" style={{ color: "inherit", textTransform: "capitalize" }}>{k}</a>
              ))}
            </div>
          )}
          <div style={{ marginTop: 10, opacity: 0.7 }}>&copy; {new Date().getFullYear()} {SITE.collegeName}</div>
        </div>
      </div>
    </footer>
  </div>
);

export default PublicLayout;
