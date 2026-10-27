import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type Banner = { _id: string; placement: string; title: string; image: string; link: string; isActive: boolean; sort: number; createdAt: string };
type Form = { _id?: string; title: string; link: string; sort: string; isActive: boolean; file: File | null; preview: string };

// the Party banner in the app is 800 × 268; every banner is shown in that frame
const RATIO = 800 / 268;
const EMPTY: Form = { title: "", link: "", sort: "0", isActive: true, file: null, preview: "" };

/**
 * App banners: the carousel at the top of the app's Party tab. Active banners play in order (lowest number
 * first); a single active banner is shown without sliding. Changes reach the app on its next refresh.
 */
const Banners = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const [rows, setRows] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!canSee("Banner")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(() => {
    setLoading(true);
    apiInstanceFetch
      .get("api/admin/royal/banner/list?placement=party&limit=100")
      .then((res: any) => (res?.status ? setRows(res.data || []) : setToast("error", res?.message || "Could not load banners")))
      .catch((e: any) => setToast("error", e?.message || "Could not load banners"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => load(), [load]);

  const creatable = can("Banner", "Create");
  const editable = can("Banner", "Edit");
  const deletable = can("Banner", "Delete");
  const live = rows.filter((b) => b.isActive);

  const send = async (fn: () => Promise<any>, after?: () => void) => {
    setBusy(true);
    try {
      const res: any = await fn();
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        after?.();
        load();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (!form) return;
    if (!form._id && !form.file) return setToast("error", "Choose the banner picture");
    if (form.link.trim() && !/^https:\/\//i.test(form.link.trim())) return setToast("error", "The link must start with https://");
    const data = new FormData();
    data.append("placement", "party");
    data.append("title", form.title.trim());
    data.append("link", form.link.trim());
    data.append("sort", String(Number(form.sort) || 0));
    data.append("isActive", String(form.isActive));
    if (form.file) data.append("image", form.file);
    send(() => (form._id ? apiInstanceFetch.patch(`api/admin/royal/banner/update?id=${form._id}`, data) : apiInstanceFetch.post("api/admin/royal/banner/create", data)), () => setForm(null));
  };

  const toggle = (b: Banner) => {
    const data = new FormData();
    data.append("isActive", String(!b.isActive));
    send(() => apiInstanceFetch.patch(`api/admin/royal/banner/update?id=${b._id}`, data));
  };

  const remove = (b: Banner) => {
    if (!window.confirm(`Delete the banner "${b.title || "untitled"}"? It disappears from the app.`)) return;
    send(() => apiInstanceFetch.delete(`api/admin/royal/banner/delete?id=${b._id}`));
  };

  const pick = (file: File | null) => {
    if (!form) return;
    if (file && !/^image\//.test(file.type)) return setToast("error", "Choose a picture (JPG, PNG, WEBP or GIF)");
    setForm({ ...form, file, preview: file ? URL.createObjectURL(file) : "" });
  };

  return (
    <div className="userPage">
      <Title name="App Banners" />
      <p className="text-muted small mb-3">
        Party tab carousel in the app. <strong>{live.length}</strong> active banner{live.length === 1 ? "" : "s"}
        {live.length > 1 ? " slide in order (lowest number first)" : ""}. Best size 800 × 268 px (or the same shape, e.g. 1200 × 402); other sizes are cropped to fit.
      </p>

      {creatable && (
        <button className="btn btn-primary btn-sm mb-3" onClick={() => setForm({ ...EMPTY, sort: String(rows.length) })}>
          <i className="bi bi-plus-lg me-1" />Add banner
        </button>
      )}

      {loading ? (
        <div className="p-4 text-center">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="p-4 text-center text-muted">No banners. The app shows its built-in banner until you add one.</div>
      ) : (
        <div className="row g-3">
          {rows.map((b) => (
            <div className="col-12 col-md-6 col-xl-4" key={b._id}>
              <div className={`card h-100 shadow-sm ${b.isActive ? "" : "opacity-50"}`}>
                <div style={{ aspectRatio: String(RATIO), overflow: "hidden", borderRadius: "6px 6px 0 0", background: "#111" }}>
                  <img src={getImageUrl(b.image)} alt={b.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                </div>
                <div className="card-body py-2">
                  <div className="d-flex align-items-center gap-2">
                    <span className="badge bg-light text-dark border" title="Order">#{b.sort}</span>
                    <span className="fw-semibold text-truncate">{b.title || "Untitled"}</span>
                    <span className={`ms-auto badge ${b.isActive ? "bg-success" : "bg-secondary"}`}>{b.isActive ? "Showing in app" : "Hidden"}</span>
                  </div>
                  {b.link && <div className="small text-truncate mt-1"><i className="bi bi-link-45deg" /> {b.link}</div>}
                  <div className="d-flex gap-2 mt-2">
                    {editable && (
                      <>
                        <div className="form-check form-switch mb-0 me-auto" title="Show in the app">
                          <input className="form-check-input" type="checkbox" role="switch" checked={b.isActive} disabled={busy} onChange={() => toggle(b)} aria-label="Show in app" />
                        </div>
                        <button className="btn btn-sm btn-outline-primary" onClick={() => setForm({ _id: b._id, title: b.title, link: b.link, sort: String(b.sort), isActive: b.isActive, file: null, preview: getImageUrl(b.image) || "" })}>
                          Change
                        </button>
                      </>
                    )}
                    {deletable && <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => remove(b)}>Delete</button>}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={Boolean(form)} onClose={() => !busy && setForm(null)} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          {form?._id ? "Change banner" : "Add banner"}
          <IconButton sx={{ ml: "auto" }} onClick={() => setForm(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {form && (
          <DialogContent dividers>
            <label className="form-label small fw-semibold mb-1">Picture {form._id ? "(choose a new one to replace it)" : ""}</label>
            <div className="mb-2" style={{ aspectRatio: String(RATIO), borderRadius: 8, overflow: "hidden", background: "#f1f1f5", border: "1px dashed #bbb" }}>
              {form.preview ? (
                <img src={form.preview} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <div className="h-100 d-flex align-items-center justify-content-center text-muted small">800 × 268 preview (as in the app)</div>
              )}
            </div>
            <input className="form-control mb-2" type="file" accept="image/*" onChange={(e) => pick(e.target.files?.[0] || null)} />
            <div className="row g-2">
              <div className="col-8">
                <label className="form-label small fw-semibold mb-1">Title</label>
                <input className="form-control" maxLength={60} value={form.title} placeholder="e.g. Diwali party week" onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div className="col-4">
                <label className="form-label small fw-semibold mb-1">Order</label>
                <input className="form-control" type="number" value={form.sort} onChange={(e) => setForm({ ...form, sort: e.target.value })} />
              </div>
            </div>
            <label className="form-label small fw-semibold mb-1 mt-2">Link when tapped (optional)</label>
            <input className="form-control" maxLength={300} value={form.link} placeholder="https://…" onChange={(e) => setForm({ ...form, link: e.target.value })} />
            <div className="form-check form-switch mt-3">
              <input className="form-check-input" type="checkbox" role="switch" id="banner-active" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
              <label className="form-check-label" htmlFor="banner-active">Show in the app</label>
            </div>
            <button className="btn btn-primary w-100 mt-3" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</button>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

Banners.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default Banners;
