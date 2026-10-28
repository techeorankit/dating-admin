import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { FilterInput, Pager, downloadCsv, fmtTime } from "@/component/guild/GuildUi";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type U = { _id: string; name: string; uniqueId: string; specialId?: string } | null;
type PreviewRow = {
  hostId: string;
  type: "live" | "audio";
  user: U;
  agency: { name: string; agencyCode: string } | null;
  agencyOwner: U;
  bd: U;
  income: number;
  validDays: number;
  level: number;
  hostSalary: number;
  agencySalary: number;
  bdSalary: number;
  totalUsd: number;
};
type Payee = { userId: string | null; usd: number; crystals: number; paid: boolean };
type Record = {
  _id: string;
  month: string;
  type: "live" | "audio";
  level: number;
  income: number;
  validDays: number;
  totalUsd: number;
  status: string;
  settledBy: string;
  createdAt: string;
  user: U;
  agencyInfo: { name: string; agencyCode: string } | null;
  agencyOwner: U;
  bdUser: U;
  host: Payee;
  agency: Payee;
  bd: Payee;
};

//IST month "YYYY-MM"
const thisMonth = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 7);
const lastMonth = () => {
  const [y, m] = thisMonth().split("-").map(Number);
  return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
};
const idOf = (u: U) => (u ? u.specialId || u.uniqueId : "");
const who = (u: U) => (u ? `${u.name} (${idOf(u)})` : "—");
const usd = (n: number) => `$${(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * User Salary → Host Salary: every agency host's month (gift coins received, days on air, level reached, the salaries), paying a
 * finished month, and the paid records. Last month is paid automatically on the 1st when auto pay is on (Salary Policy).
 */
const HostSalary = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const [tab, setTab] = useState<"month" | "records">("month");
  const [month, setMonth] = useState(thisMonth());
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(50);
  const [data, setData] = useState<{ total: number; qualified: number; totalUsd: number; settled: number; isCurrent: boolean; rows: PreviewRow[] } | null>(null);
  const [recs, setRecs] = useState<{ total: number; totalUsd: number; records: Record[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!canSee("Salary")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({ month, type, q: query, page: String(page), limit: String(size) });
    const url = tab === "month" ? `api/admin/royal/salary/preview?${params}` : `api/admin/royal/salary/records?${params}`;
    apiInstanceFetch
      .get(url)
      .then((res: any) => {
        if (!res?.status) return setToast("error", res?.message || "Could not load");
        if (tab === "month") setData(res.data);
        else setRecs(res.data);
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load"))
      .finally(() => setLoading(false));
  }, [tab, month, type, query, page, size]);
  useEffect(() => load(), [load]);

  const settle = async () => {
    if (!window.confirm(`Pay the salaries of ${month}? Hosts, agency owners and BDs get crystals. Hosts already paid for ${month} are skipped.`)) return;
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.patch("api/admin/royal/salary/settle", { month });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) load();
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    if (tab === "month" && data)
      downloadCsv(`host-salary-${month}`, ["Host", "Dream ID", "Type", "Agency", "Gift coins", "Days", "Level", "Host $", "Agency $", "BD $", "Total $"], data.rows.map((r) => [r.user?.name, idOf(r.user), r.type, r.agency?.name, r.income, r.validDays, r.level, r.hostSalary, r.agencySalary, r.bdSalary, r.totalUsd]));
    if (tab === "records" && recs)
      downloadCsv(`salary-records-${month || "all"}`, ["Month", "Host", "Dream ID", "Type", "Agency", "Level", "Gift coins", "Days", "Host $", "Agency $", "BD $", "Total $", "Status"], recs.records.map((r) => [r.month, r.user?.name, idOf(r.user), r.type, r.agencyInfo?.name, r.level, r.income, r.validDays, r.host.usd, r.agency.usd, r.bd.usd, r.totalUsd, r.status]));
  };

  const canPay = can("Salary", "Edit") && month < thisMonth();

  return (
    <div className="userPage">
      <Title name="Host Salary" />
      <div className="d-flex gap-2 mb-3">
        <button className={`btn btn-sm ${tab === "month" ? "btn-primary" : "btn-outline-primary"}`} onClick={() => { setTab("month"); setPage(1); }}>Month progress</button>
        <button className={`btn btn-sm ${tab === "records" ? "btn-primary" : "btn-outline-primary"}`} onClick={() => { setTab("records"); setPage(1); }}>Paid records</button>
      </div>

      <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold small">Month</label>
          <input type="month" className="form-control form-control-sm" style={{ width: 160 }} value={month} max={thisMonth()} onChange={(e) => { setMonth(e.target.value); setPage(1); }} />
          <button className="btn btn-sm btn-light border" onClick={() => { setMonth(lastMonth()); setPage(1); }}>Last month</button>
          {tab === "records" && <button className="btn btn-sm btn-light border" onClick={() => { setMonth(""); setPage(1); }}>All</button>}
        </div>
        {tab === "month" && (
          <select className="form-select form-select-sm" style={{ width: 150 }} value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} aria-label="Type">
            <option value="">Live + audio</option>
            <option value="live">Live hosts</option>
            <option value="audio">Audio hosts</option>
          </select>
        )}
        <FilterInput label="Search" placeholder="Name, Dream ID, agency" value={q} onChange={setQ} onEnter={() => { setQuery(q); setPage(1); }} />
        <button className="btn btn-sm btn-primary" onClick={() => { setQuery(q); setPage(1); }}>Search</button>
        <button className="btn btn-sm btn-outline-secondary" onClick={exportCsv}><i className="bi bi-download me-1" />CSV</button>
        <button className="btn btn-sm btn-light border rounded-circle ms-auto" onClick={load} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>

      {tab === "month" && data && (
        <div className="d-flex flex-wrap gap-3 mb-3">
          <div className="card shadow-sm px-3 py-2"><div className="small text-muted">Agency hosts</div><div className="fs-5 fw-bold">{data.total}</div></div>
          <div className="card shadow-sm px-3 py-2"><div className="small text-muted">Reached a level</div><div className="fs-5 fw-bold text-success">{data.qualified}</div></div>
          <div className="card shadow-sm px-3 py-2"><div className="small text-muted">Salaries {data.isCurrent ? "so far" : ""}</div><div className="fs-5 fw-bold">{usd(data.totalUsd)}</div></div>
          <div className="card shadow-sm px-3 py-2"><div className="small text-muted">Paid for {month}</div><div className="fs-5 fw-bold">{data.settled}</div></div>
          {canPay && (
            <button className="btn btn-success align-self-center" disabled={busy || !data.qualified} onClick={settle}><i className="bi bi-cash-coin me-1" />{busy ? "Paying…" : `Pay ${month}`}</button>
          )}
          {data.isCurrent && <div className="small text-muted align-self-center">This month is still running; it is paid on the 1st.</div>}
        </div>
      )}
      {tab === "records" && recs && (
        <div className="d-flex flex-wrap gap-3 mb-3">
          <div className="card shadow-sm px-3 py-2"><div className="small text-muted">Records</div><div className="fs-5 fw-bold">{recs.total}</div></div>
          <div className="card shadow-sm px-3 py-2"><div className="small text-muted">Paid</div><div className="fs-5 fw-bold">{usd(recs.totalUsd)}</div></div>
        </div>
      )}

      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-center small">
            <thead className="table-light">
              {tab === "month" ? (
                <tr className="text-nowrap"><th>Host</th><th>Type</th><th>Agency</th><th>Gift coins</th><th>Days on air</th><th>Level</th><th>Host</th><th>Agency owner</th><th>BD</th><th>Total</th></tr>
              ) : (
                <tr className="text-nowrap"><th>Month</th><th>Host</th><th>Type</th><th>Agency</th><th>Level</th><th>Gift coins</th><th>Days</th><th>Host</th><th>Agency owner</th><th>BD</th><th>Total</th><th>Paid</th></tr>
              )}
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={12} className="p-4">Loading…</td></tr>
              ) : tab === "month" ? (
                !data?.rows.length ? (
                  <tr><td colSpan={12} className="p-4 text-muted">No agency hosts.</td></tr>
                ) : (
                  data.rows.map((r) => (
                    <tr key={r.hostId} className={r.level ? "" : "text-muted"}>
                      <td className="text-start">{who(r.user)}</td>
                      <td><span className={`badge ${r.type === "live" ? "bg-primary" : "bg-danger"}`}>{r.type === "live" ? "Live" : "Audio"}</span></td>
                      <td>{r.agency ? `${r.agency.name} (${r.agency.agencyCode})` : "—"}</td>
                      <td>{r.income.toLocaleString("en-US")}</td>
                      <td>{r.validDays}</td>
                      <td>{r.level ? <span className="badge bg-warning text-dark">Level {r.level}</span> : "—"}</td>
                      <td>{usd(r.hostSalary)}</td>
                      <td>{usd(r.agencySalary)}<div className="text-muted">{r.agencyOwner ? who(r.agencyOwner) : r.level ? "no owner" : ""}</div></td>
                      <td>{usd(r.bdSalary)}<div className="text-muted">{r.bd ? who(r.bd) : r.level ? "no BD" : ""}</div></td>
                      <td className="fw-bold">{usd(r.totalUsd)}</td>
                    </tr>
                  ))
                )
              ) : !recs?.records.length ? (
                <tr><td colSpan={12} className="p-4 text-muted">No salaries paid yet.</td></tr>
              ) : (
                recs.records.map((r) => (
                  <tr key={r._id}>
                    <td>{r.month}</td>
                    <td className="text-start">{who(r.user)}</td>
                    <td><span className={`badge ${r.type === "live" ? "bg-primary" : "bg-danger"}`}>{r.type === "live" ? "Live" : "Audio"}</span></td>
                    <td>{r.agencyInfo ? `${r.agencyInfo.name} (${r.agencyInfo.agencyCode})` : "—"}</td>
                    <td><span className="badge bg-warning text-dark">Level {r.level}</span></td>
                    <td>{r.income.toLocaleString("en-US")}</td>
                    <td>{r.validDays}</td>
                    <td>{usd(r.host.usd)}<div className="text-muted">{r.host.crystals.toLocaleString("en-US")} crystals</div></td>
                    <td>{usd(r.agency.usd)}<div className="text-muted">{r.agencyOwner ? who(r.agencyOwner) : "no owner"}</div></td>
                    <td>{usd(r.bd.usd)}<div className="text-muted">{r.bdUser ? who(r.bdUser) : "no BD"}</div></td>
                    <td className="fw-bold">{usd(r.totalUsd)}</td>
                    <td className="text-nowrap">{r.status === "paid" ? <span className="badge bg-success">Paid</span> : <span className="badge bg-secondary">Pending</span>}<div className="text-muted">{r.settledBy} · {fmtTime(r.createdAt)}</div></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager total={(tab === "month" ? data?.total : recs?.total) || 0} page={page} size={size} onPage={setPage} onSize={(s) => { setSize(s); setPage(1); }} />
    </div>
  );
};

HostSalary.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default HostSalary;
