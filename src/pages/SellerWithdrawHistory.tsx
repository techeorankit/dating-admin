import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { FilterInput, Pager, downloadCsv, fmtTime } from "@/component/guild/GuildUi";
import CrystalTabs from "@/component/salary/CrystalTabs";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type U = { _id: string; name: string; uniqueId: string; specialId?: string; crystals?: number } | null;
type Rec = {
  _id: string;
  user: U;
  crystals: number;
  usd: number;
  paymentMethod: string;
  paymentDetails: Record<string, string>;
  reference: string;
  status: "pending" | "paid" | "declined";
  source: "app" | "admin";
  reason: string;
  handledBy: string;
  handledAt: string | null;
  createdAt: string;
};
type Received = { _id: string; crystals: number; usd: number; seller: U; host: U; createdAt: string };
type Totals = Record<string, { n: number; crystals: number; usd: number }>;

const fmt = (n: number) => (n || 0).toLocaleString("en-US");
const usd = (n: number) => `$${(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const who = (u: U) => (u ? `${u.name} (${u.specialId || u.uniqueId})` : "—");
const STATUS_BADGE = { pending: "bg-warning text-dark", paid: "bg-success", declined: "bg-danger" };

/**
 * User Salary → Crystal Withdraw → Seller Withdraw History: every withdraw of a coin seller (paid by the official team in Seller
 * Withdraw, or requested by the seller in the app), and the crystals sellers received from hosts.
 */
const SellerWithdrawHistory = () => {
  const router = useRouter();
  const { canSee } = usePermission();
  const [tab, setTab] = useState<"withdraws" | "received">("withdraws");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(50);
  const [hist, setHist] = useState<{ total: number; totals: Totals; records: Rec[] } | null>(null);
  const [recv, setRecv] = useState<{ total: number; crystals: number; usd: number; records: Received[] } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!canSee("Salary")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({ q: query, from, to, page: String(page), limit: String(size), ...(tab === "withdraws" ? { status, source } : {}) });
    apiInstanceFetch
      .get(`api/admin/royal/crystal/${tab === "withdraws" ? "sellerHistory" : "sellerReceived"}?${params}`)
      .then((res: any) => {
        if (!res?.status) return setToast("error", res?.message || "Could not load");
        if (tab === "withdraws") setHist(res.data);
        else setRecv(res.data);
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load"))
      .finally(() => setLoading(false));
  }, [tab, status, source, from, to, query, page, size]);
  useEffect(() => load(), [load]);

  const reset = () => {
    setStatus("");
    setSource("");
    setFrom("");
    setTo("");
    setQ("");
    setQuery("");
    setPage(1);
  };

  const exportCsv = () => {
    if (tab === "withdraws" && hist)
      downloadCsv("seller-withdraw-history", ["Date", "Seller", "Dream ID", "Crystals", "Amount $", "Paid by", "Reference / details", "Status", "From", "Handled by", "Handled at", "Note"], hist.records.map((r) => [
        fmtTime(r.createdAt), r.user?.name, r.user?.specialId || r.user?.uniqueId, r.crystals, r.usd, r.paymentMethod,
        r.reference || Object.entries(r.paymentDetails || {}).map(([k, v]) => `${k}: ${v}`).join("; "), r.status, r.source === "admin" ? "Admin panel" : "App request", r.handledBy, fmtTime(r.handledAt), r.reason,
      ]));
    if (tab === "received" && recv)
      downloadCsv("seller-received-crystals", ["Date", "Seller", "Seller ID", "Host", "Host ID", "Crystals", "Worth $"], recv.records.map((r) => [fmtTime(r.createdAt), r.seller?.name, r.seller?.specialId || r.seller?.uniqueId, r.host?.name, r.host?.specialId || r.host?.uniqueId, r.crystals, r.usd]));
  };

  const t = hist?.totals || {};
  return (
    <div className="userPage">
      <Title name="Seller Withdraw History" />
      <CrystalTabs active="/SellerWithdrawHistory" />

      <div className="d-flex gap-2 mb-3">
        <button className={`btn btn-sm ${tab === "withdraws" ? "btn-primary" : "btn-outline-primary"}`} onClick={() => { setTab("withdraws"); setPage(1); }}>Seller withdrawals</button>
        <button className={`btn btn-sm ${tab === "received" ? "btn-primary" : "btn-outline-primary"}`} onClick={() => { setTab("received"); setPage(1); }}>Crystals received from hosts</button>
      </div>

      <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
        <FilterInput label="Seller Dream ID" value={q} width={150} onChange={setQ} onEnter={() => { setQuery(q.trim()); setPage(1); }} />
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold small">From</label>
          <input type="date" className="form-control form-control-sm" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
          <label className="fw-semibold small">To</label>
          <input type="date" className="form-control form-control-sm" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
        </div>
        {tab === "withdraws" && (
          <>
            <select className="form-select form-select-sm" style={{ width: 140 }} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Status">
              <option value="">All status</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="declined">Declined</option>
            </select>
            <select className="form-select form-select-sm" style={{ width: 170 }} value={source} onChange={(e) => { setSource(e.target.value); setPage(1); }} aria-label="From">
              <option value="">Admin + app</option>
              <option value="admin">Paid in admin panel</option>
              <option value="app">Requested in the app</option>
            </select>
          </>
        )}
        <button className="btn btn-sm btn-primary" onClick={() => { setQuery(q.trim()); setPage(1); }}>Search</button>
        <button className="btn btn-sm btn-light border" onClick={reset}>Reset</button>
        <button className="btn btn-sm btn-outline-secondary" onClick={exportCsv}><i className="bi bi-download me-1" />CSV</button>
        <button className="btn btn-sm btn-light border rounded-circle ms-auto" onClick={load} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>

      {tab === "withdraws" && hist && (
        <div className="d-flex flex-wrap gap-3 mb-3">
          <div className="card shadow-sm px-3 py-2"><div className="small text-muted">Paid</div><div className="fs-5 fw-bold text-success">{usd(t.paid?.usd || 0)}</div><div className="small text-muted">{t.paid?.n || 0} · {fmt(t.paid?.crystals || 0)} crystals</div></div>
          <div className="card shadow-sm px-3 py-2"><div className="small text-muted">Pending</div><div className="fs-5 fw-bold text-warning">{usd(t.pending?.usd || 0)}</div><div className="small text-muted">{t.pending?.n || 0} requests</div></div>
          <div className="card shadow-sm px-3 py-2"><div className="small text-muted">Declined</div><div className="fs-5 fw-bold text-danger">{t.declined?.n || 0}</div><div className="small text-muted">{fmt(t.declined?.crystals || 0)} crystals given back</div></div>
        </div>
      )}
      {tab === "received" && recv && (
        <div className="d-flex flex-wrap gap-3 mb-3">
          <div className="card shadow-sm px-3 py-2"><div className="small text-muted">Transfers</div><div className="fs-5 fw-bold">{recv.total}</div></div>
          <div className="card shadow-sm px-3 py-2"><div className="small text-muted">Crystals received</div><div className="fs-5 fw-bold">{fmt(recv.crystals)} <span className="fs-6 text-muted">≈ {usd(recv.usd)}</span></div></div>
        </div>
      )}

      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-center small">
            <thead className="table-light">
              {tab === "withdraws" ? (
                <tr className="text-nowrap"><th>Date</th><th className="text-start">Seller</th><th>Crystals</th><th>Amount</th><th>Paid by</th><th className="text-start">Reference / details</th><th>From</th><th>Status</th><th>Handled</th></tr>
              ) : (
                <tr className="text-nowrap"><th>Date</th><th className="text-start">Seller</th><th className="text-start">Host</th><th>Crystals</th><th>Worth</th></tr>
              )}
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} className="p-4">Loading…</td></tr>
              ) : tab === "withdraws" ? (
                !hist?.records.length ? (
                  <tr><td colSpan={9} className="p-4 text-muted">No seller withdrawals.</td></tr>
                ) : (
                  hist.records.map((r) => (
                    <tr key={r._id}>
                      <td className="text-nowrap">{fmtTime(r.createdAt)}</td>
                      <td className="text-start">{who(r.user)}</td>
                      <td>{fmt(r.crystals)}</td>
                      <td className="fw-bold">{usd(r.usd)}</td>
                      <td>{r.paymentMethod || "—"}</td>
                      <td className="text-start">
                        {r.reference && <div><span className="text-muted">Ref:</span> {r.reference}</div>}
                        {Object.entries(r.paymentDetails || {}).map(([k, v]) => <div key={k} style={{ whiteSpace: "pre-line" }}><span className="text-muted">{k}:</span> {v}</div>)}
                        {r.reason && <div className="text-muted">{r.reason}</div>}
                      </td>
                      <td><span className={`badge ${r.source === "admin" ? "bg-primary" : "bg-info text-dark"}`}>{r.source === "admin" ? "Admin panel" : "App request"}</span></td>
                      <td><span className={`badge ${STATUS_BADGE[r.status]}`}>{r.status}</span></td>
                      <td className="text-muted text-nowrap">{r.handledBy ? <>{r.handledBy}<div>{fmtTime(r.handledAt)}</div></> : "—"}</td>
                    </tr>
                  ))
                )
              ) : !recv?.records.length ? (
                <tr><td colSpan={9} className="p-4 text-muted">No crystals received from hosts.</td></tr>
              ) : (
                recv.records.map((r) => (
                  <tr key={r._id}>
                    <td className="text-nowrap">{fmtTime(r.createdAt)}</td>
                    <td className="text-start">{who(r.seller)}</td>
                    <td className="text-start">{who(r.host)}</td>
                    <td className="fw-bold text-success">+{fmt(r.crystals)}</td>
                    <td>{usd(r.usd)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager total={(tab === "withdraws" ? hist?.total : recv?.total) || 0} page={page} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1); }} />
    </div>
  );
};

SellerWithdrawHistory.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default SellerWithdrawHistory;
