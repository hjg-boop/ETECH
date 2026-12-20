import {configureBrowserSession} from "./browserSession";
import axios from "axios";

// Separate client + token for the SaaS operator back-office. It never sends a
// college token or tenant header.
const platformApi = axios.create({ baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api" });
configureBrowserSession(platformApi);
let refresh;
platformApi.interceptors.response.use(response => {
  const expiry = response.data?.data?.expiresAt;
  if (expiry) sessionStorage.setItem("platformExpiresAt", String(expiry));
  return response;
});
platformApi.interceptors.request.use(async config => {
  const expiry = Number(sessionStorage.getItem("platformExpiresAt"));
  if (sessionStorage.getItem("platformSignedIn") && expiry && expiry-Date.now()<300000 &&
      !["/platform/refresh","/platform/logout","/platform/login","/platform/mfa/verify","/platform/mfa/setup"].includes(config.url)) {
    refresh ||= platformApi.post("/platform/refresh").finally(()=>{refresh=null;});
    await refresh;
  }
  return config;
});
export default platformApi;
