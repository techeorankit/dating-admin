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
  userUniqueId: string;
  userName: string;
  type: string;
  detail: string;
  operatorType: string;
  operatorName: string;
  createdAt: string;
};

const TYPE_LABEL: Record<string, string> = {
  create: "Guild created",
  join: "Joined (application)",
  add: "Added",
  leave: "Left",
  kick: "Kicked by guild",
  remove: "Removed by admin",
  role: "Role changed",
  transfer: "Made owner",
  disband: "Guild closed",
};
const OPERATOR_LABEL: Record<string, string> = { user: "App", admin: "Admin", subadmin: "Staff", system: "System" };

/** Guild → Anchor operation record: every join, leave, removal, role change and closing, from the app or the panel. */
const GuildOperations = () => {
  const router = useRouter();
  const { canSee } = usePermission();
  const [anchor, setAnchor] = useState("");
  const [type, setType] = useState("");
  const [applied, setApplied] = useState({ anchor: "", type: "" });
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
      if (applied.type) q.set("type", applied.type);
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

  const search = () => {
    setPage(1);
    setApplied({ anchor, type });
  };

  const exportAll = async () => {
    try {
      const res: any = await apiInstanceFetch.get(url(1, 5000));
      const list: Log[] = res?.data?.rows || [];
      downloadCsv("anchor-operations", ["ID", "Anchor ID", "Anchor name", "Guild ID", "Guild name", "Operation", "Detail", "Operator", "Created"],
        list.map((l) => [l._id, l.userUniqueId, l.userName, l.guildCode, l.guildName, TYPE_LABEL[l.type] || l.type, l.detail, `${OPERATOR_LABEL[l.operatorType] || l.operatorType} ${l.operatorName}`, fmtTime(l.createdAt)]));
    } catch (e: any) {
      setToast("error", e?.message || "Export failed");
    }
  };

  return (
    <div className="userPage">
      <Title name="Anchor operation record" />
      <div className="d-flex flex-wrap gap-3 mb-2">
        <FilterInput label="Anchor ID" value={anchor} onChange={setAnchor} onEnter={search} />
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold small text-nowrap">Operation type</label>
          <select className="form-select form-select-sm" style={{ width: 200 }} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Please select</option>
            {Object.entries(TYPE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>
        <button className="btn btn-sm btn-primary px-3" onClick={search}><i className="bi bi-search me-1" />Search</button>
        <button className="btn btn-sm btn-outline-secondary px-3" onClick={() => { setAnchor(""); setType(""); setApplied({ anchor: "", type: "" }); setPage(1); }}><i className="bi bi-arrow-clockwise me-1" />Reset</button>
      </div>
      <div className="d-flex mb-2">
        <button className="btn btn-sm btn-outline-warning" onClick={exportAll}><i className="bi bi-download me-1" />Export</button>
        <button className="btn btn-sm btn-light border ms-auto rounded-circle" onClick={load} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>

      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-center small">
            <thead className="table-light">
              <tr>
                <th>ID</th>
                <th>Anchor ID</th>
                <th>Anchor name</th>
                <th>Guild ID</th>
                <th>Guild name</th>
                <th>Operation type</th>
                <th>Operator</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="p-4">Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={8} className="p-4 text-muted">No data</td></tr>
              ) : (
                rows.map((l) => (
                  <tr key={l._id}>
                    <td className="text-muted">{l._id}</td>
                    <td>{l.userUniqueId || "—"}</td>
                    <td className="text-truncate" style={{ maxWidth: 150 }}>{l.userName}</td>
                    <td>{l.guildCode}</td>
                    <td className="text-truncate" style={{ maxWidth: 150 }}>{l.guildName}</td>
                    <td>
                      {TYPE_LABEL[l.type] || l.type}
                      {l.detail && <div className="text-muted">{l.detail}</div>}
                    </td>
                    <td>
                      <span className="badge bg-light text-dark border me-1">{OPERATOR_LABEL[l.operatorType] || l.operatorType}</span>
                      {l.operatorName}
                    </td>
                    <td className="text-nowrap">{fmtTime(l.createdAt)}</td>
                  </tr>
                ))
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
