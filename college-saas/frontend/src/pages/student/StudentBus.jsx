import React, { useCallback, useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import BusMap from "../../components/BusMap";
import api, { apiErrorMessage } from "../../services/api";

const ago = (iso, now) => {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s} seconds ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return new Date(iso).toLocaleString();
};

const StudentBus = () => {
  const [data, setData] = useState(undefined); // undefined = loading, null = no bus
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      const res = await api.get("/transport/mine/location");
      setData(res.data.data);
      setError("");
      setNow(Date.now());
    } catch (e) { setError(apiErrorMessage(e)); setData((d) => (d === undefined ? null : d)); }
  }, []);

  // refresh every 10 s, but only while the tab is visible (saves battery and data)
  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 10000);
    const onVis = () => { if (!document.hidden) load(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [load]);

  if (data === undefined) return <DashboardLayout title="My Bus"><div className="loading-state"><span className="spinner" /></div></DashboardLayout>;

  return (
    <DashboardLayout title="My Bus">
      <div className="page-header"><div><h2>My Bus</h2><p>See where your college bus is right now.</p></div></div>
      {error && <div className="form-error">{error}</div>}

      {!data ? (
        <div className="card card-pad">No bus has been assigned to you yet. Please contact the college transport office.</div>
      ) : (
        <>
          <div className="card card-pad" style={{ marginBottom: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <div>
                <h3 style={{ margin: 0 }}>Bus {data.bus.busNumber}</h3>
                <div style={{ opacity: 0.8 }}>{data.bus.routeName}{data.stop ? ` · Your stop: ${data.stop}` : ""}</div>
              </div>
              <span style={{ alignSelf: "flex-start", padding: "4px 12px", borderRadius: 999, fontWeight: 600, fontSize: 13,
                background: data.live ? "rgba(22,163,74,.14)" : "rgba(107,114,128,.15)", color: data.live ? "#15803d" : "#4b5563" }}>
                {data.live ? "● Live now" : data.tripActive ? "Waiting for signal" : "Not running"}
              </span>
            </div>
          </div>

          {data.location && data.live ? (
            <div className="card card-pad" style={{ marginBottom: 16 }}>
              <BusMap lat={data.location.lat} lng={data.location.lng} />
              <div style={{ fontSize: 13, opacity: 0.75, marginTop: 8 }}>
                Updated {ago(data.location.at, now)}
                {data.location.speed != null && data.location.speed > 0.5 ? ` · ${Math.round(data.location.speed * 3.6)} km/h` : ""}
                . Updates every few seconds while this page is open.
              </div>
            </div>
          ) : (
            <div className="card card-pad" style={{ marginBottom: 16 }}>
              <strong>The bus is not sharing its location right now.</strong>
              <p style={{ margin: "6px 0 0", opacity: 0.8 }}>
                {data.location ? `Last seen ${ago(data.location.at, now)}. ` : ""}Live tracking appears here when the driver starts the trip.
              </p>
            </div>
          )}

          {(data.bus.stops || []).length > 0 && (
            <div className="card card-pad">
              <h3 style={{ marginTop: 0 }}>Route &amp; timings</h3>
              <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.9 }}>
                {data.bus.stops.map((s) => (
                  <li key={s.name} style={s.name === data.stop ? { fontWeight: 700 } : undefined}>{s.name}{s.time ? ` - ${s.time}` : ""}{s.name === data.stop ? "  (your stop)" : ""}</li>
                ))}
              </ol>
            </div>
          )}
        </>
      )}
    </DashboardLayout>
  );
};

export default StudentBus;
