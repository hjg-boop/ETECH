import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import api from "../services/api";
import { getTenantRef, rootDomain } from "../utils/tenant";
import { applyTenantToSite } from "../config/siteConfig";

const TenantContext = createContext(null);
const LEGACY_TENANT = (import.meta.env.VITE_DEFAULT_TENANT || "").toLowerCase();

export const TenantProvider = ({ children }) => {
  const ref = getTenantRef();
  const [state, setState] = useState({ loading: !ref.isMarketing, tenant: null, error: null });

  const load = useCallback(async () => {
    try {
      const res = await api.get("/tenants/current");
      const tenant = res.data.data;
      // SITE must be updated BEFORE children render (children read it at render time)
      applyTenantToSite(tenant, LEGACY_TENANT);
      document.title = tenant.name;
      const theme = document.querySelector('meta[name="theme-color"]');
      if (theme && tenant.site?.primaryColor) theme.setAttribute("content", tenant.site.primaryColor);
      setState({ loading: false, tenant, error: null });
    } catch (err) {
      const missingRoute=err.response?.data?.code==="ROUTE_NOT_FOUND" || err.response?.data?.message?.startsWith("This feature is unavailable");
      const notFound = err.response?.status === 404 && !missingRoute;
      setState({ loading: false, tenant: null, error: missingRoute ? "api-mismatch" : notFound ? "notfound" : "unreachable" });
    }
  }, []);

  useEffect(() => {
    if (!ref.isMarketing) load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (state.loading) return <div className="loading-state"><span className="spinner" /></div>;

  if (state.error) {
    return (
      <div className="loading-state" style={{ flexDirection: "column", gap: 8, textAlign: "center", padding: 24 }}>
        <h2 style={{ margin: 0 }}>{state.error === "notfound" ? "College not found" : state.error === "api-mismatch" ? "Portal update required" : "Can't reach the server"}</h2>
        <p style={{ margin: 0, color: "var(--muted, #667)" }}>
          {state.error === "notfound" ? "Check the address you were given by your college." : state.error === "api-mismatch" ? "The college API is unavailable. Ask the administrator to deploy the matching backend and frontend." : "Please check your connection and try again."}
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
