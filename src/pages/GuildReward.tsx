import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import ToggleSwitch from "@/extra/TogggleSwitch";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { FilterInput, Pager, downloadCsv, fmtTime } from "@/component/guild/GuildUi";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type RewardType = "coins" | "giftbox" | "frame" | "entry" | "medal";
type Reward = { type: RewardType; coins?: number; minCoins?: number; maxCoins?: number; itemId?: string; medalId?: string; days?: number; name?: string; image?: string; missing?: boolean };
type Task = {
  _id: string;
  title: string;
  description: string;
  period: "daily" | "weekly";
  minutes: number;
  guildOnly: boolean;
  isActive: boolean;
  sort: number;
  level: number | null;
  rewards: Reward[];
  claims: number;
  claimsToday: number;
};
type Option = { _id: string; name: string; image?: string; isActive?: boolean };
type Options = { frames: Option[]; entries: Option[]; medals: Option[] };
type RewardForm = { type: RewardType; coins: string; minCoins: string; maxCoins: string; itemId: string; medalId: string; days: string };
type Form = { _id?: string; level: string; title: string; description: string; period: "daily" | "weekly"; minutes: string; guildOnly: boolean; isActive: boolean; rewards: RewardForm[] };
type Claim = { _id: string; user: { name: string; dreamId: string }; guild: { guildId: string; name: string } | null; taskTitle: string; period: string; periodKey: string; minutes: number; given: { type: string; name: string; days?: number }[]; coins: number; status: string; createdAt: string };
type HostRow = { _id: string; day: string; minutes: number; user: { name: string; dreamId: string }; guild: { guildId: string; name: string } | null; updatedAt: string };

const TYPE_LABEL: Record<RewardType, string> = { coins: "Coins", giftbox: "Gift box", frame: "Room frame", entry: "Entry effect", medal: "Medal" };
const TYPE_ICON: Record<RewardType, string> = { coins: "🪙", giftbox: "🎁", frame: "🖼️", entry: "✨", medal: "🏅" };
const blankReward = (type: RewardType = "coins"): RewardForm => ({ type, coins: "500", minCoins: "100", maxCoins: "1000", itemId: "", medalId: "", days: type === "medal" ? "7" : "3" });
// badge colour per level, Lv.1 → Lv.5
const LEVEL_COLORS = ["#d7f0ff", "#c8f7d4", "#fff1a8", "#ffd6a5", "#ffc2d1"];
//"1 hour", "2 hours 30 minutes", "45 minutes" for default level titles
const spoken = (m: number) => [Math.floor(m / 60) && `${Math.floor(m / 60)} hour${Math.floor(m / 60) > 1 ? "s" : ""}`, m % 60 && `${m % 60} minutes`].filter(Boolean).join(" ");
const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);

const rewardText = (r: Reward) =>
  r.type === "coins"
    ? `${(r.coins || 0).toLocaleString()} coins`
    : r.type === "giftbox"
      ? `Gift box ${(r.minCoins || 0).toLocaleString()}–${(r.maxCoins || 0).toLocaleString()} coins`
      : `${r.name || TYPE_LABEL[r.type]} · ${r.type === "medal" && !r.days ? "permanent" : `${r.days} day(s)`}`;

/**
 * Guild → Room Reward: host timing in levels Lv.1–Lv.5 per period. Minutes on a party-room mic seat are counted every
 * minute; levels are claimed in order (Lv.1 first) and each pays
 * coins, a gift box (random coins), a room frame, an entry effect or a medal once its minutes are reached today /
 * this week. Hosts claim them from the trophy in the room.
 */
const GuildReward = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const [tab, setTab] = useState<"tasks" | "claims" | "time">("tasks");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [options, setOptions] = useState<Options>({ frames: [], entries: [], medals: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Form | null>(null);

  useEffect(() => {
    if (!canSee("Family")) router.push("/not-authorized");
  }, [canSee, router]);

  const loadTasks = useCallback(() => {
    setLoading(true);
    Promise.all([apiInstanceFetch.get("api/admin/royal/guildReward/tasks"), apiInstanceFetch.get("api/admin/royal/guildReward/options")])
      .then(([t, o]: any[]) => {
        if (!t?.status) return setToast("error", t?.message || "Could not load tasks");
        setTasks(t.data || []);
        if (o?.status) setOptions(o.data);
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load tasks"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => loadTasks(), [loadTasks]);

  //first free level of a period, with a little more mic time than the level below it
  const nextLevel = (period: Form["period"]) => {
    const used = tasks.filter((t) => t.period === period && t.level).map((t) => t.level as number);
    const level = [1, 2, 3, 4, 5].find((l) => !used.includes(l)) || 5;
    const below = tasks.filter((t) => t.period === period && (t.level || 0) < level).sort((a, b) => (b.level || 0) - (a.level || 0))[0];
    const minutes = below ? below.minutes + 60 : 30;
    return { level: String(level), minutes: String(minutes), title: spoken(minutes) };
  };
  const tracks = (["daily", "weekly"] as const).map((p) => ({ period: p, count: tasks.filter((t) => t.period === p && t.level).length }));

  const openForm = (t?: Task) =>
    setForm(
      t
        ? {
            _id: t._id,
            title: t.title,
            description: t.description || "",
            period: t.period,
            minutes: String(t.minutes),
            guildOnly: t.guildOnly,
            isActive: t.isActive,
            level: String(t.level || ""),
            rewards: t.rewards.map((r) => ({
              type: r.type,
              coins: String(r.coins || ""),
              minCoins: String(r.minCoins || ""),
              maxCoins: String(r.maxCoins || ""),
              itemId: r.itemId || "",
              medalId: r.medalId || "",
              days: String(r.days ?? ""),
            })),
          }
        : { ...nextLevel("daily"), description: "", period: "daily", guildOnly: false, isActive: true, rewards: [blankReward()] },
    );

  const save = async () => {
    if (!form) return;
    const body = {
      title: form.title,
      description: form.description,
      period: form.period,
      minutes: form.minutes,
      guildOnly: form.guildOnly,
      isActive: form.isActive,
      level: form.level,
      rewards: form.rewards.map((r) =>
        r.type === "coins"
          ? { type: r.type, coins: r.coins }
          : r.type === "giftbox"
            ? { type: r.type, minCoins: r.minCoins, maxCoins: r.maxCoins }
            : r.type === "medal"
              ? { type: r.type, medalId: r.medalId, days: r.days }
              : { type: r.type, itemId: r.itemId, days: r.days },
      ),
    };
    setBusy(true);
    try {
      const res: any = form._id ? await apiInstanceFetch.patch(`api/admin/royal/guildReward/task?id=${form._id}`, body) : await apiInstanceFetch.post("api/admin/royal/guildReward/task", body);
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setForm(null);
        loadTasks();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (t: Task, key: "isActive" | "guildOnly") => {
    setTasks((list) => list.map((x) => (x._id === t._id ? { ...x, [key]: !t[key] } : x)));
    try {
      const res: any = await apiInstanceFetch.patch(`api/admin/royal/guildReward/task?id=${t._id}`, { [key]: !t[key] });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (!res?.status) loadTasks();
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
      loadTasks();
    }
  };

  const remove = async (t: Task) => {
    if (!window.confirm(`Delete Lv.${t.level ?? "?"} "${t.title}"? Claims already made stay in the records.`)) return;
    try {
      const res: any = await apiInstanceFetch.delete(`api/admin/royal/guildReward/task?id=${t._id}`);
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) loadTasks();
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    }
  };

  const setReward = (i: number, patch: Partial<RewardForm>) => form && setForm({ ...form, rewards: form.rewards.map((r, k) => (k === i ? { ...r, ...patch } : r)) });

  return (
    <div className="userPage">
      <Title name="Room Reward" />
      <p className="small text-muted mb-2">
        Host timing in 5 levels: minutes on a party-room mic seat are counted every minute. Each level needs more mic time than the one before and is claimed in order (Lv.1 → Lv.5); levels reset every day (weekly levels every Monday). Hosts open the 🏆 trophy in the room to see their level and claim.
      </p>
      <ul className="nav nav-tabs mb-3">
        {([["tasks", "Levels"], ["claims", "Claim records"], ["time", "Host timing"]] as const).map(([k, label]) => (
          <li className="nav-item" key={k}>
            <button className={`nav-link ${tab === k ? "active fw-semibold" : ""}`} onClick={() => setTab(k)}>{label}</button>
          </li>
        ))}
      </ul>

      {tab === "tasks" && (
        <>
          <div className="d-flex gap-2 mb-2">
            {can("Family", "Create") && (
              <button className="btn btn-sm btn-outline-primary" disabled={tracks.every((x) => x.count >= 5)} title="5 levels per period" onClick={() => openForm()}><i className="bi bi-plus-lg me-1" />New level</button>
            )}
            <span className="small text-muted align-self-center ms-2">{tracks.map((x) => `${x.period === "daily" ? "Daily" : "Weekly"}: ${x.count}/5 levels`).join(" · ")}</span>
            <button className="btn btn-sm btn-light border ms-auto rounded-circle" onClick={loadTasks} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
          </div>
          <div className="card shadow-sm">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0 text-center small">
                <thead className="table-light">
                  <tr className="text-nowrap">
                    <th>Period</th>
                    <th>Level</th>
                    <th>Title</th>
                    <th>Mic time</th>
                    <th>Rewards</th>
                    <th>Claims (today / all)</th>
                    <th title="Only guild (agency) members can claim">Guild only</th>
                    <th>Active</th>
                    {(can("Family", "Edit") || can("Family", "Delete")) && <th>Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={9} className="p-4">Loading…</td></tr>
                  ) : tasks.length === 0 ? (
                    <tr><td colSpan={9} className="p-4 text-muted">No levels yet.</td></tr>
                  ) : (
                    tasks.map((t) => (
                      <tr key={t._id}>
                        <td><span className={`badge ${t.period === "weekly" ? "bg-info-subtle text-info" : "bg-primary-subtle text-primary"}`}>{t.period === "weekly" ? "Weekly" : "Daily"}</span></td>
                        <td>
                          <span className="badge rounded-pill text-dark px-3 py-2" style={{ background: LEVEL_COLORS[(t.level || 1) - 1], fontSize: 13 }}>Lv.{t.level ?? "?"}</span>
                        </td>
                        <td className="text-start">
                          <div className="fw-semibold">{t.title}</div>
                          {t.description && <div className="text-muted">{t.description}</div>}
                        </td>
                        <td className="text-nowrap">{hm(t.minutes)}</td>
                        <td className="text-start" style={{ minWidth: 240 }}>
                          {t.rewards.map((r, i) => (
                            <div key={i} className="d-flex align-items-center gap-1 mb-1">
                              {(r.type === "frame" || r.type === "entry" || r.type === "medal") && r.image ? (
                                <img src={getImageUrl(r.image)} alt="" width={22} height={22} style={{ objectFit: "contain" }} />
                              ) : (
                                <span>{TYPE_ICON[r.type]}</span>
                              )}
                              <span className="text-muted">{TYPE_LABEL[r.type]}:</span>
                              <span className={r.missing ? "text-danger" : ""}>{rewardText(r)}</span>
                            </div>
                          ))}
                        </td>
                        <td>{t.claimsToday} / {t.claims}</td>
                        <td>{can("Family", "Edit") ? <ToggleSwitch value={t.guildOnly} onClick={() => toggle(t, "guildOnly")} /> : t.guildOnly ? "Yes" : "No"}</td>
                        <td>{can("Family", "Edit") ? <ToggleSwitch value={t.isActive} onClick={() => toggle(t, "isActive")} /> : t.isActive ? "Yes" : "No"}</td>
                        {(can("Family", "Edit") || can("Family", "Delete")) && (
                          <td className="text-nowrap">
                            {can("Family", "Edit") && <button className="btn btn-sm btn-outline-success me-1" onClick={() => openForm(t)}><i className="bi bi-pencil me-1" />Edit</button>}
                            {can("Family", "Delete") && <button className="btn btn-sm btn-outline-danger" onClick={() => remove(t)}><i className="bi bi-trash me-1" />Delete</button>}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === "claims" && <ClaimRecords tasks={tasks} />}
      {tab === "time" && <HostTiming />}

      <Dialog open={Boolean(form)} onClose={() => !busy && setForm(null)} fullWidth maxWidth="md" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          {form?._id ? `Edit Lv.${form.level}` : "New level"}
          <IconButton sx={{ ml: "auto" }} onClick={() => setForm(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {form && (
          <DialogContent dividers>
            <div className="row g-2">
              <div className="col-md-2">
                <label className="form-label small fw-semibold mb-1">Level</label>
                <select className="form-select" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
                  {[1, 2, 3, 4, 5].map((l) => {
                    const taken = tasks.some((t) => t.period === form.period && t.level === l && t._id !== form._id);
                    return <option key={l} value={l} disabled={taken}>Lv.{l}{taken ? " (exists)" : ""}</option>;
                  })}
                </select>
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold mb-1">Title</label>
                <input className="form-control" maxLength={60} value={form.title} placeholder="e.g. 1 hour" onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold mb-1">Period</label>
                <select className="form-select" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value as Form["period"], ...(form._id ? {} : { level: nextLevel(e.target.value as Form["period"]).level }) })}>
                  <option value="daily">Daily (resets 00:00 IST)</option>
                  <option value="weekly">Weekly (resets Monday)</option>
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold mb-1">Mic minutes needed</label>
                <input className="form-control" type="number" min={1} value={form.minutes} onChange={(e) => setForm({ ...form, minutes: e.target.value })} />
                <div className="small text-muted">{hm(parseInt(form.minutes, 10) || 0)} {form.period === "weekly" ? "this week" : "today"}</div>
              </div>
              <div className="col-12">
                <label className="form-label small fw-semibold mb-1">Description (shown in the app)</label>
                <input className="form-control" maxLength={200} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                <div className="small text-muted mt-1">A higher level must need more mic minutes than the level below it, and fewer than the level above it.</div>
              </div>
              <div className="col-12 d-flex gap-4">
                <label className="form-check">
                  <input type="checkbox" className="form-check-input" checked={form.guildOnly} onChange={(e) => setForm({ ...form, guildOnly: e.target.checked })} />
                  <span className="form-check-label small">Only guild (agency) members can claim</span>
                </label>
                <label className="form-check">
                  <input type="checkbox" className="form-check-input" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                  <span className="form-check-label small">Active (shown in the app)</span>
                </label>
              </div>
            </div>

            <div className="d-flex align-items-center mt-3 mb-2">
              <span className="fw-semibold">Rewards</span>
              <div className="ms-auto d-flex flex-wrap gap-1">
                {(Object.keys(TYPE_LABEL) as RewardType[]).map((t) => (
                  <button key={t} type="button" className="btn btn-sm btn-outline-secondary" disabled={form.rewards.length >= 10} onClick={() => setForm({ ...form, rewards: [...form.rewards, blankReward(t)] })}>
                    {TYPE_ICON[t]} + {TYPE_LABEL[t]}
                  </button>
                ))}
              </div>
            </div>
            {form.rewards.length === 0 && <div className="small text-danger mb-2">Add at least one reward.</div>}
            {form.rewards.map((r, i) => {
              const list = r.type === "frame" ? options.frames : r.type === "entry" ? options.entries : r.type === "medal" ? options.medals : [];
              const chosen = list.find((o) => o._id === (r.type === "medal" ? r.medalId : r.itemId));
              return (
                <div key={i} className="border rounded p-2 mb-2 d-flex flex-wrap align-items-end gap-2">
                  <div style={{ width: 150 }}>
                    <label className="form-label small mb-1">Type</label>
                    <select className="form-select form-select-sm" value={r.type} onChange={(e) => setReward(i, blankReward(e.target.value as RewardType))}>
                      {(Object.keys(TYPE_LABEL) as RewardType[]).map((t) => (
                        <option key={t} value={t}>{TYPE_ICON[t]} {TYPE_LABEL[t]}</option>
                      ))}
                    </select>
                  </div>
                  {r.type === "coins" && (
                    <div style={{ width: 160 }}>
                      <label className="form-label small mb-1">Coins</label>
                      <input className="form-control form-control-sm" type="number" min={1} value={r.coins} onChange={(e) => setReward(i, { coins: e.target.value })} />
                    </div>
                  )}
                  {r.type === "giftbox" && (
                    <>
                      <div style={{ width: 130 }}>
                        <label className="form-label small mb-1">Min coins</label>
                        <input className="form-control form-control-sm" type="number" min={1} value={r.minCoins} onChange={(e) => setReward(i, { minCoins: e.target.value })} />
                      </div>
                      <div style={{ width: 130 }}>
                        <label className="form-label small mb-1">Max coins</label>
                        <input className="form-control form-control-sm" type="number" min={1} value={r.maxCoins} onChange={(e) => setReward(i, { maxCoins: e.target.value })} />
                      </div>
                      <div className="small text-muted pb-1">Random amount in this range when opened</div>
                    </>
                  )}
                  {(r.type === "frame" || r.type === "entry" || r.type === "medal") && (
                    <>
                      <div style={{ minWidth: 220, flex: 1 }}>
                        <label className="form-label small mb-1">{r.type === "medal" ? "Medal" : r.type === "frame" ? "Room frame (Mall)" : "Entry effect (Mall)"}</label>
                        <select
                          className="form-select form-select-sm"
                          value={r.type === "medal" ? r.medalId : r.itemId}
                          onChange={(e) => setReward(i, r.type === "medal" ? { medalId: e.target.value } : { itemId: e.target.value })}
                        >
                          <option value="">Choose…</option>
                          {list.map((o) => (
                            <option key={o._id} value={o._id}>{o.name}{o.isActive === false ? " (not on sale)" : ""}</option>
                          ))}
                        </select>
                        {list.length === 0 && <div className="small text-danger">None yet — add one in {r.type === "medal" ? "Medals" : "Mall"} first.</div>}
                      </div>
                      {chosen?.image && <img src={getImageUrl(chosen.image)} alt="" width={36} height={36} style={{ objectFit: "contain" }} />}
                      <div style={{ width: 120 }}>
                        <label className="form-label small mb-1">Days</label>
                        <input className="form-control form-control-sm" type="number" min={r.type === "medal" ? 0 : 1} value={r.days} onChange={(e) => setReward(i, { days: e.target.value })} />
                      </div>
                      {r.type === "medal" && <div className="small text-muted pb-1">0 = permanent</div>}
                    </>
                  )}
                  <button type="button" className="btn btn-sm btn-outline-danger ms-auto" onClick={() => setForm({ ...form, rewards: form.rewards.filter((_, k) => k !== i) })} aria-label="Remove reward"><i className="bi bi-x-lg" /></button>
                </div>
              );
            })}
            <button className="btn btn-primary w-100 mt-2" disabled={busy || !form.rewards.length} onClick={save}>{busy ? "Saving…" : "Save"}</button>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

const ClaimRecords = ({ tasks }: { tasks: Task[] }) => {
  const NONE = { dreamId: "", taskId: "", from: "", to: "" };
  const [filters, setFilters] = useState(NONE);
  const [applied, setApplied] = useState(NONE);
  const [rows, setRows] = useState<Claim[]>([]);
  const [summary, setSummary] = useState({ coins: 0, people: 0 });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [loading, setLoading] = useState(true);

  const url = useCallback(
    (start: number, limit: number) => {
      const q = new URLSearchParams({ start: String(start), limit: String(limit) });
      Object.entries(applied).forEach(([k, v]) => v.trim() && q.set(k, v.trim()));
      return `api/admin/royal/guildReward/claims?${q.toString()}`;
    },
    [applied],
  );
  const load = useCallback(() => {
    setLoading(true);
    apiInstanceFetch
      .get(url(page, size))
      .then((res: any) => {
        if (!res?.status) return setToast("error", res?.message || "Could not load records");
        setRows(res.data?.rows || []);
        setTotal(res.data?.total || 0);
        setSummary(res.data?.summary || { coins: 0, people: 0 });
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load records"))
      .finally(() => setLoading(false));
  }, [url, page, size]);
  useEffect(() => load(), [load]);
  const search = () => {
    setPage(1);
    setApplied({ ...filters });
  };
  const exportAll = async () => {
    const res: any = await apiInstanceFetch.get(url(1, 5000));
    downloadCsv("guild-reward-claims", ["Time", "Dream ID", "Nickname", "Guild", "Task", "Period", "Mic minutes", "Rewards", "Coins"],
      (res?.data?.rows || []).map((c: Claim) => [fmtTime(c.createdAt), c.user.dreamId, c.user.name, c.guild ? `${c.guild.guildId} ${c.guild.name}` : "", c.taskTitle, c.periodKey, c.minutes, c.given.map((g) => g.name).join("; "), c.coins]));
  };

  return (
    <>
      <div className="d-flex flex-wrap gap-3 mb-2">
        <FilterInput label="Dream ID" value={filters.dreamId} onChange={(v) => setFilters({ ...filters, dreamId: v })} onEnter={search} width={160} />
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold small">Level</label>
          <select className="form-select form-select-sm" style={{ width: 200 }} value={filters.taskId} onChange={(e) => setFilters({ ...filters, taskId: e.target.value })}>
            <option value="">All</option>
            {tasks.map((t) => <option key={t._id} value={t._id}>{t.period === "weekly" ? "Weekly " : ""}Lv.{t.level ?? "?"} {t.title}</option>)}
          </select>
        </div>
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold small">Time</label>
          <input className="form-control form-control-sm" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} aria-label="Start date" />
          <span>–</span>
          <input className="form-control form-control-sm" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} aria-label="End date" />
        </div>
        <button className="btn btn-sm btn-primary px-3" onClick={search}><i className="bi bi-search me-1" />Search</button>
        <button className="btn btn-sm btn-outline-secondary px-3" onClick={() => { setFilters(NONE); setApplied(NONE); setPage(1); }}><i className="bi bi-arrow-clockwise me-1" />Reset</button>
      </div>
      <div className="d-flex align-items-center gap-2 mb-2">
        <span className="fw-bold">Claims: {total.toLocaleString()} · Coins given: {summary.coins.toLocaleString()} · People: {summary.people.toLocaleString()}</span>
        <button className="btn btn-sm btn-outline-warning ms-2" onClick={exportAll}><i className="bi bi-download me-1" />Export</button>
        <button className="btn btn-sm btn-light border ms-auto rounded-circle" onClick={load} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>
      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-center small">
            <thead className="table-light">
              <tr className="text-nowrap"><th>Time</th><th>Dream ID</th><th>Nickname</th><th>Guild</th><th>Level</th><th>Mic time</th><th>Rewards given</th><th>Coins</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="p-4">Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={8} className="p-4 text-muted">No claims yet.</td></tr>
              ) : (
                rows.map((c) => (
                  <tr key={c._id}>
                    <td className="text-nowrap">{fmtTime(c.createdAt)}</td>
                    <td>{c.user.dreamId}</td>
                    <td className="text-truncate" style={{ maxWidth: 150 }}>{c.user.name}</td>
                    <td>{c.guild ? <>{c.guild.guildId}<div className="text-muted">{c.guild.name}</div></> : "—"}</td>
                    <td>{c.taskTitle}<div className="text-muted">{c.period === "weekly" ? `week of ${c.periodKey}` : c.periodKey}</div></td>
                    <td>{hm(c.minutes)}</td>
                    <td className="text-start">{c.given.length ? c.given.map((g, i) => <div key={i}>{TYPE_ICON[g.type as RewardType] || "•"} {g.name}{g.days ? ` · ${g.days}d` : ""}</div>) : <span className="text-warning">{c.status}</span>}</td>
                    <td>{c.coins.toLocaleString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager total={total} page={page} size={size} onPage={setPage} onSize={(s) => { setSize(s); setPage(1); }} />
    </>
  );
};

const HostTiming = () => {
  const NONE = { dreamId: "", from: "", to: "", guildOnly: "" };
  const [filters, setFilters] = useState(NONE);
  const [applied, setApplied] = useState(NONE);
  const [rows, setRows] = useState<HostRow[]>([]);
  const [summary, setSummary] = useState({ minutes: 0, people: 0, today: "" });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [loading, setLoading] = useState(true);

  const url = useCallback(
    (start: number, limit: number) => {
      const q = new URLSearchParams({ start: String(start), limit: String(limit) });
      Object.entries(applied).forEach(([k, v]) => v.trim() && q.set(k, v.trim()));
      return `api/admin/royal/guildReward/hostTimes?${q.toString()}`;
    },
    [applied],
  );
  const load = useCallback(() => {
    setLoading(true);
    apiInstanceFetch
      .get(url(page, size))
      .then((res: any) => {
        if (!res?.status) return setToast("error", res?.message || "Could not load host timing");
        setRows(res.data?.rows || []);
        setTotal(res.data?.total || 0);
        setSummary(res.data?.summary || { minutes: 0, people: 0, today: "" });
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load host timing"))
      .finally(() => setLoading(false));
  }, [url, page, size]);
  useEffect(() => load(), [load]);
  const search = () => {
    setPage(1);
    setApplied({ ...filters });
  };
  const exportAll = async () => {
    const res: any = await apiInstanceFetch.get(url(1, 5000));
    downloadCsv("host-timing", ["Day", "Dream ID", "Nickname", "Guild", "Mic minutes"], (res?.data?.rows || []).map((r: HostRow) => [r.day, r.user.dreamId, r.user.name, r.guild ? `${r.guild.guildId} ${r.guild.name}` : "", r.minutes]));
  };

  return (
    <>
      <div className="d-flex flex-wrap gap-3 mb-2">
        <FilterInput label="Dream ID" value={filters.dreamId} onChange={(v) => setFilters({ ...filters, dreamId: v })} onEnter={search} width={160} />
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold small">Day</label>
          <input className="form-control form-control-sm" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} aria-label="Start day" />
          <span>–</span>
          <input className="form-control form-control-sm" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} aria-label="End day" />
        </div>
        <label className="form-check d-flex align-items-center gap-1 mb-0">
          <input type="checkbox" className="form-check-input" checked={filters.guildOnly === "true"} onChange={(e) => setFilters({ ...filters, guildOnly: e.target.checked ? "true" : "" })} />
          <span className="small">Guild members only</span>
        </label>
        <button className="btn btn-sm btn-primary px-3" onClick={search}><i className="bi bi-search me-1" />Search</button>
        <button className="btn btn-sm btn-outline-secondary px-3" onClick={() => { setFilters(NONE); setApplied(NONE); setPage(1); }}><i className="bi bi-arrow-clockwise me-1" />Reset</button>
      </div>
      <div className="d-flex align-items-center gap-2 mb-2">
        <span className="fw-bold">Total mic time: {hm(summary.minutes)} · Hosts: {summary.people.toLocaleString()}</span>
        <span className="small text-muted">(counted every minute; today is {summary.today} IST)</span>
        <button className="btn btn-sm btn-outline-warning ms-2" onClick={exportAll}><i className="bi bi-download me-1" />Export</button>
        <button className="btn btn-sm btn-light border ms-auto rounded-circle" onClick={load} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>
      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-center small">
            <thead className="table-light">
              <tr className="text-nowrap"><th>Day</th><th>Dream ID</th><th>Nickname</th><th>Guild</th><th>Mic time</th><th>Last counted</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="p-4">Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={6} className="p-4 text-muted">No mic time yet.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r._id}>
                    <td>{r.day}</td>
                    <td>{r.user.dreamId}</td>
                    <td className="text-truncate" style={{ maxWidth: 160 }}>{r.user.name}</td>
                    <td>{r.guild ? <>{r.guild.guildId}<div className="text-muted">{r.guild.name}</div></> : <span className="text-muted">not in a guild</span>}</td>
                    <td className="fw-semibold">{hm(r.minutes)}</td>
                    <td className="text-nowrap">{fmtTime(r.updatedAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager total={total} page={page} size={size} onPage={setPage} onSize={(s) => { setSize(s); setPage(1); }} />
    </>
  );
};

GuildReward.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default GuildReward;
