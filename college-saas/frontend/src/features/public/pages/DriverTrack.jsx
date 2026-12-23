import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import api, { apiErrorMessage } from "../../../services/api";

// Opened by the DRIVER on his phone via the secret link the college admin gave him. No login.
// It shares the phone's GPS position every ~10 seconds while the trip is running.
const SEND_EVERY_MS = 10000;

const DriverTrack = () => {
  const { token } = useParams();
  const [bus, setBus] = useState(null);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [lastSent, setLastSent] = useState(null);
  const watchId = useRef(null);
  const latest = useRef(null);
  const timer = useRef(null);
  const wake = useRef(null);
  const headers = { headers: { "X-Driver-Key": token } };

  useEffect(() => {
    api.get("/transport/driver/me", headers)
      .then((r) => { setBus(r.data.data); setRunning(false); })
      .catch((e) => setError(apiErrorMessage(e)));
    return () => stopWatching(); // eslint-disable-line react-hooks/exhaustive-deps
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = useCallback(async () => {
    const p = latest.current;
    if (!p) return;
    try {
      await api.post("/transport/driver/ping", { lat: p.latitude, lng: p.longitude, speed: p.speed ?? undefined, heading: p.heading ?? undefined, accuracy: p.accuracy }, headers);
      setLastSent(new Date());
      setError("");
    } catch (e) { setError(apiErrorMessage(e)); }
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const stopWatching = () => {
    if (watchId.current != null) navigator.geolocation?.clearWatch(watchId.current);
    watchId.current = null;
    clearInterval(timer.current);
    wake.current?.release?.().catch(() => {});
    wake.current = null;
    latest.current = null;
  };

  const start = async () => {
    setError("");
    if (!navigator.geolocation) { setError("This phone/browser cannot share location."); return; }
    try {
      await api.post("/transport/driver/start", {}, headers);
      watchId.current = navigator.geolocation.watchPosition(
        (pos) => { latest.current = pos.coords; setStatus("GPS signal OK"); },
        (err) => setError(err.code === 1 ? "Location permission was denied. Allow location for this page and try again." : "Cannot get GPS signal. Move to an open area."),
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
      );
      timer.current = setInterval(send, SEND_EVERY_MS);
      try { wake.current = await navigator.wakeLock?.request("screen"); } catch { /* optional: keeps the screen on */ }
      setRunning(true);
    } catch (e) { setError(apiErrorMessage(e)); }
  };

  const stop = async () => {
    stopWatching();
    setRunning(false);
    setStatus("");
    try { await api.post("/transport/driver/stop", {}, headers); } catch (e) { setError(apiErrorMessage(e)); }
  };

  // The screen lock releases on tab switch; take it again when the driver returns.
  useEffect(() => {
    const onVis = async () => { if (running && !document.hidden) { try { wake.current = await navigator.wakeLock?.request("screen"); } catch { /* ignore */ } } };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [running]);

  return (
    <div style={{ maxWidth: 440, margin: "0 auto", padding: 20, textAlign: "center" }}>
      <h2 style={{ marginBottom: 4 }}>Driver tracking</h2>
      {bus ? (
        <>
          <p style={{ margin: "0 0 18px", opacity: 0.8 }}>Bus <strong>{bus.busNumber}</strong> · {bus.routeName}{bus.driverName ? ` · ${bus.driverName}` : ""}</p>
          <button onClick={running ? stop : start} style={{ width: "100%", padding: "22px 0", fontSize: 22, fontWeight: 700, border: 0, borderRadius: 16, color: "#fff", cursor: "pointer", background: running ? "#dc2626" : "#16a34a" }}>
            {running ? "Stop trip" : "Start trip"}
          </button>
          {running && (
            <div role="status" style={{ marginTop: 16, fontSize: 15 }}>
              <div>● Sharing live location with students</div>
              <div style={{ opacity: 0.7, marginTop: 4 }}>{status}{lastSent ? ` · last sent ${lastSent.toLocaleTimeString()}` : " · connecting..."}</div>
              <p style={{ fontSize: 13, opacity: 0.75, marginTop: 14 }}>Keep this page open and the screen on while driving. If you switch to another app or lock the phone, location sharing may pause. Tap <strong>Stop trip</strong> when you finish.</p>
            </div>
          )}
        </>
      ) : !error ? <div className="loading-state"><span className="spinner" /></div> : null}
      {error && <p role="alert" style={{ color: "#b91c1c", marginTop: 16 }}>{error}</p>}
    </div>
  );
};

export default DriverTrack;
