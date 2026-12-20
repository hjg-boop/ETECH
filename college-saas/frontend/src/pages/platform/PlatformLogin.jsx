import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import MfaVerification from "../../components/MfaVerification";
import platformApi from "../../services/platformApi";

const PlatformLogin = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfa,setMfa]=useState(null);
  const [recovery,setRecovery]=useState(null);
  const [destination,setDestination]=useState("/platform/dashboard");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const res = await platformApi.post("/platform/login", { email, password });
      setMfa(res.data.data);
    } catch (err) { setError(err.response?.data?.message || "Login failed"); }
  };

  if(recovery) return <main className="loading-state"><div className="card"><h2>Save recovery codes</h2>
    <p>Store these codes securely. Each can be used once.</p><pre>{recovery.join("\n")}</pre>
    <button className="btn btn-primary" onClick={()=>navigate(destination)}>Continue</button></div></main>;
  if(mfa) return <main className="loading-state"><MfaVerification client={platformApi} base="/platform" {...mfa} onComplete={data=>{
    sessionStorage.setItem("platformSignedIn","1");
    const dest=data.user?.isPartner?"/platform/partner":"/platform/dashboard";
    setDestination(dest);if(data.recoveryCodes) setRecovery(data.recoveryCodes); else navigate(dest);
  }}/></main>;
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
