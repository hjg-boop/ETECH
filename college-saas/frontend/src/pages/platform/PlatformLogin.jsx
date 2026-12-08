import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import platformApi from "../../services/platformApi";

const PlatformLogin = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const res = await platformApi.post("/platform/login", { email, password });
      localStorage.setItem("cp_platform_token", res.data.data.token);
      navigate("/platform/dashboard");
    } catch (err) { setError(err.response?.data?.message || "Login failed"); }
  };

  return (
    <div className="loading-state" style={{ padding: 16 }}>
      <form onSubmit={submit} className="card" style={{ padding: 24, width: "100%", maxWidth: 380 }}>
        <h2 style={{ marginTop: 0 }}>Platform console</h2>
        <div className="field"><label>Email</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
        <div className="field"><label>Password</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
        {error && <div className="form-error">{error}</div>}
        <button className="btn btn-primary" type="submit">Sign in</button>
      </form>
    </div>
  );
};

export default PlatformLogin;
