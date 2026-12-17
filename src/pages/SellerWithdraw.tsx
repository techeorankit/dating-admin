import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { FilterInput, Pager, fmtTime } from "@/component/guild/GuildUi";
import CrystalTabs from "@/component/salary/CrystalTabs";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type U = { _id: string; name: string; image?: string; uniqueId: string; specialId?: string; isBlock?: boolean };
type Pending = { _id: string; crystals: number; usd: number; paymentMethod: string; paymentDetails: Record<string, string>; createdAt: string };
type Seller = {
  user: U;
  sellerName: string;
  whatsapp: string;
  type: "super" | "normal";
  isActive: boolean;
  crystals: number;
  usd: number;
  receivedTotal: number;
  receivedMonth: number;
  hosts: number;
  paidCrystals: number;
  paidUsd: number;
  lastPaidAt: string | null;
  pending: Pending | null;
};
type Data = { crystalsPerDollar: number; summary: { sellers: number; crystals: number; usd: number; pending: number; pendingUsd: number; paidMonthUsd: number }; total: number; sellers: Seller[] };
type PayForm = { seller: Seller; crystals: string; method: string; reference: string; note: string };

const fmt = (n: number) => (n || 0).toLocaleString("en-US");
const usd = (n: number) => `$${(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const idOf = (u: U) => u.specialId || u.uniqueId;

/**
 * User Salary → Crystal Withdraw → Seller Withdraw: coin sellers hold the crystals hosts sent them (Withdraw With Super Coins
 * Seller in the app). The official team pays a seller for those crystals here (the crystals are taken and the payment is
 * recorded), or handles the seller's own Official Withdraw request from the app. Everything lands in Seller Withdraw History.
 */
const SellerWithdraw = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const editable = can("Salary", "Edit");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(50);
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pay, setPay] = useState<PayForm | null>(null);
  const [decline, setDecline] = useState<{ seller: Seller; reason: string } | null>(null);

  useEffect(() => {
    if (!canSee("Salary")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(() => {
    setLoading(true);
    apiInstanceFetch
      .get(`api/admin/royal/crystal/sellers?${new URLSearchParams({ q: query, page: String(page), limit: String(size) })}`)
      .then((res: any) => (res?.status ? setData(res.data) : setToast("error", res?.message || "Could not load sellers")))
      .catch((e: any) => setToast("error", e?.message || "Could not load sellers"))
      .finally(() => setLoading(false));
  }, [query, page, size]);
  useEffect(() => load(), [load]);

  const rate = data?.crystalsPerDollar || 4800;
  const entered = parseInt(pay?.crystals || "0", 10) || 0;

  const savePay = async () => {
    if (!pay) return;
    if (!window.confirm(`Pay ${pay.seller.user.name} ${usd(entered / rate)} for ${fmt(entered)} crystals? The crystals are taken from the seller.`)) return;
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.patch("api/admin/royal/crystal/sellerPay", { userId: pay.seller.user._id, crystals: pay.crystals, method: pay.method, reference: pay.reference, note: pay.note });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setPay(null);
        load();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  //the seller's own Official Withdraw request from the app
  const handle = async (s: Seller, action: "pay" | "decline", reason = "") => {
    if (!s.pending) return;
    if (action === "pay" && !window.confirm(`Mark ${usd(s.pending.usd)} to ${s.user.name} as paid? Pay them first by ${s.pending.paymentMethod}.`)) return;
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.patch("api/admin/royal/crystal/withdraw", { id: s.pending._id, action, reason });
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

  const s = data?.summary;
  return (
    <div className="userPage">
      <Title name="Seller Withdraw" />
      <CrystalTabs active="/SellerWithdraw" />
      <p className="small text-muted mb-3">
        Hosts withdraw their salary crystals with a super coins seller in the app; the seller accepts them in Coin Seller → Records → Received and gets wallet coins (rate in Salary Policy), or cancels and the crystals go back. Received counts accepted withdraws. Pay a seller for crystals they hold here, or handle their
        own withdraw request. 1 dollar = {fmt(rate)} crystals.
      </p>

      {s && (
        <div className="d-flex flex-wrap gap-3 mb-3">
          <div className="card shadow-sm px-3 py-2"><div className="small text-muted">Coin sellers</div><div className="fs-5 fw-bold">{s.sellers}</div></div>
          <div className="card shadow-sm px-3 py-2"><div className="small text-muted">Crystals held by sellers</div><div className="fs-5 fw-bold">{fmt(s.crystals)} <span className="fs-6 text-muted">≈ {usd(s.usd)}</span></div></div>
          <div className="card shadow-sm px-3 py-2"><div className="small text-muted">Requests waiting</div><div className={`fs-5 fw-bold ${s.pending ? "text-warning" : ""}`}>{s.pending} <span className="fs-6 text-muted">{usd(s.pendingUsd)}</span></div></div>
          <div className="card shadow-sm px-3 py-2"><div className="small text-muted">Paid this month</div><div className="fs-5 fw-bold text-success">{usd(s.paidMonthUsd)}</div></div>
        </div>
      )}

      <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
        <FilterInput label="Seller" placeholder="Name, Dream ID, shop" value={q} onChange={setQ} onEnter={() => { setQuery(q.trim()); setPage(1); }} />
        <button className="btn btn-sm btn-primary" onClick={() => { setQuery(q.trim()); setPage(1); }}>Search</button>
        <button className="btn btn-sm btn-light border rounded-circle ms-auto" onClick={load} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>

      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-center small">
            <thead className="table-light">
              <tr className="text-nowrap">
                <th className="text-start">Seller</th>
                <th>Type</th>
                <th>Crystals now</th>
                <th>From hosts (this month)</th>
                <th>From hosts (all)</th>
                <th>Paid to seller</th>
                <th>Request from app</th>
                {editable && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="p-4">Loading…</td></tr>
              ) : !data?.sellers.length ? (
                <tr><td colSpan={8} className="p-4 text-muted">No coin sellers. Add them in Coin Resellers (Agent).</td></tr>
              ) : (
                data.sellers.map((x) => (
                  <tr key={x.user._id}>
                    <td className="text-start">
                      <div className="d-flex align-items-center gap-2">
                        <img src={getImageUrl(x.user.image || "") || ""} alt="" width={36} height={36} className="rounded-circle border" style={{ objectFit: "cover" }} />
                        <div>
                          <div className="fw-semibold">{x.user.name}{x.user.isBlock && <span className="badge bg-danger ms-1">Blocked</span>}</div>
                          <div className="text-muted">ID {idOf(x.user)}{x.sellerName && ` · ${x.sellerName}`}{x.whatsapp && ` · WA ${x.whatsapp}`}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${x.type === "super" ? "bg-warning text-dark" : "bg-secondary"}`}>{x.type === "super" ? "Super seller" : "Seller"}</span>
                      {!x.isActive && <div className="text-danger">Paused</div>}
                    </td>
                    <td className="fw-bold">{fmt(x.crystals)}<div className="text-muted fw-normal">≈ {usd(x.usd)}</div></td>
                    <td>{fmt(x.receivedMonth)}</td>
                    <td>{fmt(x.receivedTotal)}<div className="text-muted">{x.hosts} host{x.hosts === 1 ? "" : "s"}</div></td>
                    <td>{usd(x.paidUsd)}<div className="text-muted">{x.lastPaidAt ? `last ${fmtTime(x.lastPaidAt)}` : "never"}</div></td>
                    <td className="text-start">
                      {x.pending ? (
                        <>
                          <span className="badge bg-warning text-dark">Pending</span> {fmt(x.pending.crystals)} · <b>{usd(x.pending.usd)}</b>
                          <div className="text-muted">{x.pending.paymentMethod} · {Object.entries(x.pending.paymentDetails || {}).map(([k, v]) => `${k}: ${v}`).join(", ")}</div>
                          <div className="text-muted">{fmtTime(x.pending.createdAt)}</div>
                        </>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    {editable && (
                      <td className="text-nowrap">
                        {x.pending ? (
                          <>
                            <button className="btn btn-sm btn-success me-1" disabled={busy} onClick={() => handle(x, "pay")}><i className="bi bi-check-lg me-1" />Paid</button>
                            <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => setDecline({ seller: x, reason: "" })}>Decline</button>
                          </>
                        ) : (
                          <button className="btn btn-sm btn-primary" disabled={busy || x.crystals <= 0} onClick={() => setPay({ seller: x, crystals: String(x.crystals), method: "", reference: "", note: "" })}>
                            <i className="bi bi-cash-coin me-1" />Withdraw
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
      <Pager total={data?.total || 0} page={page} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1); }} />

      <Dialog open={Boolean(pay)} onClose={() => !busy && setPay(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          Seller withdraw
          <IconButton sx={{ ml: "auto" }} onClick={() => setPay(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {pay && (
          <DialogContent dividers>
            <p className="small mb-2"><b>{pay.seller.user.name}</b> (ID {idOf(pay.seller.user)}) holds {fmt(pay.seller.crystals)} crystals ≈ {usd(pay.seller.usd)}.</p>
            <label className="form-label small fw-semibold mb-1">Crystals</label>
            <input className="form-control mb-1" inputMode="numeric" value={pay.crystals} onChange={(e) => setPay({ ...pay, crystals: e.target.value.replace(/[^\d]/g, "") })} />
            <div className="small mb-2">
              Amount to pay: <b className="text-success">{usd(entered / rate)}</b>
              <button type="button" className="btn btn-link btn-sm p-0 ms-2" onClick={() => setPay({ ...pay, crystals: String(pay.seller.crystals) })}>All</button>
            </div>
            <label className="form-label small fw-semibold mb-1">Paid by</label>
            <input className="form-control mb-2" maxLength={40} list="seller-pay-methods" placeholder="UPI, bank transfer, cash …" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} />
            <datalist id="seller-pay-methods">
              <option value="UPI" />
              <option value="Bank transfer" />
              <option value="Cash" />
              <option value="USDT" />
            </datalist>
            <label className="form-label small fw-semibold mb-1">Transaction / UTR number</label>
            <input className="form-control mb-2" maxLength={80} value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} />
            <input className="form-control mb-3" maxLength={200} placeholder="Note (optional)" value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} />
            <button className="btn btn-primary w-100" disabled={busy || entered <= 0 || entered > pay.seller.crystals || !pay.method.trim()} onClick={savePay}>
              {busy ? "Saving…" : entered > pay.seller.crystals ? "More than the seller holds" : `Pay ${usd(entered / rate)}`}
            </button>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={Boolean(decline)} onClose={() => !busy && setDecline(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          Decline request
          <IconButton sx={{ ml: "auto" }} onClick={() => setDecline(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {decline?.seller.pending && (
          <DialogContent dividers>
            <p className="small mb-2">{decline.seller.user.name} · {fmt(decline.seller.pending.crystals)} crystals ({usd(decline.seller.pending.usd)}). The crystals go back to the seller.</p>
            <input className="form-control mb-2" maxLength={200} placeholder="Reason (shown to the seller)" value={decline.reason} onChange={(e) => setDecline({ ...decline, reason: e.target.value })} />
            <button className="btn btn-danger w-100" disabled={busy || !decline.reason.trim()} onClick={() => handle(decline.seller, "decline", decline.reason)}>{busy ? "Saving…" : "Decline"}</button>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

SellerWithdraw.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default SellerWithdraw;
