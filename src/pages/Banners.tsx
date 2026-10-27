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

type Placement = "party" | "message";
type Banner = { _id: string; placements: Placement[]; title: string; image: string; link: string; isActive: boolean; startAt: string | null; endAt: string | null; sort: number; createdAt: string };
type Form = {
  _id?: string;
  placements: Placement[];
  title: string;
  link: string;
  sort: string;
  isActive: boolean;
  startAt: string; // datetime-local value
  endAt: string;
  noExpiry: boolean;
  file: File | null;
  preview: string;
};

const PLACES: { key: Placement; label: string }[] = [
  { key: "party", label: "Party" },
  { key: "message", label: "Message" },
];
// the banner frame in the app is 800 × 268 on both tabs
const RATIO = 800 / 268;

// <input type="datetime-local"> works in local time without seconds
const toLocalInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const fmt = (v: string | null) => (v ? new Date(v).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");

const stateOf = (b: Banner) => {
  const now = Date.now();
  if (!b.isActive) return { label: "Hidden", cls: "bg-secondary" };
  if (b.endAt && new Date(b.endAt).getTime() <= now) return { label: "Expired", cls: "bg-danger" };
  if (b.startAt && new Date(b.startAt).getTime() > now) return { label: "Scheduled", cls: "bg-info text-dark" };
  return { label: "Live in app", cls: "bg-success" };
};

const newForm = (sort: number, place: Placement | "all"): Form => ({
  placements: place === "all" ? ["party"] : [place],
  title: "",
  link: "",
  sort: String(sort),
  isActive: true,
  startAt: toLocalInput(new Date()),
  endAt: toLocalInput(new Date(Date.now() + 7 * 24 * 3600 * 1000)),
  noExpiry: true,
  file: null,
  preview: "",
});

/**
 * App banners: carousels at the top of the app's Party and Message tabs. A banner can show on one tab or both,
 * from a start date until an end date (or with no expiry). Live banners of a tab slide in order (lowest number first).
 */
const Banners = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const [rows, setRows] = useState<Banner[]>([]);
  const [place, setPlace] = useState<Placement | "all">("all");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!canSee("Banner")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(() => {
    setLoading(true);
    apiInstanceFetch
      .get(`api/admin/royal/banner/list?limit=100${place === "all" ? "" : `&placement=${place}`}`)
      .then((res: any) => (res?.status ? setRows(res.data || []) : setToast("error", res?.message || "Could not load banners")))
      .catch((e: any) => setToast("error", e?.message || "Could not load banners"))
      .finally(() => setLoading(false));
  }, [place]);

  useEffect(() => load(), [load]);

  const creatable = can("Banner", "Create");
  const editable = can("Banner", "Edit");
  const deletable = can("Banner", "Delete");
  const liveIn = (p: Placement) => rows.filter((b) => (b.placements || []).includes(p) && stateOf(b).label === "Live in app").length;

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
    if (!form.placements.length) return setToast("error", "Choose where the banner shows: Party, Message or both");
    if (form.link.trim() && !/^https:\/\//i.test(form.link.trim())) return setToast("error", "The link must start with https://");
    const start = form.startAt ? new Date(form.startAt) : new Date();
    const end = form.noExpiry || !form.endAt ? null : new Date(form.endAt);
    if (end && end <= start) return setToast("error", "The end date must be after the start date");
    const data = new FormData();
    data.append("placements", form.placements.join(","));
    data.append("title", form.title.trim());
    data.append("link", form.link.trim());
    data.append("sort", String(Number(form.sort) || 0));
    data.append("isActive", String(form.isActive));
    data.append("startAt", start.toISOString());
    data.append("endAt", end ? end.toISOString() : ""); // empty = no expiry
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

  const edit = (b: Banner) =>
    setForm({
      _id: b._id,
      placements: b.placements?.length ? b.placements : ["party"],
      title: b.title,
      link: b.link,
      sort: String(b.sort),
      isActive: b.isActive,
      startAt: toLocalInput(b.startAt ? new Date(b.startAt) : new Date()),
      endAt: toLocalInput(b.endAt ? new Date(b.endAt) : new Date(Date.now() + 7 * 24 * 3600 * 1000)),
      noExpiry: !b.endAt,
      file: null,
      preview: getImageUrl(b.image) || "",
    });

  return (
    <div className="userPage">
      <Title name="App Banners" />
      <p className="text-muted small mb-2">
        Carousels at the top of the app&apos;s <strong>Party</strong> ({liveIn("party")} live) and <strong>Message</strong> ({liveIn("message")} live) tabs. Live banners slide in order (lowest number
        first). Best size 800 × 268 px (or the same shape, e.g. 1200 × 402); other sizes are cropped to fit.
      </p>

      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <div className="btn-group" role="tablist">
          {(["all", "party", "message"] as const).map((p) => (
            <button key={p} type="button" role="tab" aria-selected={place === p} className={`btn btn-sm ${place === p ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setPlace(p)}>
              {p === "all" ? "All" : p === "party" ? "Party" : "Message"}
            </button>
          ))}
        </div>
        {creatable && (
          <button className="btn btn-primary btn-sm ms-auto" onClick={() => setForm(newForm(rows.length, place))}>
            <i className="bi bi-plus-lg me-1" />Add banner
          </button>
        )}
      </div>

      {loading ? (
        <div className="p-4 text-center">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="p-4 text-center text-muted">
          No banners{place === "all" ? "" : ` for ${place === "party" ? "Party" : "Message"}`}. Party shows its built-in banner until you add one; Message shows none.
        </div>
      ) : (
        <div className="row g-3">
          {rows.map((b) => {
            const st = stateOf(b);
            return (
              <div className="col-12 col-md-6 col-xl-4" key={b._id}>
                <div className={`card h-100 shadow-sm ${st.label === "Live in app" ? "" : "opacity-75"}`}>
                  <div style={{ aspectRatio: String(RATIO), overflow: "hidden", borderRadius: "6px 6px 0 0", background: "#111" }}>
                    <img src={getImageUrl(b.image)} alt={b.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  </div>
                  <div className="card-body py-2">
                    <div className="d-flex align-items-center gap-2">
                      <span className="badge bg-light text-dark border" title="Order">#{b.sort}</span>
                      <span className="fw-semibold text-truncate">{b.title || "Untitled"}</span>
                      <span className={`ms-auto badge ${st.cls}`}>{st.label}</span>
                    </div>
                    <div className="d-flex flex-wrap gap-1 mt-1">
                      {(b.placements || []).map((p) => (
                        <span key={p} className="badge rounded-pill" style={{ background: p === "party" ? "#a855f7" : "#ff3d8b" }}>
                          {p === "party" ? "Party" : "Message"}
                        </span>
                      ))}
                    </div>
                    <div className="small text-muted mt-1">
                      <i className="bi bi-calendar-event me-1" />
                      {fmt(b.startAt) || "Now"} → {b.endAt ? fmt(b.endAt) : <strong>No expiry</strong>}
                    </div>
                    {b.link && <div className="small text-truncate mt-1"><i className="bi bi-link-45deg" /> {b.link}</div>}
                    <div className="d-flex gap-2 mt-2">
                      {editable && (
                        <>
                          <div className="form-check form-switch mb-0 me-auto" title="Show in the app">
                            <input className="form-check-input" type="checkbox" role="switch" checked={b.isActive} disabled={busy} onChange={() => toggle(b)} aria-label="Show in app" />
                          </div>
                          <button className="btn btn-sm btn-outline-primary" onClick={() => edit(b)}>Change</button>
                        </>
                      )}
                      {deletable && <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => remove(b)}>Delete</button>}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={Boolean(form)} onClose={() => !busy && setForm(null)} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          {form?._id ? "Change banner" : "Add banner"}
          <IconButton sx={{ ml: "auto" }} onClick={() => setForm(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {form && (
          <DialogContent dividers>
            <label className="form-label small fw-semibold mb-1">Show in</label>
            <div className="d-flex gap-2 mb-3">
              {PLACES.map((p) => {
                const on = form.placements.includes(p.key);
                return (
                  <button key={p.key} type="button" aria-pressed={on} className={`btn btn-sm flex-fill ${on ? "btn-dark" : "btn-outline-secondary"}`}
                    onClick={() => setForm({ ...form, placements: on ? form.placements.filter((x) => x !== p.key) : [...form.placements, p.key] })}>
                    <i className={`bi ${on ? "bi-check-square-fill" : "bi-square"} me-1`} />
                    {p.label}
                  </button>
                );
              })}
            </div>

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
              <div className="col-6">
                <label className="form-label small fw-semibold mb-1">Start</label>
                <input className="form-control" type="datetime-local" value={form.startAt} onChange={(e) => setForm({ ...form, startAt: e.target.value })} />
              </div>
              <div className="col-6">
                <label className="form-label small fw-semibold mb-1">End</label>
                <input className="form-control" type="datetime-local" value={form.endAt} disabled={form.noExpiry} onChange={(e) => setForm({ ...form, endAt: e.target.value })} />
              </div>
            </div>
            <div className="form-check mt-1">
              <input className="form-check-input" type="checkbox" id="banner-noexpiry" checked={form.noExpiry} onChange={(e) => setForm({ ...form, noExpiry: e.target.checked })} />
              <label className="form-check-label small" htmlFor="banner-noexpiry">No expiry (keep showing until removed)</label>
            </div>

            <div className="row g-2 mt-1">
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
