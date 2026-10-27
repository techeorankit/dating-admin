import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { FilterInput, GuildPicker, GuildPick, Pager, compact, downloadCsv, fmtTime } from "@/component/guild/GuildUi";
import { getImageUrl } from "@/utils/getImageUrl";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type Role = "owner" | "admin" | "member";
type Member = {
  _id: string;
  guild: { _id: string; guildId: string; name: string; ownerDream: string };
  role: Role;
  user: { _id: string; name: string; dreamId: string; deviceId: string };
  income: number;
  joinedAt: string;
};
type Filters = { guild: string; ownerDream: string; memberDream: string; deviceId: string; from: string; to: string };
const NONE: Filters = { guild: "", ownerDream: "", memberDream: "", deviceId: "", from: "", to: "" };
const ROLE_LABEL: Record<Role, string> = { owner: "Guild owner", admin: "Guild admin", member: "Guild member" };

const query = (f: Filters, start: number, limit: number) => {
  const q = new URLSearchParams({ start: String(start), limit: String(limit) });
  Object.entries(f).forEach(([k, v]) => v.trim() && q.set(k, v.trim()));
  return q.toString();
};

/** Guild → Guild member management: every guild member (anchor) with role and gift income in the period. */
const GuildMembers = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const [filters, setFilters] = useState<Filters>(NONE);
  const [applied, setApplied] = useState<Filters>(NONE);
  const [rows, setRows] = useState<Member[]>([]);
  const [summary, setSummary] = useState({ totalIncome: 0, newMembers: 0, newGuilds: 0 });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [add, setAdd] = useState<{ guild: GuildPick | null; dreamId: string; role: "member" | "admin" } | null>(null);
  const loadGuilds = useCallback(async (term: string) => {
    const q = new URLSearchParams({ start: "1", limit: "30" });
    if (term) q.set("q", term);
    const res: any = await apiInstanceFetch.get(`api/admin/royal/guild/list?${q.toString()}`);
    return (res?.data?.rows || []) as GuildPick[];
  }, []);
  const imageUrl = useCallback((p: string) => (p ? getImageUrl(p) || "" : ""), []);
  const [revise, setRevise] = useState<{ row: Member; role: Role } | null>(null);

  useEffect(() => {
    if (!canSee("Family")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(() => {
    setLoading(true);
    apiInstanceFetch
      .get(`api/admin/royal/guild/members?${query(applied, page, size)}`)
      .then((res: any) => {
        if (!res?.status) return setToast("error", res?.message || "Could not load members");
        setRows(res.data?.rows || []);
        setTotal(res.data?.total || 0);
        setSummary(res.data?.summary || { totalIncome: 0, newMembers: 0, newGuilds: 0 });
        setSelected([]);
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load members"))
      .finally(() => setLoading(false));
  }, [applied, page, size]);

  useEffect(() => load(), [load]);

  const search = () => {
    setPage(1);
    setApplied({ ...filters });
  };
  const chosen = rows.filter((r) => selected.includes(r._id));
  const editable = can("Family", "Edit");
  const canRemove = can("Family", "Delete"); //removing calls a DELETE route

  const send = async (fn: () => Promise<any>, after: () => void) => {
    setBusy(true);
    try {
      const res: any = await fn();
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        after();
        load();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const removeMembers = async (from: Member[]) => {
    const list = from.filter((m) => m.role !== "owner");
    if (!list.length) return setToast("error", "Select members (not the owner) to remove");
    const what = list.length === 1 ? `${list[0].user.name} (${list[0].user.dreamId}) from ${list[0].guild.name}` : `${list.length} members from their guild`;
    if (!window.confirm(`Remove ${what}?`)) return;
    setBusy(true);
    let ok = 0;
    for (const m of list) {
      try {
        const res: any = await apiInstanceFetch.delete(`api/admin/royal/guild/member/remove?id=${m._id}`);
        if (res?.status) ok++;
        else setToast("error", res?.message || "Failed");
      } catch (e: any) {
        setToast("error", e?.message || "Failed");
      }
    }
    setBusy(false);
    if (ok) setToast("success", `${ok} member(s) removed.`);
    load();
  };

  const exportAll = async () => {
    try {
      const res: any = await apiInstanceFetch.get(`api/admin/royal/guild/members?${query(applied, 1, 5000)}`);
      const list: Member[] = res?.data?.rows || [];
      downloadCsv("guild-members", ["Guild ID", "Owner Dream ID", "Guild name", "Role", "Anchor ID", "Anchor nickname", "Device number", "Income (gift coins)", "Joined"],
        list.map((m) => [m.guild.guildId, m.guild.ownerDream, m.guild.name, ROLE_LABEL[m.role], m.user.dreamId, m.user.name, m.user.deviceId, m.income, fmtTime(m.joinedAt)]));
    } catch (e: any) {
      setToast("error", e?.message || "Export failed");
    }
  };

  return (
    <div className="userPage">
      <Title name="Guild member management" />
      <div className="d-flex flex-wrap gap-3 mb-2">
        <FilterInput label="Guild" value={filters.guild} placeholder="Guild ID or name" onChange={(v) => setFilters({ ...filters, guild: v })} onEnter={search} />
        <FilterInput label="Owner Dream ID" value={filters.ownerDream} onChange={(v) => setFilters({ ...filters, ownerDream: v })} onEnter={search} />
        <FilterInput label="Dream ID" value={filters.memberDream} onChange={(v) => setFilters({ ...filters, memberDream: v })} onEnter={search} />
        <FilterInput label="Device number" value={filters.deviceId} onChange={(v) => setFilters({ ...filters, deviceId: v })} onEnter={search} />
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold small text-nowrap">Time</label>
          <input className="form-control form-control-sm" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} aria-label="Start date" />
          <span>–</span>
          <input className="form-control form-control-sm" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} aria-label="End date" />
        </div>
        <button className="btn btn-sm btn-primary px-3" onClick={search}><i className="bi bi-search me-1" />Search</button>
        <button className="btn btn-sm btn-outline-secondary px-3" onClick={() => { setFilters(NONE); setApplied(NONE); setPage(1); }}><i className="bi bi-arrow-clockwise me-1" />Reset</button>
      </div>

      <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
        {can("Family", "Create") && <button className="btn btn-sm btn-outline-primary" onClick={() => setAdd({ guild: null, dreamId: "", role: "member" })}><i className="bi bi-plus-lg me-1" />New</button>}
        {editable && (
          <button className="btn btn-sm btn-outline-success" disabled={chosen.length !== 1} title="Select one member" onClick={() => setRevise({ row: chosen[0], role: chosen[0].role })}>
            <i className="bi bi-pencil me-1" />Revise
          </button>
        )}
        {canRemove && (
          <button className="btn btn-sm btn-outline-danger" disabled={!chosen.length || busy} onClick={() => removeMembers(chosen)}><i className="bi bi-person-dash me-1" />Remove selected</button>
        )}
        <button className="btn btn-sm btn-outline-warning" onClick={exportAll}><i className="bi bi-download me-1" />Export</button>
        <span className="ms-2 fw-semibold">
          Total income: {compact(summary.totalIncome)} · New members: {summary.newMembers} · New guilds: {summary.newGuilds}
          <span className="text-muted fw-normal small ms-1">{applied.from || applied.to ? `(${applied.from || "…"} – ${applied.to || "…"})` : "(all time)"}</span>
        </span>
        <button className="btn btn-sm btn-light border ms-auto rounded-circle" onClick={load} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>

      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-center small">
            <thead className="table-light">
              <tr>
                <th><input type="checkbox" className="form-check-input" aria-label="Select all" checked={rows.length > 0 && selected.length === rows.length} onChange={(e) => setSelected(e.target.checked ? rows.map((r) => r._id) : [])} /></th>
                <th>Guild ID</th>
                <th>Owner Dream ID</th>
                <th>Guild name</th>
                <th>Member role</th>
                <th>Anchor ID</th>
                <th>Anchor nickname</th>
                <th>Device number</th>
                <th title="Gift coins received in voice rooms in the period">Income</th>
                <th>Joined</th>
                {canRemove && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={canRemove ? 11 : 10} className="p-4">Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={canRemove ? 11 : 10} className="p-4 text-muted">No members.</td></tr>
              ) : (
                rows.map((m) => (
                  <tr key={m._id} className={selected.includes(m._id) ? "table-active" : ""}>
                    <td><input type="checkbox" className="form-check-input" aria-label={`Select ${m.user.name}`} checked={selected.includes(m._id)} onChange={(e) => setSelected(e.target.checked ? [...selected, m._id] : selected.filter((x) => x !== m._id))} /></td>
                    <td>{m.guild.guildId}</td>
                    <td>{m.guild.ownerDream}</td>
                    <td style={{ maxWidth: 150 }} className="text-truncate">{m.guild.name}</td>
                    <td className={m.role === "owner" ? "fw-semibold text-warning" : m.role === "admin" ? "text-primary" : ""}>{ROLE_LABEL[m.role]}</td>
                    <td>{m.user.dreamId}</td>
                    <td style={{ maxWidth: 150 }} className="text-truncate">{m.user.name}</td>
                    <td style={{ maxWidth: 140 }} className="text-truncate text-muted" title={m.user.deviceId}>{m.user.deviceId || "—"}</td>
                    <td>{m.income.toLocaleString()}</td>
                    <td className="text-nowrap">{fmtTime(m.joinedAt)}</td>
                    {canRemove && (
                      <td>
                        {m.role === "owner" ? (
                          <span className="text-muted small" title="Make another member owner first (Revise)">Owner</span>
                        ) : (
                          <button className="btn btn-sm btn-outline-danger text-nowrap" disabled={busy} onClick={() => removeMembers([m])} aria-label={`Remove ${m.user.name}`}>
                            <i className="bi bi-person-dash me-1" />Remove
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager total={total} page={page} size={size} onPage={setPage} onSize={(s) => { setSize(s); setPage(1); }} />

      {/* New member */}
      <Dialog open={Boolean(add)} onClose={() => !busy && setAdd(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3, overflow: "visible" } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          Add guild member
          <IconButton sx={{ ml: "auto" }} onClick={() => setAdd(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {add && (
          <DialogContent dividers sx={{ overflow: "visible" }}>
            <label className="form-label small fw-semibold mb-1">Agency / Guild</label>
            <GuildPicker value={add.guild} onChange={(g) => setAdd({ ...add, guild: g })} imageUrl={imageUrl} load={loadGuilds} />
            {add.guild?.kind === "agency" && !add.guild.hasGuild && (
              <div className="small text-muted mb-1">
                {add.guild.ownerDream ? "This agency's guild page opens now, owned by its owner." : "This agency has no owner yet: the user you add becomes its owner."}
              </div>
            )}
            <div className="mb-2" />
            <label className="form-label small fw-semibold mb-1">Dream ID</label>
            <input className="form-control mb-2" value={add.dreamId} placeholder="must not be in another guild" onChange={(e) => setAdd({ ...add, dreamId: e.target.value })} />
            <button className="btn btn-primary w-100 mt-3" disabled={busy || !add.guild || !add.dreamId.trim()}
              onClick={() => add.guild && send(() => apiInstanceFetch.post("api/admin/royal/guild/member/add", { id: add.guild!._id, kind: add.guild!.kind, dreamId: add.dreamId.trim(), role: add.role }), () => setAdd(null))}>
              {busy ? "Saving…" : "Add"}
            </button>
          </DialogContent>
        )}
      </Dialog>

      {/* Revise role */}
      <Dialog open={Boolean(revise)} onClose={() => !busy && setRevise(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700 }}>Revise member · {revise?.row.user.name}</DialogTitle>
        {revise && (
          <DialogContent dividers>
            <p className="small text-muted mb-2">Guild {revise.row.guild.guildId} · {revise.row.guild.name}</p>
            {revise.row.role === "owner" ? (
              <p className="small mb-0">This is the guild owner. To change the owner, revise another member and choose <strong>Guild owner</strong>.</p>
            ) : (
              <>
                <label className="form-label small fw-semibold mb-1">Role</label>
                <select className="form-select" value={revise.role} onChange={(e) => setRevise({ ...revise, role: e.target.value as Role })}>
                  <option value="member">Guild member</option>
                  <option value="admin">Guild admin</option>
                  <option value="owner">Guild owner (the current owner becomes admin)</option>
                </select>
                <button className="btn btn-success w-100 mt-3" disabled={busy || revise.role === revise.row.role}
                  onClick={() => send(() => apiInstanceFetch.patch(`api/admin/royal/guild/member/role?id=${revise.row._id}`, { role: revise.role }), () => setRevise(null))}>
                  {busy ? "Saving…" : "Save"}
                </button>
              </>
            )}
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

GuildMembers.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default GuildMembers;
