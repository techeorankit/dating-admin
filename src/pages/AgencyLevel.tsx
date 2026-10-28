import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { LevelShield } from "@/component/guild/LevelShield";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type Level = { _id: string; name: string; exp: number; maxMembers: number; badge: string; color: string; agencies: number };
type Form = { _id?: string; name: string; exp: string; maxMembers: string; color: string; file: File | null; preview: string; removeBadge: boolean };

/**
 * Guild → Agency Level: the levels an agency reaches with EXP (the EXP needed, the member cap, the badge), how much
 * EXP a gift coin gives, and the rules shown in the app. An agency's own EXP is changed in Guild information.
 */
const AgencyLevel = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const [levels, setLevels] = useState<Level[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [settings, setSettings] = useState({ expPerCoin: "1", rules: "" });

  useEffect(() => {
    if (!canSee("Family")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([apiInstanceFetch.get("api/admin/royal/familyLevel/list"), apiInstanceFetch.get("api/admin/royal/familyLevel/settings")])
      .then(([l, s]: any[]) => {
        if (!l?.status) return setToast("error", l?.message || "Could not load levels");
        setLevels(l.data || []);
        if (s?.status) setSettings({ expPerCoin: String(s.data.expPerCoin ?? 1), rules: s.data.rules || "" });
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load levels"))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => load(), [load]);

  const openForm = (l?: Level) =>
    setForm(
      l
        ? { _id: l._id, name: l.name, exp: String(l.exp), maxMembers: String(l.maxMembers), color: l.color || "#b5651d", file: null, preview: l.badge ? getImageUrl(l.badge) || "" : "", removeBadge: false }
        : { name: "", exp: String(levels.length ? levels[levels.length - 1].exp * 2 || 1000000 : 0), maxMembers: String(levels.length ? levels[levels.length - 1].maxMembers + 10 : 20), color: "#b5651d", file: null, preview: "", removeBadge: false },
    );

  const save = async () => {
    if (!form) return;
    const data = new FormData();
    data.append("name", form.name.trim());
    data.append("exp", form.exp);
    data.append("maxMembers", form.maxMembers);
    data.append("color", form.color);
    if (form.file) data.append("image", form.file);
    if (form.removeBadge) data.append("removeBadge", "true");
    setBusy(true);
    try {
      const res: any = form._id ? await apiInstanceFetch.patch(`api/admin/royal/familyLevel?id=${form._id}`, data) : await apiInstanceFetch.post("api/admin/royal/familyLevel", data);
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setForm(null);
        load();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (l: Level) => {
    if (!window.confirm(`Delete level ${l.name}? Its agencies move to the level below.`)) return;
    try {
      const res: any = await apiInstanceFetch.delete(`api/admin/royal/familyLevel?id=${l._id}`);
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) load();
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    }
  };

  const saveSettings = async () => {
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.patch("api/admin/royal/familyLevel/settings", { expPerCoin: settings.expPerCoin, rules: settings.rules });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="userPage">
      <Title name="Agency Level" />
      <p className="small text-muted mb-3">
        An agency gets EXP when its members send gifts in party rooms. With enough EXP it reaches the next level, and the level sets how many members it can take. Change one agency&apos;s EXP from Guild information → EXP.
      </p>

      <div className="row g-3">
        <div className="col-lg-8">
          <div className="d-flex mb-2">
            {can("Family", "Create") && <button className="btn btn-sm btn-outline-primary" onClick={() => openForm()}><i className="bi bi-plus-lg me-1" />New level</button>}
            <button className="btn btn-sm btn-light border ms-auto rounded-circle" onClick={load} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
          </div>
          <div className="card shadow-sm">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0 text-center small">
                <thead className="table-light">
                  <tr className="text-nowrap"><th>Badge</th><th>Level</th><th>EXP needed</th><th>Max members</th><th>Agencies now</th>{(can("Family", "Edit") || can("Family", "Delete")) && <th>Action</th>}</tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={6} className="p-4">Loading…</td></tr>
                  ) : levels.length === 0 ? (
                    <tr><td colSpan={6} className="p-4 text-muted">No levels yet.</td></tr>
                  ) : (
                    levels.map((l, i) => (
                      <tr key={l._id}>
                        <td><LevelShield name={l.name} color={l.color} badge={l.badge} /></td>
                        <td className="fw-bold">Level {l.name}</td>
                        <td>{l.exp.toLocaleString()}{i === 0 && <div className="text-muted">first level</div>}</td>
                        <td>{l.maxMembers}</td>
                        <td>{l.agencies}</td>
                        {(can("Family", "Edit") || can("Family", "Delete")) && (
                          <td className="text-nowrap">
                            {can("Family", "Edit") && <button className="btn btn-sm btn-outline-success me-1" onClick={() => openForm(l)}><i className="bi bi-pencil me-1" />Edit</button>}
                            {can("Family", "Delete") && l.exp !== 0 && <button className="btn btn-sm btn-outline-danger" onClick={() => remove(l)}><i className="bi bi-trash me-1" />Delete</button>}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="col-lg-4">
          <div className="card shadow-sm p-3">
            <h6 className="fw-bold mb-3">EXP and rules</h6>
            <label className="form-label small fw-semibold mb-1">EXP per gift coin</label>
            <input className="form-control mb-1" type="number" min={0} max={1000} step="0.1" value={settings.expPerCoin} onChange={(e) => setSettings({ ...settings, expPerCoin: e.target.value })} disabled={!can("Family", "Edit")} />
            <div className="small text-muted mb-3">1 = a 1,000-coin gift gives the agency 1,000 EXP. 0 stops EXP from gifts.</div>
            <label className="form-label small fw-semibold mb-1">Rules (shown in the app)</label>
            <textarea className="form-control mb-3" rows={8} maxLength={3000} value={settings.rules} onChange={(e) => setSettings({ ...settings, rules: e.target.value })} disabled={!can("Family", "Edit")} />
            {can("Family", "Edit") && <button className="btn btn-primary w-100" disabled={busy} onClick={saveSettings}>{busy ? "Saving…" : "Save"}</button>}
          </div>
        </div>
      </div>

      <Dialog open={Boolean(form)} onClose={() => !busy && setForm(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          {form?._id ? `Edit level ${form.name}` : "New level"}
          <IconButton sx={{ ml: "auto" }} onClick={() => setForm(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {form && (
          <DialogContent dividers>
            <label className="form-label small fw-semibold mb-1">Level name</label>
            <input className="form-control mb-2" maxLength={12} value={form.name} placeholder="e.g. B" onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <label className="form-label small fw-semibold mb-1">EXP needed</label>
            <input className="form-control mb-1" inputMode="numeric" value={form.exp} onChange={(e) => setForm({ ...form, exp: e.target.value.replace(/[^\d]/g, "") })} />
            <div className="small text-muted mb-2">{(parseInt(form.exp, 10) || 0).toLocaleString()} EXP · the first level needs 0</div>
            <label className="form-label small fw-semibold mb-1">Max members</label>
            <input className="form-control mb-2" type="number" min={2} max={1000} value={form.maxMembers} onChange={(e) => setForm({ ...form, maxMembers: e.target.value })} />
            <label className="form-label small fw-semibold mb-1">Badge</label>
            <div className="d-flex align-items-center gap-2 mb-2">
              {form.preview && !form.removeBadge ? <img src={form.preview} alt="" width={48} height={48} style={{ objectFit: "contain" }} /> : <LevelShield name={form.name || "?"} color={form.color} size={48} />}
              <input className="form-control" type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0] || null; setForm({ ...form, file: f, preview: f ? URL.createObjectURL(f) : form.preview, removeBadge: false }); }} />
            </div>
            {form._id && form.preview && (
              <label className="form-check small mb-2">
                <input type="checkbox" className="form-check-input" checked={form.removeBadge} onChange={(e) => setForm({ ...form, removeBadge: e.target.checked, file: null })} />
                <span className="form-check-label">Remove the picture (use the shield)</span>
              </label>
            )}
            <label className="form-label small fw-semibold mb-1">Shield colour (when there is no picture)</label>
            <input className="form-control form-control-color mb-2" type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
            <button className="btn btn-primary w-100 mt-2" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</button>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

AgencyLevel.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default AgencyLevel;
