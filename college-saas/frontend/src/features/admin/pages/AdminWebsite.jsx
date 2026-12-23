import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";
import { useTenant } from "../../../context/TenantContext";

const EMPTY = {
  shortName: "", tagline: "", heroDescription: "", programs: [], primaryColor: "", accentColor: "", ticker: [], slides: [], aboutHeading: "", aboutBody: "",
  patron: { name: "", title: "", message: "", photo: "" }, stats: [], banners: [], recruiters: [], accreditations: [], whyUs: [],
  vision: "", mission: [], pages: {}, social: { website: "", facebook: "", instagram: "", youtube: "", x: "", linkedin: "" },
};
const TABS = ["Branding", "Homepage", "Pages", "Logos & banners", "Contact & social"];
const PAGE_LIST = [["about", "About"], ["academics", "Academics"], ["placements", "Placements"], ["campus-life", "Campus Life"], ["achievements", "Achievements"]];

// ---- small building blocks ---------------------------------------------------------------
const Field = ({ label, hint, children }) => (
  <div className="field" style={{ marginBottom: 14 }}>
    <label>{label}</label>
    {children}
    {hint && <div style={{ fontSize: 12.5, opacity: 0.7, marginTop: 4 }}>{hint}</div>}
  </div>
);

const ImageField = ({ value, onChange, label = "Image" }) => {
  const [busy, setBusy] = useState(false);
  const { showToast } = useToast();
  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await api.post("/settings/site-image", fd, { headers: { "Content-Type": "multipart/form-data" } });
      onChange(res.data.data.url);
    } catch (e) { showToast(apiErrorMessage(e), "error"); } finally { setBusy(false); }
  };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
      {value ? <img src={value} alt="" style={{ height: 56, maxWidth: 120, objectFit: "contain", border: "1px solid var(--paper-line)", borderRadius: 6, background: "#fff" }} /> : <span style={{ opacity: 0.6, fontSize: 13 }}>No {label.toLowerCase()}</span>}
      <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer", margin: 0 }}>
        {busy ? "Uploading..." : value ? "Replace" : "Upload"}
        <input type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files[0])} />
      </label>
      {value && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange("")}>Remove</button>}
    </div>
  );
};

// A list of rows with add / remove / reorder.
const Rows = ({ items, onChange, max, blank, addLabel, render }) => {
  const set = (i, patch) => onChange(items.map((it, k) => (k === i ? { ...it, ...patch } : it)));
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= items.length) return; const c = [...items]; [c[i], c[j]] = [c[j], c[i]]; onChange(c); };
  return (
    <div>
      {items.map((it, i) => (
        <div key={i} className="card card-pad" style={{ marginBottom: 10 }}>
          {render(it, (patch) => set(i, patch))}
          <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
            <button type="button" className="btn btn-ghost btn-sm" disabled={i === 0} onClick={() => move(i, -1)}>Up</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={i === items.length - 1} onClick={() => move(i, 1)}>Down</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(items.filter((_, k) => k !== i))}>Delete</button>
          </div>
        </div>
      ))}
      <button type="button" className="btn btn-secondary btn-sm" disabled={items.length >= max} onClick={() => onChange([...items, blank])}>+ {addLabel} ({items.length}/{max})</button>
    </div>
  );
};

const TextList = ({ items, onChange, max, placeholder, addLabel }) => (
  <div>
    {items.map((t, i) => (
      <div key={i} style={{ display: "flex", gap: 6, marginBottom: 6 }}>
        <input style={{ flex: 1 }} value={t} placeholder={placeholder} onChange={(e) => onChange(items.map((x, k) => (k === i ? e.target.value : x)))} />
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(items.filter((_, k) => k !== i))}>Delete</button>
      </div>
    ))}
    <button type="button" className="btn btn-secondary btn-sm" disabled={items.length >= max} onClick={() => onChange([...items, ""])}>+ {addLabel} ({items.length}/{max})</button>
  </div>
);

const ColorField = ({ value, onChange, fallback }) => (
  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
    <input type="color" value={value || fallback} onChange={(e) => onChange(e.target.value)} style={{ width: 48, height: 36, padding: 0 }} />
    <input value={value} placeholder={fallback} onChange={(e) => onChange(e.target.value)} style={{ width: 120 }} />
    {value && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange("")}>Reset</button>}
  </div>
);

// ---- the page -----------------------------------------------------------------------------
const AdminWebsite = ({ title = "Website & Branding", delegated = false } = {}) => {
  const [tab, setTab] = useState(0);
  const [pageSlug, setPageSlug] = useState("academics");
  const [basics, setBasics] = useState({ collegeName: "", address: "", email: "", phone: "" });
  const [logo, setLogo] = useState("");
  const [f, setF] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const { showToast } = useToast();
  const { refresh } = useTenant();
  const set = (patch) => setF((x) => ({ ...x, ...patch }));

  useEffect(() => {
    Promise.all([api.get("/settings"), api.get("/settings/site")])
      .then(([s, w]) => {
        const st = s.data.data;
        setBasics({ collegeName: st.collegeName || "", address: st.address || "", email: st.email || "", phone: st.phone || "" });
        setLogo(st.logo?.url || "");
        const site = w.data.data || {};
        setF({ ...EMPTY, ...site, patron: { ...EMPTY.patron, ...(site.patron || {}) }, social: { ...EMPTY.social, ...(site.social || {}) } });
      })
      .catch((e) => setLoadError(apiErrorMessage(e)))
      .finally(() => setLoading(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const loadSample = async () => {
    const hasContent = f.slides.length || f.ticker.length || f.aboutBody || f.whyUs.length;
    if (hasContent && !window.confirm("Replace the current homepage text with example content? Your logos, banners and colours stay. Nothing is saved until you click Save.")) return;
    try {
      const res = await api.get("/settings/site-sample");
      const s = res.data.data;
      setF((x) => ({ ...x, ...s, patron: { ...EMPTY.patron, ...(s.patron || {}) }, primaryColor: x.primaryColor, accentColor: x.accentColor,
        shortName: x.shortName, banners: x.banners, recruiters: x.recruiters, accreditations: x.accreditations, social: x.social, isSample: true }));
      showToast("Example content loaded. Edit it, then click Save.", "success");
    } catch (e) { showToast(apiErrorMessage(e), "error"); }
  };

  const uploadLogo = async (file) => {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append("logo", file);
      const res = await api.post("/settings/logo", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setLogo(res.data.data.url);
      await refresh();
      showToast("Logo updated", "success");
    } catch (e) { showToast(apiErrorMessage(e), "error"); }
  };

  const save = async () => {
    setSaving(true);
    try {
      if (!delegated) await api.put("/settings", basics);
      await api.put("/settings/site", f);
      await refresh(); // re-applies branding to the live site immediately
      showToast("Website updated", "success");
    } catch (e) { showToast(apiErrorMessage(e), "error"); } finally { setSaving(false); }
  };

  if (loadError) return <DashboardLayout title={title}><p role="alert">{loadError}</p></DashboardLayout>;
  if (loading) return <DashboardLayout title={title}><div className="loading-state"><span className="spinner" /></div></DashboardLayout>;

  return (
    <DashboardLayout title={title}>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div><h2>Website &amp; Branding</h2><p>Everything visitors see on your public site. Changes go live when you save.</p></div>
        <div style={{ display: "flex", gap: 8 }}>
          <a className="btn btn-secondary" href="/" target="_blank" rel="noopener noreferrer">View site</a>
          <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "Saving..." : "Save changes"}</button>
        </div>
      </div>

      {f.isSample && (
        <div role="note" style={{ padding: "10px 14px", marginBottom: 14, borderRadius: 10, fontSize: 14, background: "rgba(245,158,11,.12)", border: "1px solid rgba(245,158,11,.4)" }}>
          <strong>Your site is showing example content.</strong> Replace the text, numbers and chairman details with your college's real information, upload your own slider photos, then click Save.
        </div>
      )}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16, alignItems: "center" }} role="tablist">
        {TABS.map((t, i) => <button key={t} role="tab" aria-selected={tab === i} className={`btn btn-sm ${tab === i ? "btn-primary" : "btn-secondary"}`} onClick={() => setTab(i)}>{t}</button>)}
        <button type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: "auto" }} onClick={loadSample}>Fill with example content</button>
      </div>

      {tab === 0 && (
        <div className="card card-pad">
          <div className="grid-2">
            {!delegated && <Field label="College name"><input value={basics.collegeName} onChange={(e) => setBasics({ ...basics, collegeName: e.target.value })} /></Field>}
            <Field label="Short name" hint='Shown in the menu bar and dashboard sidebar, e.g. "SSEC".'><input value={f.shortName} maxLength={20} onChange={(e) => set({ shortName: e.target.value })} /></Field>
          </div>
          <Field label="Logo" hint="Shown in the website header and on the login page. A square or wide PNG with a transparent background works best.">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {logo && <img src={logo} alt="" style={{ height: 56, objectFit: "contain" }} />}
              <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer", margin: 0 }}>{logo ? "Replace logo" : "Upload logo"}<input type="file" accept="image/*" hidden onChange={(e) => uploadLogo(e.target.files[0])} /></label>
            </div>
          </Field>
          <Field label="Tagline (small badge on the homepage)" hint='e.g. "Admissions open for 2026-27"'><input value={f.tagline} onChange={(e) => set({ tagline: e.target.value })} maxLength={240} /></Field>
          <Field label="Intro text"><textarea rows={3} value={f.heroDescription} onChange={(e) => set({ heroDescription: e.target.value })} /></Field>
          <div className="grid-2">
            <Field label="Main colour" hint="Header, ticker label and dark sections. Must be dark enough for white text."><ColorField value={f.primaryColor} onChange={(v) => set({ primaryColor: v })} fallback="#102a56" /></Field>
            <Field label="Accent colour" hint="Buttons, highlights and the scrolling ticker bar."><ColorField value={f.accentColor} onChange={(v) => set({ accentColor: v })} fallback="#1769e0" /></Field>
          </div>
          {!delegated && <>
          <Field label="Contact details"><div className="grid-2">
            <input placeholder="Email" value={basics.email} onChange={(e) => setBasics({ ...basics, email: e.target.value })} />
            <input placeholder="Phone" value={basics.phone} onChange={(e) => setBasics({ ...basics, phone: e.target.value })} />
          </div><textarea style={{ marginTop: 8 }} rows={2} placeholder="Address" value={basics.address} onChange={(e) => setBasics({ ...basics, address: e.target.value })} /></Field>
          <p style={{ fontSize: 13, opacity: 0.75 }}>Fee amounts are managed under <Link to="/admin/academic-management">Academic Management</Link> (fee heads); they appear automatically on your public Fee Details page.</p>
          </>}
        </div>
      )}

      {tab === 1 && (
        <>
          <div className="card card-pad" style={{ marginBottom: 16 }}>
            <h3 style={{ marginTop: 0 }}>Highlights bar (scrolling news)</h3>
            <p style={{ fontSize: 13, opacity: 0.75, marginTop: 0 }}>Short announcements shown in a moving bar under the menu on every public page.</p>
            <TextList items={f.ticker} onChange={(v) => set({ ticker: v })} max={20} placeholder="Admissions open for 2026-27" addLabel="Add highlight" />
          </div>
          <div className="card card-pad" style={{ marginBottom: 16 }}>
            <h3 style={{ marginTop: 0 }}>Homepage slider</h3>
            <p style={{ fontSize: 13, opacity: 0.75, marginTop: 0 }}>Wide photos work best (about 1600 x 600). Leave empty to show a simple banner instead.</p>
            <Rows items={f.slides} onChange={(v) => set({ slides: v })} max={8} blank={{ image: "", title: "", caption: "", link: "" }} addLabel="Add slide" render={(s, up) => (
              <>
                <ImageField value={s.image} onChange={(image) => up({ image })} label="slide image" />
                <div className="grid-2" style={{ marginTop: 8 }}>
                  <input placeholder="Title" value={s.title} onChange={(e) => up({ title: e.target.value })} />
                  <input placeholder="Link (optional, https://...)" value={s.link} onChange={(e) => up({ link: e.target.value })} />
                </div>
                <input style={{ marginTop: 8 }} placeholder="Caption" value={s.caption} onChange={(e) => up({ caption: e.target.value })} />
              </>
            )} />
          </div>
          <div className="card card-pad" style={{ marginBottom: 16 }}>
            <h3 style={{ marginTop: 0 }}>About &amp; chief patron</h3>
            <Field label="Heading"><input value={f.aboutHeading} onChange={(e) => set({ aboutHeading: e.target.value })} placeholder="About our college" /></Field>
            <Field label="About text" hint="Leave a blank line between paragraphs."><textarea rows={7} value={f.aboutBody} onChange={(e) => set({ aboutBody: e.target.value })} /></Field>
            <Field label="Patron / chairman photo"><ImageField value={f.patron.photo} onChange={(photo) => set({ patron: { ...f.patron, photo } })} label="photo" /></Field>
            <div className="grid-2">
              <input placeholder="Name" value={f.patron.name} onChange={(e) => set({ patron: { ...f.patron, name: e.target.value } })} />
              <input placeholder="Title (e.g. Chairman)" value={f.patron.title} onChange={(e) => set({ patron: { ...f.patron, title: e.target.value } })} />
            </div>
            <textarea style={{ marginTop: 8 }} rows={3} placeholder="Short message (optional)" value={f.patron.message} onChange={(e) => set({ patron: { ...f.patron, message: e.target.value } })} />
          </div>
          <div className="card card-pad" style={{ marginBottom: 16 }}>
            <h3 style={{ marginTop: 0 }}>Programmes offered</h3>
            <p style={{ fontSize: 13, opacity: 0.75, marginTop: 0 }}>Shown as course cards. They also fill the "course of interest" list on the admission enquiry form.</p>
            <Rows items={f.programs} onChange={(v) => set({ programs: v })} max={12} blank={{ name: "", duration: "", intake: "", description: "" }} addLabel="Add programme" render={(p, up) => (
              <>
                <input placeholder="Programme name (e.g. B.Tech - Computer Science)" value={p.name} onChange={(e) => up({ name: e.target.value })} />
                <div className="grid-2" style={{ marginTop: 8 }}>
                  <input placeholder="Duration (e.g. 4 years)" value={p.duration} onChange={(e) => up({ duration: e.target.value })} />
                  <input placeholder="Intake (e.g. 60 seats)" value={p.intake} onChange={(e) => up({ intake: e.target.value })} />
                </div>
                <textarea style={{ marginTop: 8 }} rows={2} placeholder="Short description" value={p.description} onChange={(e) => up({ description: e.target.value })} />
              </>
            )} />
          </div>
          <div className="card card-pad" style={{ marginBottom: 16 }}>
            <h3 style={{ marginTop: 0 }}>Numbers at a glance</h3>
            <Rows items={f.stats} onChange={(v) => set({ stats: v })} max={4} blank={{ value: "", label: "" }} addLabel="Add number" render={(s, up) => (
              <div className="grid-2"><input placeholder="Value (e.g. 5000+)" value={s.value} onChange={(e) => up({ value: e.target.value })} /><input placeholder="Label (e.g. Students)" value={s.label} onChange={(e) => up({ label: e.target.value })} /></div>
            )} />
          </div>
          <div className="card card-pad" style={{ marginBottom: 16 }}>
            <h3 style={{ marginTop: 0 }}>Why choose us</h3>
            <Rows items={f.whyUs} onChange={(v) => set({ whyUs: v })} max={6} blank={{ title: "", text: "" }} addLabel="Add reason" render={(w, up) => (
              <><input placeholder="Title" value={w.title} onChange={(e) => up({ title: e.target.value })} /><textarea style={{ marginTop: 8 }} rows={2} placeholder="Short description" value={w.text} onChange={(e) => up({ text: e.target.value })} /></>
            )} />
          </div>
          <div className="card card-pad">
            <h3 style={{ marginTop: 0 }}>Vision &amp; mission</h3>
            <Field label="Vision"><textarea rows={3} value={f.vision} onChange={(e) => set({ vision: e.target.value })} /></Field>
            <Field label="Mission points"><TextList items={f.mission} onChange={(v) => set({ mission: v })} max={10} placeholder="Provide quality education..." addLabel="Add point" /></Field>
          </div>
        </>
      )}

      {tab === 2 && (() => {
        const pg = f.pages[pageSlug] || { title: "", intro: "", sections: [] };
        const setPg = (patch) => set({ pages: { ...f.pages, [pageSlug]: { ...pg, ...patch } } });
        return (
          <div className="card card-pad">
            <h3 style={{ marginTop: 0 }}>Inner pages</h3>
            <p style={{ fontSize: 13, opacity: 0.75, marginTop: 0 }}>Each page appears in your website menu once it has content. A page left empty is hidden from the menu.</p>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
              {PAGE_LIST.map(([slug, name]) => <button key={slug} type="button" className={`btn btn-sm ${pageSlug === slug ? "btn-primary" : "btn-secondary"}`} onClick={() => setPageSlug(slug)}>{name}{f.pages[slug] ? " ✓" : ""}</button>)}
            </div>
            <Field label="Page title"><input value={pg.title} maxLength={120} onChange={(e) => setPg({ title: e.target.value })} placeholder={PAGE_LIST.find(([s]) => s === pageSlug)[1]} /></Field>
            <Field label="Short introduction"><textarea rows={2} maxLength={600} value={pg.intro} onChange={(e) => setPg({ intro: e.target.value })} /></Field>
            <strong>Sections</strong>
            <div style={{ marginTop: 8 }}>
              <Rows items={pg.sections} onChange={(v) => setPg({ sections: v })} max={12} blank={{ heading: "", body: "", image: "" }} addLabel="Add section" render={(s, up) => (
                <>
                  <input placeholder="Heading" value={s.heading} maxLength={120} onChange={(e) => up({ heading: e.target.value })} />
                  <textarea style={{ marginTop: 8 }} rows={5} placeholder="Text (leave a blank line between paragraphs)" value={s.body} onChange={(e) => up({ body: e.target.value })} />
                  <div style={{ marginTop: 8 }}><ImageField value={s.image} onChange={(image) => up({ image })} label="section image" /></div>
                </>
              )} />
            </div>
            {pg.sections.length === 0 && !pg.title && !pg.intro ? null : <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => { const { [pageSlug]: _drop, ...rest } = f.pages; set({ pages: rest }); }}>Clear this page</button>}
          </div>
        );
      })()}

      {tab === 3 && (
        <>
          {[
            ["banners", "Events & achievements posters", "Portrait posters shown in a scrolling row.", { image: "", title: "", link: "" }, 12, true],
            ["recruiters", "Our recruiters", "Company logos (square or wide, transparent background).", { logo: "", name: "" }, 30, false],
            ["accreditations", "Rankings & accreditations", "NAAC, AICTE, UGC, university affiliation logos, etc.", { logo: "", name: "" }, 20, false],
          ].map(([key, title, hint, blank, max, isBanner]) => (
            <div className="card card-pad" style={{ marginBottom: 16 }} key={key}>
              <h3 style={{ marginTop: 0 }}>{title}</h3>
              <p style={{ fontSize: 13, opacity: 0.75, marginTop: 0 }}>{hint}</p>
              <Rows items={f[key]} onChange={(v) => set({ [key]: v })} max={max} blank={blank} addLabel="Add" render={(it, up) => (
                <>
                  <ImageField value={isBanner ? it.image : it.logo} onChange={(v) => up(isBanner ? { image: v } : { logo: v })} />
                  <div className="grid-2" style={{ marginTop: 8 }}>
                    <input placeholder={isBanner ? "Title" : "Name"} value={isBanner ? it.title : it.name} onChange={(e) => up(isBanner ? { title: e.target.value } : { name: e.target.value })} />
                    {isBanner && <input placeholder="Link (optional)" value={it.link} onChange={(e) => up({ link: e.target.value })} />}
                  </div>
                </>
              )} />
            </div>
          ))}
        </>
      )}

      {tab === 4 && (
        <div className="card card-pad">
          <h3 style={{ marginTop: 0 }}>Social &amp; web links</h3>
          {["website", "facebook", "instagram", "youtube", "x", "linkedin"].map((k) => (
            <Field label={k === "x" ? "X (Twitter)" : k[0].toUpperCase() + k.slice(1)} key={k}>
              <input placeholder="https://..." value={f.social[k]} onChange={(e) => set({ social: { ...f.social, [k]: e.target.value } })} />
            </Field>
          ))}
        </div>
      )}

      <div style={{ marginTop: 18 }}><button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "Saving..." : "Save changes"}</button></div>
    </DashboardLayout>
  );
};

export default AdminWebsite;
