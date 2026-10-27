import ToggleSwitch from "@/extra/TogggleSwitch";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { Options, Reward, RewardEditor, RewardForm, RewardTile, blankReward, toForm, toPayload } from "@/component/guild/RewardEditor";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import React, { useCallback, useEffect, useState } from "react";

type Track = "owner" | "host";
type Tier = {
  _id: string;
  track: Track;
  period: "monthly" | "weekly";
  threshold: number;
  title: string;
  label: string;
  isActive: boolean;
  rewards: Reward[];
  reachedNow: number;
  claimsNow: number;
  claims: number;
};
type Form = { _id?: string; period: Tier["period"]; threshold: string; title: string; isActive: boolean; rewards: RewardForm[] };
type Achiever = { rank: number; _id: string; name: string; image: string; dreamId: string; coins: number };

const TEXT: Record<Track, { what: string; income: string }> = {
  owner: { what: "Room owner", income: "gift coins sent in rooms they own" },
  host: { what: "Room host", income: "gift coins they receive in rooms" },
};
const compact = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${+(n / 1e3).toFixed(1)}K` : String(n));

/**
 * Room owner / Room host reward tiers (500K, 1M, 1.5M …): reached with the period's gift coins, claimed once per
 * month or week in the app. Shown like the app's reward page; every tier can be added, edited, switched off, deleted.
 */
const RoomTiers = ({ track, options }: { track: Track; options: Options }) => {
  const { can } = usePermission();
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [people, setPeople] = useState<{ tier: Tier; rows: Achiever[]; total: number } | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    apiInstanceFetch
      .get(`api/admin/royal/roomReward/tiers?track=${track}`)
      .then((res: any) => (res?.status ? setTiers(res.data || []) : setToast("error", res?.message || "Could not load tiers")))
      .catch((e: any) => setToast("error", e?.message || "Could not load tiers"))
      .finally(() => setLoading(false));
  }, [track]);
  useEffect(() => load(), [load]);

  const openForm = (t?: Tier) =>
    setForm(
      t
        ? { _id: t._id, period: t.period, threshold: String(t.threshold), title: t.title || "", isActive: t.isActive, rewards: t.rewards.map(toForm) }
        : { period: "monthly", threshold: String(tiers.length ? Math.max(...tiers.map((x) => x.threshold)) + 500000 : 500000), title: "", isActive: true, rewards: [blankReward("coins"), blankReward("frame")] },
    );

  const save = async () => {
    if (!form) return;
    const body = { track, period: form.period, threshold: form.threshold, title: form.title, isActive: form.isActive, rewards: form.rewards.map(toPayload) };
    setBusy(true);
    try {
      const res: any = form._id ? await apiInstanceFetch.patch(`api/admin/royal/roomReward/tier?id=${form._id}`, body) : await apiInstanceFetch.post("api/admin/royal/roomReward/tier", body);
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

  const toggle = async (t: Tier) => {
    setTiers((list) => list.map((x) => (x._id === t._id ? { ...x, isActive: !t.isActive } : x)));
    try {
      const res: any = await apiInstanceFetch.patch(`api/admin/royal/roomReward/tier?id=${t._id}`, { isActive: !t.isActive });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (!res?.status) load();
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
      load();
    }
  };

  const remove = async (t: Tier) => {
    if (!window.confirm(`Delete the ${t.label} tier? Claims already made stay in the records.`)) return;
    try {
      const res: any = await apiInstanceFetch.delete(`api/admin/royal/roomReward/tier?id=${t._id}`);
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) load();
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    }
  };

  const showPeople = async (t: Tier) => {
    try {
      const res: any = await apiInstanceFetch.get(`api/admin/royal/roomReward/achievers?tierId=${t._id}&limit=200`);
      if (!res?.status) return setToast("error", res?.message || "Could not load");
      setPeople({ tier: t, rows: res.data?.rows || [], total: res.data?.total || 0 });
    } catch (e: any) {
      setToast("error", e?.message || "Could not load");
    }
  };

  return (
    <>
      <p className="small text-muted mb-2">
        {TEXT[track].what}s reach a tier with the {TEXT[track].income} this month (or week, India time) and claim its rewards once per period from the 🏆 in the room.
      </p>
      <div className="d-flex gap-2 mb-3">
        {can("Family", "Create") && <button className="btn btn-sm btn-outline-primary" onClick={() => openForm()}><i className="bi bi-plus-lg me-1" />New tier</button>}
        <button className="btn btn-sm btn-light border ms-auto rounded-circle" onClick={load} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>

      {loading ? (
        <div className="p-4 text-center">Loading…</div>
      ) : tiers.length === 0 ? (
        <div className="p-4 text-center text-muted">No tiers yet.</div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {tiers.map((t) => (
            <div key={t._id} className="rounded-4 p-3 shadow-sm" style={{ background: "linear-gradient(160deg,#fff4e0,#ffe2c2)", border: "1px solid #f0b25a", opacity: t.isActive ? 1 : 0.55 }}>
              <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                <span className="px-4 py-1 rounded-3 fw-bold" style={{ fontSize: 26, color: "#5a2a00", background: "linear-gradient(180deg,#fff6d6,#e8c98a)", border: "1px solid #b98a2e" }}>{t.label}</span>
                <span className={`badge ${t.period === "weekly" ? "bg-info-subtle text-info" : "bg-warning-subtle text-dark"}`}>{t.period === "weekly" ? "Weekly" : "Monthly"}</span>
                <span className="small text-muted">{t.threshold.toLocaleString()} gift coins</span>
                <button className="btn btn-sm btn-link" onClick={() => showPeople(t)} title="Who reached it this period">
                  <i className="bi bi-people me-1" />{t.reachedNow} reached · {t.claimsNow} claimed this period · {t.claims} all time
                </button>
                <div className="ms-auto d-flex align-items-center gap-2">
                  {can("Family", "Edit") && (
                    <span className="d-flex align-items-center gap-1 small" title="Shown in the app">
                      <ToggleSwitch value={t.isActive} onClick={() => toggle(t)} /> Active
                    </span>
                  )}
                  {can("Family", "Edit") && <button className="btn btn-sm btn-outline-success" onClick={() => openForm(t)}><i className="bi bi-pencil me-1" />Edit</button>}
                  {can("Family", "Delete") && <button className="btn btn-sm btn-outline-danger" onClick={() => remove(t)}><i className="bi bi-trash me-1" />Delete</button>}
                </div>
              </div>
              <div className="d-flex flex-wrap gap-3">{t.rewards.map((r, i) => <RewardTile key={i} r={r} />)}</div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={Boolean(form)} onClose={() => !busy && setForm(null)} fullWidth maxWidth="md" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          {form?._id ? `Edit ${TEXT[track].what.toLowerCase()} tier` : `New ${TEXT[track].what.toLowerCase()} tier`}
          <IconButton sx={{ ml: "auto" }} onClick={() => setForm(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {form && (
          <DialogContent dividers>
            <div className="row g-2">
              <div className="col-md-4">
                <label className="form-label small fw-semibold mb-1">Gift coins needed</label>
                <input className="form-control" inputMode="numeric" value={form.threshold} onChange={(e) => setForm({ ...form, threshold: e.target.value.replace(/[^\d]/g, "") })} />
                <div className="small text-muted">Shows as <b>{form.title || compact(parseInt(form.threshold, 10) || 0)}</b></div>
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold mb-1">Period</label>
                <select className="form-select" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value as Form["period"] })}>
                  <option value="monthly">Monthly (resets on the 1st, IST)</option>
                  <option value="weekly">Weekly (resets Monday, IST)</option>
                </select>
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold mb-1">Title (optional)</label>
                <input className="form-control" maxLength={30} value={form.title} placeholder="e.g. 500K" onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div className="col-12">
                <label className="form-check">
                  <input type="checkbox" className="form-check-input" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                  <span className="form-check-label small">Active (shown in the app)</span>
                </label>
              </div>
            </div>
            <RewardEditor rewards={form.rewards} onChange={(rewards) => setForm({ ...form, rewards })} options={options} />
            <button className="btn btn-primary w-100 mt-2" disabled={busy || !form.rewards.length} onClick={save}>{busy ? "Saving…" : "Save"}</button>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={Boolean(people)} onClose={() => setPeople(null)} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          {people?.tier.label} · reached this period ({people?.total})
          <IconButton sx={{ ml: "auto" }} onClick={() => setPeople(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {people && (
          <DialogContent dividers>
            {people.rows.length === 0 ? (
              <div className="text-muted small">Nobody yet.</div>
            ) : (
              <table className="table table-sm align-middle small mb-0">
                <thead className="table-light"><tr><th>#</th><th>User</th><th>Dream ID</th><th className="text-end">Gift coins</th></tr></thead>
                <tbody>
                  {people.rows.map((p) => (
                    <tr key={p._id}>
                      <td>{p.rank}</td>
                      <td className="d-flex align-items-center gap-2">
                        {p.image ? <img src={getImageUrl(p.image)} alt="" width={28} height={28} style={{ borderRadius: "50%", objectFit: "cover" }} /> : null}
                        {p.name}
                      </td>
                      <td>{p.dreamId}</td>
                      <td className="text-end">{p.coins.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </DialogContent>
        )}
      </Dialog>
    </>
  );
};

export default RoomTiers;
