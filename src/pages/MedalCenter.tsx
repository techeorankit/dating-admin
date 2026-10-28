import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { fmtTime } from "@/component/guild/GuildUi";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type Category = "mission" | "special" | "activity";
type Medal = { _id: string; name: string; description: string; category: Category; image: string; metric: string; threshold: number; validDays: number; isActive: boolean; sort: number; holders: number; givenByAdmin: number };
type U = { _id: string; name: string; image?: string; uniqueId: string; specialId?: string };
type Holder = { _id: string; user: U; source: string; expiresAt: string | null; isWorn: boolean; since: string };
type MedalForm = { _id?: string; name: string; description: string; category: Category; metric: string; threshold: string; validDays: string; sort: string; isActive: boolean; file: File | null; preview: string };

const TABS: { key: Category; label: string }[] = [
  { key: "mission", label: "Mission Medal" },
  { key: "special", label: "Special Medal" },
  { key: "activity", label: "Activity Medal" },
];
const METRICS: Record<string, string> = {
  manual: "Given by the team only",
  checkin_days: "Check-in days",
  gift_coins_sent: "Gift coins sent",
  gift_coins_received: "Gift coins received",
  recharge_coins: "Coins recharged",
  followers: "Followers",
  moments_posted: "Moments posted",
  voice_room_gifts: "Party-room gifts",
};
const idOf = (u?: U | null) => (u ? u.specialId || u.uniqueId : "");
const until = (iso: string | null) => (iso ? `until ${fmtTime(iso)}` : "permanent");

/**
 * Gifts & Store → Medal Center: the three medal tabs of the app's Medal page (Mission / Special / Activity). Make and edit
 * medals (automatic ones unlock from real activity, "team only" ones are given here), give a medal to a user by Dream ID (for
 * some days or permanently), see who holds each medal and one user's medals, and take a medal back.
 */
const MedalCenter = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const canEdit = can("Medal", "Edit");
  const canGive = can("Medal", "Create");
  const [tab, setTab] = useState<Category>("mission");
  const [data, setData] = useState<{ tabs: Record<Category, number>; medals: Medal[] } | null>(null);
  const [all, setAll] = useState<Medal[]>([]);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<MedalForm | null>(null);
  const [give, setGive] = useState({ dreamId: "", medalId: "", days: "" });
  const [lookup, setLookup] = useState("");
  const [userMedals, setUserMedals] = useState<{ user: U; medals: { medal: Medal; source: string; expiresAt: string | null; isWorn: boolean; expired: boolean }[] } | null>(null);
  const [holders, setHolders] = useState<{ medal: Medal; total: number; holders: Holder[] } | null>(null);

  useEffect(() => {
    if (!canSee("Medal")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(() => {
    apiInstanceFetch
      .get(`api/admin/royal/medalCenter/medals?category=${tab}`)
      .then((res: any) => (res?.status ? setData(res.data) : setToast("error", res?.message || "Could not load medals")))
      .catch((e: any) => setToast("error", e?.message || "Could not load medals"));
    apiInstanceFetch.get("api/admin/royal/medalCenter/medals").then((res: any) => res?.status && setAll(res.data.medals || [])).catch(() => null);
  }, [tab]);
  useEffect(() => load(), [load]);

  const call = async (fn: () => Promise<any>, after?: () => void) => {
    setBusy(true);
    try {
      const res: any = await fn();
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        after?.();
        load();
      }
      return res?.status;
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const findUser = (id = lookup) =>
    id.trim() &&
    apiInstanceFetch
      .get(`api/admin/royal/medalCenter/user?dreamId=${encodeURIComponent(id.trim())}`)
      .then((res: any) => (res?.status ? setUserMedals(res.data) : (setUserMedals(null), setToast("error", res?.message || "Not found"))))
      .catch((e: any) => setToast("error", e?.message || "Failed"));

  const openHolders = (m: Medal) =>
    apiInstanceFetch
      .get(`api/admin/royal/medalCenter/holders?medalId=${m._id}&limit=100`)
      .then((res: any) => (res?.status ? setHolders({ medal: m, ...res.data }) : setToast("error", res?.message || "Could not load")))
      .catch((e: any) => setToast("error", e?.message || "Could not load"));

  const giveMedal = () =>
    call(() => apiInstanceFetch.patch("api/admin/royal/medalCenter/give", give), () => {
      if (userMedals && [userMedals.user.uniqueId, userMedals.user.specialId].includes(give.dreamId.trim())) findUser(give.dreamId);
      setGive({ ...give, dreamId: "" });
    });

  const take = (dreamId: string, m: Medal, name: string) =>
    window.confirm(`Take ${m.name} from ${name}?`) &&
    call(() => apiInstanceFetch.patch("api/admin/royal/medalCenter/take", { dreamId, medalId: m._id }), () => {
      if (userMedals) findUser(userMedals.user.uniqueId);
      if (holders) openHolders(holders.medal);
    });

  const saveMedal = () => {
    if (!form) return;
    const data = new FormData();
    data.append("name", form.name.trim());
    data.append("description", form.description.trim());
    data.append("category", form.category);
    data.append("metric", form.metric);
    data.append("threshold", form.metric === "manual" ? "0" : form.threshold || "0");
    data.append("validDays", form.validDays || "0");
    data.append("sort", form.sort || "0");
    data.append("isActive", String(form.isActive));
    if (form.file) data.append("image", form.file);
    call(() => (form._id ? apiInstanceFetch.patch(`api/admin/royal/medal/update?id=${form._id}`, data) : apiInstanceFetch.post("api/admin/royal/medal/create", data)), () => setForm(null));
  };

  const toggle = (m: Medal) => {
    const data = new FormData();
    data.append("isActive", String(!m.isActive));
    call(() => apiInstanceFetch.patch(`api/admin/royal/medal/update?id=${m._id}`, data));
  };

  const blank = (): MedalForm => ({ name: "", description: "", category: tab, metric: tab === "special" ? "manual" : "checkin_days", threshold: "", validDays: "0", sort: String((data?.medals.length || 0) + 1), isActive: true, file: null, preview: "" });

  return (
    <div className="userPage">
      <Title name="Medal Center" />
      <p className="small text-muted mb-3">
        The medals of the app&apos;s Medal page (Mission, Special and Activity). Automatic medals unlock when a user&apos;s real activity reaches the target; &quot;given by the team only&quot;
        medals come from here. Give any medal to a user by Dream ID, for some days or permanently, and take it back.
      </p>

      <div className="row g-3 mb-3">
        {canGive && (
          <div className="col-lg-6">
            <div className="card shadow-sm p-3 h-100">
              <h6 className="fw-bold">Give a medal</h6>
              <div className="row g-2">
                <div className="col-sm-4"><input className="form-control form-control-sm" placeholder="User's Dream ID" value={give.dreamId} onChange={(e) => setGive({ ...give, dreamId: e.target.value })} /></div>
                <div className="col-sm-5">
                  <select className="form-select form-select-sm" value={give.medalId} onChange={(e) => setGive({ ...give, medalId: e.target.value })} aria-label="Medal">
                    <option value="">Choose a medal</option>
                    {TABS.map((t) => (
                      <optgroup key={t.key} label={t.label}>
                        {all.filter((m) => m.category === t.key).map((m) => <option key={m._id} value={m._id}>{m.name}{m.isActive ? "" : " (off)"}</option>)}
                      </optgroup>
                    ))}
                  </select>
                </div>
                <div className="col-sm-3"><input className="form-control form-control-sm" type="number" min={0} placeholder="Days (0 = forever)" value={give.days} onChange={(e) => setGive({ ...give, days: e.target.value })} /></div>
              </div>
              <div className="small text-muted mt-1">Empty days = the medal&apos;s own validity. Giving again resets the time.</div>
              <button className="btn btn-sm btn-primary mt-2 align-self-start" disabled={busy || !give.dreamId.trim() || !give.medalId} onClick={giveMedal}><i className="bi bi-award me-1" />Give medal</button>
            </div>
          </div>
        )}
        <div className={canGive ? "col-lg-6" : "col-12"}>
          <div className="card shadow-sm p-3 h-100">
            <h6 className="fw-bold">A user&apos;s medals</h6>
            <div className="d-flex gap-2 mb-2">
              <input className="form-control form-control-sm" placeholder="Dream ID" value={lookup} onChange={(e) => setLookup(e.target.value)} onKeyDown={(e) => e.key === "Enter" && findUser()} />
              <button className="btn btn-sm btn-outline-primary" onClick={() => findUser()}>Find</button>
            </div>
            {userMedals && (
              <>
                <div className="small mb-2"><b>{userMedals.user.name}</b> <span className="text-muted">ID {idOf(userMedals.user)}</span> · {userMedals.medals.length} medal{userMedals.medals.length === 1 ? "" : "s"}</div>
                {!userMedals.medals.length ? (
                  <div className="small text-muted">No medals yet.</div>
                ) : (
                  <div className="d-flex flex-wrap gap-2">
                    {userMedals.medals.map((x) => (
                      <div key={x.medal._id} className="border rounded p-1 d-flex align-items-center gap-1 small" style={{ opacity: x.expired ? 0.5 : 1 }}>
                        {x.medal.image && <img src={getImageUrl(x.medal.image) || ""} alt="" width={28} height={28} style={{ objectFit: "contain" }} />}
                        <div>
                          <div className="fw-semibold">{x.medal.name}</div>
                          <div className="text-muted" style={{ fontSize: 11 }}>{x.source === "admin" ? "given" : "earned"} · {x.expired ? "expired" : until(x.expiresAt)}</div>
                        </div>
                        {canEdit && <button className="btn btn-sm btn-link text-danger p-0 ms-1" onClick={() => take(userMedals.user.uniqueId, x.medal, userMedals.user.name)} aria-label={`Take ${x.medal.name}`}><i className="bi bi-x-circle" /></button>}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        {TABS.map((t) => (
          <button key={t.key} className={`btn btn-sm ${tab === t.key ? "btn-primary" : "btn-outline-primary"}`} onClick={() => setTab(t.key)}>
            {t.label} <span className="badge bg-light text-dark ms-1">{data?.tabs?.[t.key] ?? 0}</span>
          </button>
        ))}
        {can("Medal", "Create") && <button className="btn btn-sm btn-success ms-auto" onClick={() => setForm(blank())}><i className="bi bi-plus-lg me-1" />New medal</button>}
      </div>

      <div className="row g-3">
        {!data ? (
          <div className="p-3">Loading…</div>
        ) : !data.medals.length ? (
          <div className="p-3 text-muted">No medals in this tab yet.</div>
        ) : (
          data.medals.map((m) => (
            <div className="col-sm-6 col-lg-4 col-xxl-3" key={m._id}>
              <div className="card shadow-sm h-100 p-3" style={{ opacity: m.isActive ? 1 : 0.55 }}>
                <div className="d-flex gap-3">
                  {m.image ? <img src={getImageUrl(m.image) || ""} alt="" width={64} height={64} style={{ objectFit: "contain" }} /> : <div className="rounded bg-light d-flex align-items-center justify-content-center" style={{ width: 64, height: 64 }}><i className="bi bi-award fs-3 text-warning" /></div>}
                  <div className="flex-grow-1">
                    <div className="fw-bold">{m.name}{!m.isActive && <span className="badge bg-secondary ms-1">Off</span>}</div>
                    <div className="small text-muted">{m.description || "—"}</div>
                  </div>
                </div>
                <div className="small mt-2">
                  <div><i className="bi bi-bullseye me-1" />{m.metric === "manual" ? METRICS.manual : `${METRICS[m.metric] || m.metric}: ${m.threshold.toLocaleString("en-US")}`}</div>
                  <div><i className="bi bi-clock me-1" />{m.validDays ? `${m.validDays} days` : "Permanent"}</div>
                  <div><i className="bi bi-people me-1" />{m.holders} holder{m.holders === 1 ? "" : "s"}{m.givenByAdmin ? ` (${m.givenByAdmin} given by the team)` : ""}</div>
                </div>
                <div className="d-flex flex-wrap gap-1 mt-2">
                  <button className="btn btn-sm btn-outline-secondary" onClick={() => openHolders(m)}>Holders</button>
                  {canGive && <button className="btn btn-sm btn-outline-primary" onClick={() => setGive({ ...give, medalId: m._id })}>Give…</button>}
                  {canEdit && (
                    <>
                      <button className="btn btn-sm btn-outline-success" onClick={() => setForm({ _id: m._id, name: m.name, description: m.description, category: m.category, metric: m.metric, threshold: String(m.threshold), validDays: String(m.validDays), sort: String(m.sort), isActive: m.isActive, file: null, preview: m.image ? getImageUrl(m.image) || "" : "" })} aria-label={`Edit ${m.name}`}><i className="bi bi-pencil" /></button>
                      <button className="btn btn-sm btn-outline-dark" disabled={busy} onClick={() => toggle(m)}>{m.isActive ? "Turn off" : "Turn on"}</button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <Dialog open={Boolean(form)} onClose={() => !busy && setForm(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          {form?._id ? "Edit medal" : "New medal"}
          <IconButton sx={{ ml: "auto" }} onClick={() => setForm(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {form && (
          <DialogContent dividers>
            <label className="form-label small fw-semibold mb-1">Name</label>
            <input className="form-control mb-2" maxLength={40} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <label className="form-label small fw-semibold mb-1">Description</label>
            <input className="form-control mb-2" maxLength={120} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <label className="form-label small fw-semibold mb-1">Tab</label>
            <select className="form-select mb-2" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Category })}>
              {TABS.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </select>
            <label className="form-label small fw-semibold mb-1">How it is earned</label>
            <select className="form-select mb-2" value={form.metric} onChange={(e) => setForm({ ...form, metric: e.target.value })}>
              {Object.entries(METRICS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            {form.metric !== "manual" && (
              <>
                <label className="form-label small fw-semibold mb-1">Target</label>
                <input className="form-control mb-2" type="number" min={1} value={form.threshold} onChange={(e) => setForm({ ...form, threshold: e.target.value })} />
              </>
            )}
            <label className="form-label small fw-semibold mb-1">Valid for (days, 0 = permanent)</label>
            <input className="form-control mb-2" type="number" min={0} value={form.validDays} onChange={(e) => setForm({ ...form, validDays: e.target.value })} />
            <label className="form-label small fw-semibold mb-1">Order</label>
            <input className="form-control mb-2" type="number" value={form.sort} onChange={(e) => setForm({ ...form, sort: e.target.value })} />
            <label className="form-label small fw-semibold mb-1">Picture</label>
            <div className="d-flex gap-2 align-items-center mb-2">
              {form.preview && <img src={form.preview} alt="" width={48} height={48} style={{ objectFit: "contain" }} />}
              <input className="form-control" type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0] || null; setForm({ ...form, file: f, preview: f ? URL.createObjectURL(f) : form.preview }); }} />
            </div>
            <label className="form-check mb-3"><input type="checkbox" className="form-check-input" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> <span className="form-check-label">Shown in the app</span></label>
            <button className="btn btn-primary w-100" disabled={busy || !form.name.trim() || (form.metric !== "manual" && !Number(form.threshold))} onClick={saveMedal}>{busy ? "Saving…" : "Save"}</button>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={Boolean(holders)} onClose={() => setHolders(null)} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          Holders · {holders?.medal.name} ({holders?.total})
          <IconButton sx={{ ml: "auto" }} onClick={() => setHolders(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {holders && (
          <DialogContent dividers>
            {!holders.holders.length ? (
              <div className="text-muted small">No one holds this medal yet.</div>
            ) : (
              <table className="table table-sm small align-middle mb-0">
                <tbody>
                  {holders.holders.map((h) => (
                    <tr key={h._id}>
                      <td>{h.user.name} <span className="text-muted">({idOf(h.user)})</span></td>
                      <td>{h.source === "admin" ? "Given" : "Earned"}</td>
                      <td>{until(h.expiresAt)}</td>
                      {canEdit && <td className="text-end"><button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => take(h.user.uniqueId, holders.medal, h.user.name)}>Take</button></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

MedalCenter.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default MedalCenter;
