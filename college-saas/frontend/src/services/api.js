import axios from "axios";
import { getTenantRef } from "../utils/tenant";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const api = axios.create({
  baseURL: API_URL,
});

api.interceptors.request.use((config) => {
  // Tell the API which college this is. (For logged-in calls the server trusts
  // the tenant inside the signed token and only checks this header agrees.)
  const { slug, host } = getTenantRef();
  if (slug) config.headers["X-Tenant"] = slug;
  else if (host) config.headers["X-Tenant-Host"] = host;
  const token = localStorage.getItem("cp_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // A session that belongs to another college: drop it and sign in again.
    if (error.response?.data?.code === "TENANT_MISMATCH") {
      localStorage.removeItem("cp_token");
      localStorage.removeItem("cp_user");
      window.location.href = "/login";
    }
    if (error.response && error.response.status === 401) {
      localStorage.removeItem("cp_token");
      localStorage.removeItem("cp_user");
      if (!window.location.pathname.startsWith("/login")) {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

// Helper to pull a friendly message out of an API error
export const apiErrorMessage = (err) => {
  if (err?.response?.data?.message) return err.response.data.message;
  if (err?.code === "ERR_NETWORK" || (err?.request && !err?.response)) {
    return "Cannot reach the ERP API. Check that your device is online and that VITE_API_URL points to your running Render API.";
  }
  return err?.message || "Something went wrong. Please try again.";
};

// Receipts need the login header, so a plain <a href> can't open them. Fetch the
// PDF and show it in a new tab - the browser's PDF viewer has Print and Download.
export const openReceipt = async (paymentId) => {
  const win = window.open("", "_blank"); // opened right away so popup blockers allow it
  try {
    const res = await api.get(`/fees/payments/${paymentId}/receipt`, { responseType: "blob" });
    const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
    if (win) win.location.href = url;
    else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
  } catch (err) {
    if (win) win.close();
    throw err;
  }
};

export default api;
