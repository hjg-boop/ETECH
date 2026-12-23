import api from "../../services/api";
import React, { useEffect, useState } from "react";

// Always visible while a platform admin is inside a college as support. Ends the session on exit or expiry.
const SupportModeBanner = () => {
  const raw = localStorage.getItem("cp_support");
  const info = raw ? JSON.parse(raw) : null;
  const [left, setLeft] = useState(info ? Math.max(0, Math.round((info.exp - Date.now()) / 60000)) : 0);

  const exit = async () => {
    await api.post("/auth/logout");
    ["cp_token", "cp_user", "cp_support"].forEach((k) => localStorage.removeItem(k));
    window.location.href = "/login";
  };
  useEffect(() => {
    if (!info) return undefined;
    const t = setInterval(() => {
      const mins = Math.round((info.exp - Date.now()) / 60000);
      if (mins <= 0) exit(); else setLeft(mins);
    }, 15000);
    return () => clearInterval(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!info) return null;
  return (
    <div role="status" style={{ position: "sticky", top: 0, zIndex: 60, background: "#b45309", color: "#fff", padding: "8px 14px", fontSize: 14, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
      <strong>Support mode</strong>
      <span>You are viewing this college as its admin ({info.by}). {left} min left. Some actions (passwords, billing, messaging, data export) are disabled.</span>
      <button className="btn btn-sm" style={{ marginLeft: "auto", background: "#fff", color: "#b45309" }} onClick={exit}>Exit support mode</button>
    </div>
  );
};

export default SupportModeBanner;
