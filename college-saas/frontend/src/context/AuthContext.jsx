import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import api, { apiErrorMessage } from "../services/api";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const bootstrap = async () => {
      const token = localStorage.getItem("cp_user");
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await api.get("/auth/me");
        setUser(res.data.data.user);
        setProfile(res.data.data.profile);
      } catch {
        localStorage.removeItem("cp_token");
        localStorage.removeItem("cp_user");
      } finally {
        setLoading(false);
      }
    };
    bootstrap();
  }, []);

  const login = async (identifier, password) => {
    try {
      const res = await api.post("/auth/login", { identifier, password });
      if (res.data.data.mfaRequired) return {mfa:res.data.data};
      const { user: loggedInUser, profile: loggedInProfile } = res.data.data;
      localStorage.setItem("cp_user", JSON.stringify(loggedInUser));
      setUser(loggedInUser);
      setProfile(loggedInProfile);
      return { success: true, user: loggedInUser };
    } catch (err) {
      return { success: false, message: apiErrorMessage(err) };
    }
  };

  const loginWithGoogle = useCallback(async (credential) => {
    try {
      const res = await api.post("/auth/google", { credential });
      if (res.data.data.mfaRequired) return {mfa:res.data.data};
      const { user: loggedInUser, profile: loggedInProfile } = res.data.data;
      localStorage.setItem("cp_user", JSON.stringify(loggedInUser));
      setUser(loggedInUser);
      setProfile(loggedInProfile);
      return { success: true, user: loggedInUser };
    } catch (err) {
      return { success: false, message: apiErrorMessage(err) };
    }
  }, []);

  // Re-read the logged-in user (e.g. after confirming an email address in another tab).
  const refreshUser = useCallback(async () => {
    const res = await api.get("/auth/me");
    setUser(res.data.data.user);
    setProfile(res.data.data.profile);
    return res.data.data.user;
  }, []);

  // Eligibility can change while another staff member edits the record.
  useEffect(() => {
    if (user?.role !== "student") return;
    const refresh = () => { if (!document.hidden) refreshUser().catch(() => {}); };
    window.addEventListener("focus",refresh);
    const timer=setInterval(refresh,60000);
    return () => { window.removeEventListener("focus",refresh);clearInterval(timer); };
  }, [user?.role, refreshUser]);

  const completeMfa = ({user:verifiedUser,profile:verifiedProfile}) => {
    localStorage.setItem("cp_user",JSON.stringify(verifiedUser));
    setUser(verifiedUser);setProfile(verifiedProfile||null);
  };
  const logout = async () => {
    await api.post("/auth/logout");
    localStorage.removeItem("cp_token");
    localStorage.removeItem("cp_user");
    setUser(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider value={{ user, profile, setProfile, loading, login, loginWithGoogle, completeMfa, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
