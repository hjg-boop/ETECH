import React, { useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../services/api";
import { useToast } from "../../context/ToastContext";

const StudentProfile = () => {
  const [profile, setProfile] = useState(null);
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const { showToast } = useToast();

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get("/students/me");
      setProfile(res.data.data);
      setPhone(res.data.data.user?.phone || "");
    } catch (err) {
      showToast(apiErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const uploadPhoto = async (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { showToast("Please choose an image file", "error"); return; }
    setPhotoBusy(true);
    try {
      const fd = new FormData();
      fd.append("photo", file);
      const res = await api.post("/auth/photo", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setProfile((p) => ({ ...p, user: { ...p.user, photo: res.data.data } }));
      showToast("Photo updated. It will appear on your ID card.", "success");
    } catch (err) {
      showToast(apiErrorMessage(err), "error");
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put(`/students/${profile._id}`, { phone });
      showToast("Profile updated", "success");
      load();
    } catch (err) {
      showToast(apiErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout title="Profile">
        <div className="loading-state">
          <span className="spinner" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="Profile">
      <div className="page-header">
        <div>
          <h2>My profile</h2>
          <p>Update your photo and contact details here. Academic details are managed by admin.</p>
        </div>
      </div>

      <div className="card card-pad" style={{ maxWidth: 560 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 20, flexWrap: "wrap" }}>
          {profile.user?.photo?.url ? (
            <img src={profile.user.photo.url} alt="Your profile" style={{ width: 96, height: 96, borderRadius: "50%", objectFit: "cover", border: "2px solid var(--paper-line)" }} />
          ) : (
            <div aria-hidden="true" style={{ width: 96, height: 96, borderRadius: "50%", background: "var(--ink)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 36, fontWeight: 700 }}>
              {(profile.user?.name || "?").trim()[0]?.toUpperCase()}
            </div>
          )}
          <div>
            <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer", margin: 0 }}>
              {photoBusy ? "Uploading..." : profile.user?.photo?.url ? "Change photo" : "Add your photo"}
              <input type="file" accept="image/*" hidden disabled={photoBusy} onChange={(e) => { uploadPhoto(e.target.files[0]); e.target.value = ""; }} />
            </label>
            <div style={{ fontSize: 12.5, opacity: 0.7, marginTop: 6 }}>A clear passport-style photo works best. It is used on your ID card.</div>
          </div>
        </div>
        <div className="form-grid">
          <div className="field">
            <label>Name</label>
            <input value={profile.user?.name || ""} disabled />
          </div>
          <div className="field">
            <label>Roll number</label>
            <input value={profile.rollNumber} disabled />
          </div>
          <div className="field">
            <label>Email</label>
            <input value={profile.user?.email || ""} disabled />
          </div>
          <div className="field">
            <label>Branch</label>
            <input value={profile.branch?.name || ""} disabled />
          </div>
          <div className="field">
            <label>Year</label>
            <input value={profile.year} disabled />
          </div>
          <div className="field">
            <label>Semester</label>
            <input value={profile.semester} disabled />
          </div>
          <div className="field">
            <label>Section</label>
            <input value={profile.section} disabled />
          </div>
        </div>

        <form onSubmit={handleSave}>
          <div className="field" style={{ maxWidth: 260 }}>
            <label>Phone number</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Your phone number" />
          </div>
          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save changes"}
          </button>
        </form>
      </div>
    </DashboardLayout>
  );
};

export default StudentProfile;
