import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { FilterInput, Pager, fmtTime } from "@/component/guild/GuildUi";
import CrystalTabs from "@/component/salary/CrystalTabs";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type U = { _id: string; name: string; uniqueId: string; specialId?: string; crystals?: number } | null;
type Req = { _id: string; user: U; crystals: number; usd: number; paymentMethod: string; paymentDetails: Record<string, string>; status: "pending" | "paid" | "declined"; reason: string; handledBy: string; handledAt: string | null; createdAt: string };
type Log = { _id: string; user: U; other: U; type: string; crystals: number; balance: number; coins: number; channel: string; note: string; createdAt: string };

const TYPE_LABEL: Record<string, string> = {
  salary: "Salary",
  recharge: "Recharge By Salary",
  transfer_out: "Withdraw (sent)",
  transfer_in: "Withdraw (received)",
  withdraw: "Official Withdraw",
  withdraw_refund: "Withdraw declined",
  admin: "Admin",
};
const STATUS_BADGE = { pending: "bg-warning text-dark", paid: "bg-success", declined: "bg-danger" };
const who = (u: U) => (u ? `${u.name} (${u.specialId || u.uniqueId})` : "—");
const usd = (n: number) => `$${(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * User Salary → Crystal Withdraw: Official Withdraw requests from the app (pay or decline; declined crystals go back), every crystal
 * change (salary, Recharge By Salary, withdraw with a super coins seller / host agent), and adding or taking a user's crystals.
 */
const CrystalWithdraw = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const editable = can("Salary", "Edit");
  const [tab, setTab] = useState<"requests" | "logs">("requests");
  const [status, setStatus] = useState("pending");
  const [logType, setLogType] = useState("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(50);
  const [reqs, setReqs] = useState<{ total: number; counts: Record<string, { n: number; usd: number }>; requests: Req[] } | null>(null);
  const [logs, setLogs] = useState<{ total: number; logs: Log[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [decline, setDecline] = useState<{ req: Req; reason: string } | null>(null);
  const [adjust, setAdjust] = useState<{ dreamId: string; mode: "add" | "subtract"; crystals: string; note: string } | null>(null);

  useEffect(() => {
    if (!canSee("Salary")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({ q: query, page: String(page), limit: String(size), ...(tab === "requests" ? { status } : { type: logType }) });
    apiInstanceFetch
      .get(`api/admin/royal/crystal/${tab === "requests" ? "withdraws" : "logs"}?${params}`)
      .then((res: any) => {
        if (!res?.status) return setToast("error", res?.message || "Could not load");
        if (tab === "requests") setReqs(res.data);
        else setLogs(res.data);
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load"))
      .finally(() => setLoading(false));
  }, [tab, status, logType, query, page, size]);
  useEffect(() => load(), [load]);

  const handle = async (req: Req, action: "pay" | "decline", reason = "") => {
    if (action === "pay" && !window.confirm(`Mark ${usd(req.usd)} to ${who(req.user)} as paid? Pay them first by ${req.paymentMethod}.`)) return;
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.patch("api/admin/royal/crystal/withdraw", { id: req._id, action, reason });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setDecline(null);
        load();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const saveAdjust = async () => {
    if (!adjust) return;
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.patch("api/admin/royal/crystal/adjust", adjust);
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setAdjust(null);
        if (tab === "logs") load();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="userPage">
      <Title name="Crystal Withdraw" />
      <CrystalTabs active="/CrystalWithdraw" />
      <div className="d-flex flex-wrap gap-2 mb-3">
        <button className={`btn btn-sm ${tab === "requests" ? "btn-primary" : "btn-outline-primary"}`} onClick={() => { setTab("requests"); setPage(1); }}>Official Withdraw</button>
        <button className={`btn btn-sm ${tab === "logs" ? "btn-primary" : "btn-outline-primary"}`} onClick={() => { setTab("logs"); setPage(1); }}>Crystal records</button>
        {editable && <button className="btn btn-sm btn-outline-success ms-auto" onClick={() => setAdjust({ dreamId: "", mode: "add", crystals: "", note: "" })}><i className="bi bi-gem me-1" />Add / take crystals</button>}
      </div>

      <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
        {tab === "requests" ? (
          <div className="btn-group btn-group-sm" role="group">
            {["pending", "paid", "declined", ""].map((s) => (
              <button key={s || "all"} className={`btn ${status === s ? "btn-dark" : "btn-outline-dark"}`} onClick={() => { setStatus(s); setPage(1); }}>
                {s ? s[0].toUpperCase() + s.slice(1) : "All"}
                {s && reqs?.counts?.[s] ? ` (${reqs.counts[s].n})` : ""}
              </button>
            ))}
          </div>
        ) : (
          <select className="form-select form-select-sm" style={{ width: 200 }} value={logType} onChange={(e) => { setLogType(e.target.value); setPage(1); }} aria-label="Type">
            <option value="">All types</option>
            {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        )}
        <FilterInput label="Dream ID" value={q} onChange={setQ} onEnter={() => { setQuery(q.trim()); setPage(1); }} />
        <button className="btn btn-sm btn-primary" onClick={() => { setQuery(q.trim()); setPage(1); }}>Search</button>
        <button className="btn btn-sm btn-light border rounded-circle ms-auto" onClick={load} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>

      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-center small">
            <thead className="table-light">
              {tab === "requests" ? (
                <tr className="text-nowrap"><th>Date</th><th>User</th><th>Crystals</th><th>Amount</th><th>Method</th><th>Details</th><th>Status</th>{editable && <th>Action</th>}</tr>
              ) : (
                <tr className="text-nowrap"><th>Date</th><th>User</th><th>Type</th><th>Crystals</th><th>Balance</th><th>Other side</th><th>Note</th></tr>
              )}
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="p-4">Loading…</td></tr>
              ) : tab === "requests" ? (
                !reqs?.requests.length ? (
                  <tr><td colSpan={8} className="p-4 text-muted">No requests.</td></tr>
                ) : (
                  reqs.requests.map((r) => (
                    <tr key={r._id}>
                      <td className="text-nowrap">{fmtTime(r.createdAt)}</td>
                      <td className="text-start">{who(r.user)}</td>
                      <td>{r.crystals.toLocaleString("en-US")}</td>
                      <td className="fw-bold">{usd(r.usd)}</td>
                      <td>{r.paymentMethod}</td>
                      <td className="text-start">{Object.entries(r.paymentDetails || {}).map(([k, v]) => <div key={k} style={{ whiteSpace: "pre-line" }}><span className="text-muted">{k}:</span> {v}</div>)}</td>
                      <td>
                        <span className={`badge ${STATUS_BADGE[r.status]}`}>{r.status}</span>
                        {r.reason && <div className="text-muted">{r.reason}</div>}
                        {r.handledBy && <div className="text-muted">{r.handledBy} · {fmtTime(r.handledAt)}</div>}
                      </td>
                      {editable && (
                        <td className="text-nowrap">
                          {r.status === "pending" && (
                            <>
                              <button className="btn btn-sm btn-success me-1" disabled={busy} onClick={() => handle(r, "pay")}><i className="bi bi-check-lg me-1" />Paid</button>
                              <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => setDecline({ req: r, reason: "" })}><i className="bi bi-x-lg me-1" />Decline</button>
                            </>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )
              ) : !logs?.logs.length ? (
                <tr><td colSpan={8} className="p-4 text-muted">No records.</td></tr>
              ) : (
                logs.logs.map((l) => (
                  <tr key={l._id}>
                    <td className="text-nowrap">{fmtTime(l.createdAt)}</td>
                    <td className="text-start">{who(l.user)}</td>
                    <td>{TYPE_LABEL[l.type] || l.type}{l.channel && <div className="text-muted">{l.channel}</div>}</td>
                    <td className={`fw-bold ${l.crystals < 0 ? "text-danger" : "text-success"}`}>{l.crystals > 0 ? "+" : ""}{l.crystals.toLocaleString("en-US")}</td>
                    <td>{l.balance.toLocaleString("en-US")}</td>
                    <td>{l.other ? who(l.other) : l.coins ? `${l.coins.toLocaleString("en-US")} coins` : "—"}</td>
                    <td className="text-start">{l.note}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager total={(tab === "requests" ? reqs?.total : logs?.total) || 0} page={page} size={size} onPage={setPage} onSize={(s) => { setSize(s); setPage(1); }} />

      <Dialog open={Boolean(decline)} onClose={() => !busy && setDecline(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          Decline withdraw
          <IconButton sx={{ ml: "auto" }} onClick={() => setDecline(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {decline && (
          <DialogContent dividers>
            <p className="small mb-2">{who(decline.req.user)} · {decline.req.crystals.toLocaleString("en-US")} crystals ({usd(decline.req.usd)}). The crystals go back to the user.</p>
            <input className="form-control mb-2" maxLength={200} placeholder="Reason (shown to the user)" value={decline.reason} onChange={(e) => setDecline({ ...decline, reason: e.target.value })} />
            <button className="btn btn-danger w-100" disabled={busy || !decline.reason.trim()} onClick={() => handle(decline.req, "decline", decline.reason)}>{busy ? "Saving…" : "Decline"}</button>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={Boolean(adjust)} onClose={() => !busy && setAdjust(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          Add / take crystals
          <IconButton sx={{ ml: "auto" }} onClick={() => setAdjust(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {adjust && (
          <DialogContent dividers>
            <div className="btn-group w-100 mb-2" role="group">
              {(["add", "subtract"] as const).map((m) => (
                <button key={m} type="button" className={`btn btn-sm ${adjust.mode === m ? "btn-primary" : "btn-outline-primary"}`} onClick={() => setAdjust({ ...adjust, mode: m })}>{m === "add" ? "Add" : "Take"}</button>
              ))}
            </div>
            <input className="form-control mb-2" placeholder="Dream ID" value={adjust.dreamId} onChange={(e) => setAdjust({ ...adjust, dreamId: e.target.value })} />
            <input className="form-control mb-2" inputMode="numeric" placeholder="Crystals" value={adjust.crystals} onChange={(e) => setAdjust({ ...adjust, crystals: e.target.value.replace(/[^\d]/g, "") })} />
            <input className="form-control mb-2" maxLength={120} placeholder="Note (optional, shown in the user's records)" value={adjust.note} onChange={(e) => setAdjust({ ...adjust, note: e.target.value })} />
            <button className="btn btn-primary w-100" disabled={busy || !adjust.dreamId.trim() || !adjust.crystals} onClick={saveAdjust}>{busy ? "Saving…" : "Save"}</button>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

CrystalWithdraw.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default CrystalWithdraw;
