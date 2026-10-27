import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { FilterInput, Pager, downloadCsv, fmtTime } from "@/component/guild/GuildUi";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type Log = {
  _id: string;
  guildCode: string;
  guildName: string;
  agencyCode: string;
  userUniqueId: string;
  userName: string;
  type: string;
  detail: string;
  operatorType: string;
  operatorName: string;
  createdAt: string;
};
type Filters = { anchor: string; guild: string; type: string; operatorType: string; from: string; to: string };
const NONE: Filters = { anchor: "", guild: "", type: "", operatorType: "", from: "", to: "" };

// label and badge colour per operation
const TYPES: Record<string, { label: string; tone: string }> = {
  create: { label: "Guild created", tone: "success" },
  join: { label: "Joined (application)", tone: "success" },
  add: { label: "Member added", tone: "success" },
  leave: { label: "Left", tone: "secondary" },
  kick: { label: "Kicked by guild", tone: "danger" },
  remove: { label: "Member removed", tone: "danger" },
  role: { label: "Role changed", tone: "info" },
  transfer: { label: "Made owner", tone: "warning" },
  edit: { label: "Guild edited", tone: "primary" },
  enable: { label: "Agency enabled", tone: "success" },
  disable: { label: "Agency disabled", tone: "danger" },
  disband: { label: "Guild closed", tone: "dark" },
  delete: { label: "Agency deleted", tone: "dark" },
};
const OPERATOR_LABEL: Record<string, string> = { user: "App", admin: "Admin", subadmin: "Staff", system: "System" };

/**
 * Guild → Anchor operation record: everything done on Guild information, Guild members and the Agency page
 * (create, edit, enable/disable, delete, add/remove, roles) and the app's joins and leaves, with who did it.
 */
const GuildOperations = () => {
  const router = useRouter();
  const { canSee } = usePermission();
  const [filters, setFilters] = useState<Filters>(NONE);
  const [applied, setApplied] = useState<Filters>(NONE);
  const [rows, setRows] = useState<Log[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!canSee("Family")) router.push("/not-authorized");
  }, [canSee, router]);

  const url = useCallback(
    (start: number, limit: number) => {
      const q = new URLSearchParams({ start: String(start), limit: String(limit) });
      if (applied.anchor.trim()) q.set("anchorDream", applied.anchor.trim());
      if (applied.guild.trim()) q.set("guild", applied.guild.trim());
      if (applied.type) q.set("type", applied.type);
      if (applied.operatorType) q.set("operatorType", applied.operatorType);
      if (applied.from) q.set("from", applied.from);
      if (applied.to) q.set("to", applied.to);
      return `api/admin/royal/guild/operations?${q.toString()}`;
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
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load records"))
      .finally(() => setLoading(false));
  }, [url, page, size]);

  useEffect(() => load(), [load]);

  const search = (next: Filters = filters) => {
    setPage(1);
    setApplied({ ...next });
  };
  const pickNow = (patch: Partial<Filters>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    search(next);
  };

  const exportAll = async () => {
    try {
      const res: any = await apiInstanceFetch.get(url(1, 5000));
      const list: Log[] = res?.data?.rows || [];
      downloadCsv("anchor-operations", ["Time", "Guild ID", "Agency code", "Guild name", "Anchor ID", "Anchor name", "Operation", "Details", "Operator"],
        list.map((l) => [fmtTime(l.createdAt), l.guildCode, l.agencyCode, l.guildName, l.userUniqueId, l.userName, TYPES[l.type]?.label || l.type, l.detail, `${OPERATOR_LABEL[l.operatorType] || l.operatorType} ${l.operatorName}`]));
    } catch (e: any) {
      setToast("error", e?.message || "Export failed");
    }
  };

  return (
    <div className="userPage">
      <Title name="Anchor operation record" />
      <div className="d-flex flex-wrap gap-3 mb-2">
        <FilterInput label="Anchor ID" value={filters.anchor} onChange={(v) => setFilters({ ...filters, anchor: v })} onEnter={() => search()} width={160} />
        <FilterInput label="Guild" placeholder="Guild ID, agency code or name" value={filters.guild} onChange={(v) => setFilters({ ...filters, guild: v })} onEnter={() => search()} width={220} />
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold small text-nowrap">Operation type</label>
          <select className="form-select form-select-sm" style={{ width: 190 }} value={filters.type} onChange={(e) => pickNow({ type: e.target.value })}>
            <option value="">All</option>
            {Object.entries(TYPES).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
        </div>
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold small text-nowrap">Operator</label>
          <select className="form-select form-select-sm" style={{ width: 120 }} value={filters.operatorType} onChange={(e) => pickNow({ operatorType: e.target.value })}>
            <option value="">All</option>
            {Object.entries(OPERATOR_LABEL).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold small text-nowrap">Time</label>
          <input className="form-control form-control-sm" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} aria-label="Start date" />
          <span>–</span>
          <input className="form-control form-control-sm" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} aria-label="End date" />
        </div>
        <button className="btn btn-sm btn-primary px-3" onClick={() => search()}><i className="bi bi-search me-1" />Search</button>
        <button className="btn btn-sm btn-outline-secondary px-3" onClick={() => { setFilters(NONE); setApplied(NONE); setPage(1); }}><i className="bi bi-arrow-clockwise me-1" />Reset</button>
      </div>
      <div className="d-flex align-items-center mb-2">
        <button className="btn btn-sm btn-outline-warning" onClick={exportAll}><i className="bi bi-download me-1" />Export</button>
        <span className="ms-3 small text-muted">{total.toLocaleString()} records</span>
        <button className="btn btn-sm btn-light border ms-auto rounded-circle" onClick={load} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>

      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-center small">
            <thead className="table-light">
              <tr className="text-nowrap">
                <th>Time</th>
                <th>Guild ID</th>
                <th>Guild name</th>
                <th>Anchor ID</th>
                <th>Anchor name</th>
                <th>Operation type</th>
                <th>Details</th>
                <th>Operator</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="p-4">Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={8} className="p-4 text-muted">No data</td></tr>
              ) : (
                rows.map((l) => {
                  const t = TYPES[l.type] || { label: l.type, tone: "secondary" };
                  return (
                    <tr key={l._id}>
                      <td className="text-nowrap">{fmtTime(l.createdAt)}</td>
                      <td className="text-nowrap">
                        {l.guildCode || "—"}
                        {l.agencyCode && <div className="text-muted">{l.agencyCode}</div>}
                      </td>
                      <td className="text-truncate" style={{ maxWidth: 160 }}>{l.guildName || "—"}</td>
                      <td>{l.userUniqueId || <span className="text-muted">—</span>}</td>
                      <td className="text-truncate" style={{ maxWidth: 150 }}>{l.userName || <span className="text-muted">whole guild</span>}</td>
                      <td><span className={`badge bg-${t.tone}-subtle text-${t.tone === "dark" ? "dark" : t.tone} border`}>{t.label}</span></td>
                      <td className="text-start" style={{ minWidth: 220, maxWidth: 380, whiteSpace: "normal" }}>{l.detail || "—"}</td>
                      <td className="text-nowrap">
                        <span className="badge bg-light text-dark border me-1">{OPERATOR_LABEL[l.operatorType] || l.operatorType}</span>
                        {l.operatorName}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager total={total} page={page} size={size} onPage={setPage} onSize={(s) => { setSize(s); setPage(1); }} />
    </div>
  );
};

GuildOperations.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default GuildOperations;
