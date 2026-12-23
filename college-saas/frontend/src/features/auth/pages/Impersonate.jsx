import api from "../../../services/api";
import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

// Landing page for "Open as admin" from the platform console. The one-time token is in the URL fragment
// (never sent to any server). We store it, mark the session as support mode, and go to the dashboard.
const Impersonate = () => {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const once = useRef(false);

  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const token = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token");
    if (!token || token.split(".").length !== 3) { setError("This support link is not valid."); return; }
    (async()=>{try {
      const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      window.history.replaceState(null,"",window.location.pathname);
      await api.post("/auth/support-session",{ticket:token});
      localStorage.setItem("cp_user", "{}");
      localStorage.setItem("cp_support", JSON.stringify({ by: payload.imp || "support", exp: payload.exp * 1000 }));
    } catch { setError("This support link is not valid."); return; }
    window.history.replaceState(null, "", window.location.pathname); // drop the token from the address bar
    window.location.replace("/admin"); // full reload so the app starts with the new session
    })();
  }, [navigate]);

  return <div className="loading-state" style={{ flexDirection: "column", gap: 8 }}>{error ? <p role="alert">{error}</p> : <><span className="spinner" /><p>Opening support session...</p></>}</div>;
};

export default Impersonate;
