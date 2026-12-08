import axios from "axios";

// Separate client + token for the SaaS operator back-office. It never sends a
// college token or tenant header.
const platformApi = axios.create({ baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api" });
platformApi.interceptors.request.use((config) => {
  const t = localStorage.getItem("cp_platform_token");
  if (t) config.headers.Authorization = `Bearer ${t}`;
  return config;
});
export default platformApi;
