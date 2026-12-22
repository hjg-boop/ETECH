import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import api from "../services/api";
import {HEALTH_RETRY_DELAYS} from "../services/apiHealth";
import { getTenantRef, rootDomain } from "../utils/tenant";
import { applyTenantToSite } from "../config/siteConfig";

const TenantContext = createContext(null);
const LEGACY_TENANT = (import.meta.env.VITE_DEFAULT_TENANT || "").toLowerCase();

export const TenantProvider = ({ children }) => {
  const ref = getTenantRef();
  const [state, setState] = useState({ loading: !ref.isMarketing, tenant: null, error: null });

  const loadingRequest = useRef(null);
  const retryCount = useRef(0);
  const load = useCallback(() => {
    if (loadingRequest.current) return loadingRequest.current;
    loadingRequest.current = (async () => {
      try {
        const res = await api.get("/tenants/current", {timeout: 12000});
        const tenant = res.data.data;
        // SITE must be updated BEFORE children render (children read it at render time)
        applyTenantToSite(tenant, LEGACY_TENANT);
        document.title = tenant.name;
        const theme = document.querySelector('meta[name="theme-color"]');
        if (theme && tenant.site?.primaryColor) theme.setAttribute("content", tenant.site.primaryColor);
        retryCount.current = 0;
        setState({ loading: false, tenant, error: null });
      } catch (err) {
        const missingRoute=err.response?.data?.code==="ROUTE_NOT_FOUND" || err.response?.data?.message?.startsWith("This feature is unavailable");
        const status = err.response?.status;
        const notFound = status === 404 && !missingRoute;
        const transient = !status || status === 408 || status === 429 || status >= 500;
        setState({ loading: false, tenant: null, error: missingRoute ? "api-mismatch" : notFound ? "notfound" : transient ? "unreachable" : "unavailable" });
      } finally { loadingRequest.current = null; }
    })();
    return loadingRequest.current;
  }, []);

  useEffect(() => {
    if (!ref.isMarketing) load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (state.error !== "unreachable") return undefined;
    const delay = HEALTH_RETRY_DELAYS[Math.min(retryCount.current++, HEALTH_RETRY_DELAYS.length - 1)];
    const retry = () => { clearTimeout(timer); void load(); };
    const timer = setTimeout(retry, delay);
    window.addEventListener("online", retry);
    return () => { clearTimeout(timer); window.removeEventListener("online", retry); };
  }, [state, load]);

  if (state.error === "unreachable") return (
    <div className="api-health-screen" role="status" aria-live="polite">
      <div className="api-health-banner api-health-blocked">
        <span className="api-health-spinner" aria-hidden="true" />
        <h2>Connecting to your college</h2>
        <p>We will retry automatically and open your portal when the college is available.</p>
        <button type="button" onClick={() => void load()}>Retry now</button>
      </div>
    </div>
  );

  if (state.loading) return <div className="loading-state"><span className="spinner" /></div>;

  if (state.error) {
    return (
      <div className="loading-state" style={{ flexDirection: "column", gap: 8, textAlign: "center", padding: 24 }}>
        <h2 style={{ margin: 0 }}>{state.error === "notfound" ? "College not found" : state.error === "api-mismatch" ? "Portal update required" : "College unavailable"}</h2>
        <p style={{ margin: 0, color: "var(--muted, #667)" }}>
          {state.error === "notfound" ? "Check the address you were given by your college." : state.error === "api-mismatch" ? "The college API is unavailable. Ask the administrator to deploy the matching backend and frontend." : "Ask your college administrator to check the portal configuration."}
        </p>
        {state.error === "notfound" && !rootDomain && (
          <div style={{ marginTop: 12 }}>
            <p style={{ fontSize: 13, opacity: 0.7, margin: "0 0 8px" }}>
              This browser remembers a college{ref.slug ? ` ("${ref.slug}")` : ""} that does not exist on this server.
            </p>
            <button
              className="btn btn-primary"
              onClick={() => {
                ["cp_tenant", "cp_token", "cp_user"].forEach((k) => localStorage.removeItem(k));
                window.location.href = "/";
              }}
            >
              Forget it and go to the main site
            </button>
          </div>
        )}
      </div>
    );
  }

  const features = state.tenant?.features || [];
  const value = {
    isMarketing: ref.isMarketing,
    tenant: state.tenant,
    accessLevel: state.tenant?.accessLevel || "full",
    hasFeature: (f) => features.includes(f),
    refresh: load,
  };
  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
};

export const useTenant = () => useContext(TenantContext);
