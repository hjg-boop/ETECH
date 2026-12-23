import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import ApiHealthGate from "./components/ui/ApiHealthBanner.jsx";
import { InstallPortalProvider } from "./components/public/InstallPortal.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { TenantProvider } from "./context/TenantContext.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";
import "./index.css";
import "./styles/table-actions.css";
import "./styles/dark.css";
import "./styles/premium-workspace.css";

// Installable app shell (production only; see public/sw.js for exactly what it caches).
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <ApiHealthGate>
      <ToastProvider>
        <TenantProvider>
          <AuthProvider>
            <InstallPortalProvider><App /></InstallPortalProvider>
          </AuthProvider>
        </TenantProvider>
      </ToastProvider>
      </ApiHealthGate>
    </BrowserRouter>
  </React.StrictMode>
);
