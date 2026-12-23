import React, { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api, { apiErrorMessage } from "../../../services/api";

const VerifyEmail = () => {
  const { token } = useParams();
  const [state, setState] = useState({ loading: true, ok: false, message: "" });
  const once = useRef(false);

  useEffect(() => {
    if (once.current) return; // StrictMode runs effects twice in dev; the token is single-use
    once.current = true;
    api.post("/auth/verify-email", { token })
      .then((r) => setState({ loading: false, ok: true, message: r.data.message }))
      .catch((e) => setState({ loading: false, ok: false, message: apiErrorMessage(e) }));
  }, [token]);

  return (
    <div className="loading-state" style={{ flexDirection: "column", gap: 10, textAlign: "center", padding: 24 }}>
      {state.loading ? <span className="spinner" /> : (
        <>
          <h2 style={{ margin: 0 }}>{state.ok ? "Email confirmed" : "Could not confirm"}</h2>
          <p style={{ margin: 0, maxWidth: 420 }}>{state.message}</p>
          <Link className="btn btn-primary" to="/login">Go to login</Link>
        </>
      )}
    </div>
  );
};

export default VerifyEmail;
