import React, { useState } from "react";

export default function MfaVerification({client, base, challenge, setupRequired, onComplete}) {
  const [secret,setSecret]=useState(null), [code,setCode]=useState(""), [error,setError]=useState(""), [busy,setBusy]=useState(false);
  const setup=async()=>{
    setBusy(true);setError("");
    try {const r=await client.post(base+"/mfa/setup",{challenge});setSecret(r.data.data.secret);}
    catch(e){setError(e.response?.data?.message||"Setup failed");} finally{setBusy(false);}
  };
  const verify=async e=>{
    e.preventDefault();setBusy(true);setError("");
    try {const r=await client.post(base+"/mfa/verify",{challenge,code});onComplete(r.data.data);}
    catch(err){setError(err.response?.data?.message||"Verification failed");} finally{setBusy(false);}
  };
  return <form className="card" onSubmit={verify}>
    <h2>Authenticator verification</h2>
    {setupRequired && !secret && <button className="btn btn-primary" type="button" disabled={busy} onClick={setup}>Set up authenticator</button>}
    {secret && <p>Add this key to your authenticator app <strong style={{overflowWrap:"anywhere"}}>{secret}</strong></p>}
    {(!setupRequired||secret) && <><label>Authenticator or recovery code<input value={code} onChange={e=>setCode(e.target.value)} autoComplete="one-time-code" required /></label>
      <button className="btn btn-primary" disabled={busy}>Verify</button></>}
    {error&&<p role="alert">{error}</p>}
  </form>;
}
