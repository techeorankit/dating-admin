import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type Row = {
  _id: string | null;
  user: { _id: string; name?: string; image?: string; uniqueId?: string; specialId?: string } | null;
  type: "normal" | "super";
  name: string;
  parentAgency: string;
  whatsapp: string;
  discountRate: number;
  commissionRate: number;
  isActive: boolean;
  listed?: boolean; // shown in the app's Coins Seller List
  hasLicence: boolean;
  balanceEnabled: boolean;
  tradeEnabled: boolean;
  sellerCoins: number;
  tradeCoins: number;
  totalCoins: number; // Balance + Trade Account, only the switched-on ones
  createdAt: string | null;
};

type ResetAccount = "all" | "balance" | "trade";

type Form = { uniqueId: string; type: "normal" | "super"; whatsapp: string; discountRate: string; commissionRate: string; coins: string };

const EMPTY: Form = { uniqueId: "", type: "normal", whatsapp: "", discountRate: "0", commissionRate: "0", coins: "" };

const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

/**
 * Coin resellers ("Agent"): issue a seller licence to a Dream ID, load its coin stock, pause or edit it.
 * The seller sells from that stock in the app (Wallet → Coins Seller Management).
 */
const CoinSellers = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<Form | null>(null); // add dialog
  const [edit, setEdit] = useState<Row | null>(null); // edit dialog
  const [stock, setStock] = useState<{ row: Row; amount: string; note: string; account: "balance" | "trade" } | null>(null);
  // Reset dialog: "reset" sets the chosen account(s) to 0, "delete" removes an amount from one account
  const [remove, setRemove] = useState<Row | null>(null); // delete seller confirm
  const [reset, setReset] = useState<{ row: Row; mode: "reset" | "delete"; account: ResetAccount; amount: string; note: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!canSee("Coin Seller")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback((q = "") => {
    setLoading(true);
    apiInstanceFetch
      .get(`api/admin/royal/seller/list${q ? `?search=${encodeURIComponent(q)}` : ""}`)
      .then((res: any) => (res?.status ? setRows(res.data || []) : setToast("error", res?.message || "Could not load resellers")))
      .catch((e: any) => setToast("error", e?.message || "Could not load resellers"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => load(), [load]);

  const editable = can("Coin Seller", "Edit");
  const creatable = can("Coin Seller", "Create");
  const deletable = can("Coin Seller", "Delete");

  const register = async () => {
    if (!form) return;
    if (!form.uniqueId.trim()) return setToast("error", "Enter the user's Dream ID");
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.post("api/admin/royal/seller/register", {
        uniqueId: form.uniqueId,
        type: form.type,
        whatsapp: form.whatsapp,
        discountRate: Number(form.discountRate || 0),
        commissionRate: Number(form.commissionRate || 0),
        // the coins go to the Balance, which the app shows for every seller type and counts in the total
        initialBalance: Number(form.coins || 0),
      });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setForm(null);
        load(search.trim());
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const update = async (row: Row, fields: Record<string, unknown>) => {
    // sellers that only hold the role are addressed by user; the server creates their licence
    const target = row._id ? `id=${row._id}` : row.user?._id ? `userId=${row.user._id}` : "";
    if (!target) return setToast("error", "Seller not found.");
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.patch(`api/admin/royal/seller/update?${target}`, fields);
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setEdit(null);
        load(search.trim());
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const adjustStock = async (sign: 1 | -1) => {
    if (!stock?.row.user) return;
    const value = Math.round(Number(stock.amount || 0));
    if (!value || value < 0) return setToast("error", "Enter a positive amount");
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.patch("api/admin/royal/seller/trade", { userId: stock.row.user._id, amount: sign * value, note: stock.note, account: stock.account });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setStock(null);
        load(search.trim());
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const deleteSeller = async () => {
    if (!remove?.user) return;
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.delete(`api/admin/royal/seller/delete?userId=${remove.user._id}`);
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setRemove(null);
        load(search.trim());
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const resetCoins = async () => {
    if (!reset?.row.user) return;
    const amount = Math.round(Number(reset.amount || 0));
    if (reset.mode === "delete") {
      if (reset.account === "all") return setToast("error", "Choose Balance or Trade Account");
      if (!amount || amount < 0) return setToast("error", "Enter the coins to delete");
    }
    setBusy(true);
    try {
      const res: any =
        reset.mode === "delete"
          ? await apiInstanceFetch.patch("api/admin/royal/seller/trade", { userId: reset.row.user._id, amount: -amount, account: reset.account, note: reset.note || "Coins deleted by admin" })
          : await apiInstanceFetch.patch("api/admin/royal/seller/reset", { userId: reset.row.user._id, account: reset.account, note: reset.note });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setReset(null);
        load(search.trim());
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    const head = ["Dream ID", "Nickname", "Seller name", "Account type", "Balance", "Trade Account", "Total Balance", "WhatsApp", "Parent agency", "Discount %", "Commission %", "Active"];
    const lines = rows.map((r) =>
      [r.user?.specialId || r.user?.uniqueId, r.user?.name, r.name, r.type === "super" ? "Super" : "Supplier", r.sellerCoins, r.tradeCoins, r.totalCoins, r.whatsapp, r.parentAgency, r.discountRate, r.commissionRate, r.isActive ? "Yes" : "No"]
        .map(csvCell)
        .join(","),
    );
    const blob = new Blob(["﻿" + [head.map(csvCell).join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `coin-resellers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const field = (label: string, value: string, onChange: (v: string) => void, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="mb-2">
      <label className="form-label small fw-semibold mb-1">{label}</label>
      <input className="form-control" style={{ borderRadius: 22 }} value={value} onChange={(e) => onChange(e.target.value)} {...props} />
    </div>
  );

  return (
    <div className="userPage">
      <Title name="Coin Resellers (Agent)" />

      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <label className="fw-semibold small me-1">Dream ID</label>
        <input className="form-control form-control-sm" style={{ width: 220 }} placeholder="Enter Dream ID" value={search} onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && load(search.trim())} />
        <button className="btn btn-sm btn-info text-white" onClick={() => load(search.trim())}>
          <i className="bi bi-search me-1" />Search
        </button>
        <button className="btn btn-sm btn-outline-secondary" onClick={() => { setSearch(""); load(); }}>
          <i className="bi bi-arrow-clockwise me-1" />Reset
        </button>
      </div>

      <div className="d-flex gap-2 mb-2">
        {creatable && (
          <button className="btn btn-sm btn-primary" onClick={() => setForm({ ...EMPTY })}>
            <i className="bi bi-plus-lg me-1" />Add reseller
          </button>
        )}
        <button className="btn btn-sm btn-warning text-white" onClick={exportCsv} disabled={!rows.length}>
          <i className="bi bi-download me-1" />Export
        </button>
      </div>

      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-center">
            <thead className="table-light">
              <tr>
                <th>Dream ID</th>
                <th>Nickname</th>
                <th>Avatar</th>
                <th>Account type</th>
                <th title="Balance + Trade Account (only the switched-on ones); this is what the app shows">Total Balance</th>
                <th>WhatsApp</th>
                <th>Discount / Commission</th>
                <th>Active</th>
                <th title="Shown in the app's Coins Seller List">Seller List</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10} className="p-4">Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={10} className="p-4 text-muted">No coin resellers yet. Use “Add reseller”.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r._id || r.user?._id}>
                    <td>{r.user?.specialId || r.user?.uniqueId}</td>
                    <td>
                      <div>{r.user?.name}</div>
                      {r.name && r.name !== r.user?.name && <div className="small text-muted">{r.name}</div>}
                      {r.parentAgency && <div className="small text-muted">Agency: {r.parentAgency}</div>}
                    </td>
                    <td>{r.user?.image ? <img src={getImageUrl(r.user.image)} alt="" width={32} height={32} style={{ objectFit: "cover", borderRadius: 4 }} /> : "—"}</td>
                    <td>{r.type === "super" ? <span className="badge bg-warning text-dark">Super supplier</span> : <span className="badge bg-secondary">Supplier</span>}</td>
                    <td>
                      <div className="fw-bold text-success">{(r.totalCoins || 0).toLocaleString()}</div>
                      <div className="small text-muted">
                        {(() => {
                          // a Supplier never has the Trade Account in the app
                          const trade = r.tradeEnabled && r.type === "super";
                          return r.balanceEnabled && trade ? "Balance + Trade" : r.balanceEnabled ? "Balance only" : trade ? "Trade only" : "Both off";
                        })()}
                      </div>
                    </td>
                    <td>{r.whatsapp || "—"}</td>
                    <td className="small">{r.discountRate}% / {r.commissionRate}%</td>
                    <td>
                      <div className="form-check form-switch d-inline-block mb-0" title="Active: Coins Seller Management shows in the seller's app. Inactive: hidden and selling stops.">
                        <input className="form-check-input" type="checkbox" role="switch" checked={r.isActive} disabled={!editable || busy}
                          onChange={(e) => update(r, { isActive: e.target.checked })} aria-label="Active / Inactive" />
                      </div>
                      <div className={`small fw-semibold ${r.isActive ? "text-success" : "text-danger"}`}>{r.isActive ? "Active" : "Inactive"}</div>
                    </td>
                    <td>
                      <div className="form-check form-switch d-inline-block mb-0" title="Shown in the app's Coins Seller List. Off: hidden from the list, the seller can still sell.">
                        <input className="form-check-input" type="checkbox" role="switch" checked={r.listed !== false} disabled={!editable || busy || !r.isActive}
                          onChange={(e) => update(r, { listed: e.target.checked })} aria-label="Show in Coins Seller List" />
                      </div>
                      <div className={`small fw-semibold ${r.isActive && r.listed !== false ? "text-success" : "text-muted"}`}>
                        {!r.isActive ? "Hidden (inactive)" : r.listed !== false ? "Shown" : "Hidden"}
                      </div>
                    </td>
                    <td>
                      <div className="d-flex gap-1 justify-content-center">
                        {editable && <button className="btn btn-sm btn-outline-primary" onClick={() => setEdit({ ...r })}>Edit</button>}
                        {editable && <button className="btn btn-sm btn-outline-success" onClick={() => setStock({ row: r, amount: "", note: "", account: "balance" })}>Coins</button>}
                        {editable && <button className="btn btn-sm btn-outline-danger" onClick={() => setReset({ row: r, mode: "reset", account: "all", amount: "", note: "" })}>Reset</button>}
                        {deletable && <button className="btn btn-sm btn-danger" onClick={() => setRemove(r)}>Delete</button>}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="p-2 small text-muted text-end">Total {rows.length}</div>
      </div>

      {/* Register Official Coin Seller */}
      <Dialog open={Boolean(form)} onClose={() => !busy && setForm(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 4 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 1 }}>
          🪙 Register Official Coin Seller
          <IconButton sx={{ ml: "auto" }} onClick={() => setForm(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {form && (
          <DialogContent dividers>
            {field("User Dream ID", form.uniqueId, (v) => setForm({ ...form, uniqueId: v }), { placeholder: "e.g. 1022259", inputMode: "numeric" })}
            <div className="mb-2">
              <label className="form-label small fw-semibold mb-1">Account type</label>
              <select className="form-select" style={{ borderRadius: 22 }} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as Form["type"] })}>
                <option value="normal">Supplier (coin seller)</option>
                <option value="super">Super supplier (super coin seller)</option>
              </select>
              <div className="small text-muted mt-1 ms-2">
                {form.type === "super" ? "The app shows Balance and Trade Account." : "The app shows the Balance only."}
              </div>
            </div>
            {field("WhatsApp / Phone Number", form.whatsapp, (v) => setForm({ ...form, whatsapp: v }), { placeholder: "+971 50 1234567", maxLength: 30 })}
            <div className="row g-2">
              <div className="col-6">{field("Discount Rate (%)", form.discountRate, (v) => setForm({ ...form, discountRate: v }), { type: "number", min: 0, max: 100 })}</div>
              <div className="col-6">{field("Commission (%)", form.commissionRate, (v) => setForm({ ...form, commissionRate: v }), { type: "number", min: 0, max: 100 })}</div>
            </div>
            {field("Add Coins", form.coins, (v) => setForm({ ...form, coins: v.replace(/D/g, "") }), { inputMode: "numeric", placeholder: "e.g. 100000" })}
            <p className="small text-muted mb-1">
              Added to the seller&apos;s Balance. The app shows the total{form.type === "super" ? " (Balance + Trade Account)" : " (Balance)"}. The seller name is the user&apos;s nickname.
            </p>
            <button className="btn w-100 fw-bold mt-2" style={{ borderRadius: 22, background: "linear-gradient(90deg,#FF9800,#FFC107)", color: "#2b1a00" }} disabled={busy} onClick={register}>
              {busy ? "Issuing…" : "Confirm & Issue Seller License"}
            </button>
          </DialogContent>
        )}
      </Dialog>

      {/* Edit licence */}
      <Dialog open={Boolean(edit)} onClose={() => !busy && setEdit(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 4 } }}>
        <DialogTitle sx={{ fontWeight: 700 }}>Edit reseller · {edit?.user?.uniqueId}</DialogTitle>
        {edit && (
          <DialogContent dividers>
            <div className="mb-2">
              <label className="form-label small fw-semibold mb-1">Account type</label>
              <select className="form-select" style={{ borderRadius: 22 }} value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value as Row["type"] })}>
                <option value="normal">Supplier</option>
                <option value="super">Super supplier</option>
              </select>
            </div>
            {field("Seller / Exchange Name", edit.name, (v) => setEdit({ ...edit, name: v }), { maxLength: 60 })}
            {field("Parent Agency", edit.parentAgency, (v) => setEdit({ ...edit, parentAgency: v }), { maxLength: 60 })}
            {field("WhatsApp / Phone Number", edit.whatsapp, (v) => setEdit({ ...edit, whatsapp: v }), { maxLength: 30 })}
            <div className="row g-2">
              <div className="col-6">{field("Discount Rate (%)", String(edit.discountRate), (v) => setEdit({ ...edit, discountRate: Number(v) }), { type: "number", min: 0, max: 100 })}</div>
              <div className="col-6">{field("Commission (%)", String(edit.commissionRate), (v) => setEdit({ ...edit, commissionRate: Number(v) }), { type: "number", min: 0, max: 100 })}</div>
            </div>
            <label className="form-label small fw-semibold mb-1 mt-1">Shown in the app</label>
            <div className="d-flex gap-4 mb-1">
              {([["balanceEnabled", "Balance"], ["tradeEnabled", "Trade Account"]] as const).map(([key, label]) => (
                <div className="form-check" key={key}>
                  <input className="form-check-input" type="checkbox" id={`edit-${key}`} disabled={key === "tradeEnabled" && edit.type !== "super"}
                    checked={key === "tradeEnabled" && edit.type !== "super" ? false : edit[key]} onChange={(e) => setEdit({ ...edit, [key]: e.target.checked })} />
                  <label className="form-check-label small" htmlFor={`edit-${key}`}>
                    {label}
                    {key === "tradeEnabled" && edit.type !== "super" && <span className="text-muted"> (Super supplier only)</span>}
                  </label>
                </div>
              ))}
            </div>
            <button className="btn btn-primary w-100 mt-2" style={{ borderRadius: 22 }} disabled={busy}
              onClick={() => update(edit, { type: edit.type, name: edit.name, parentAgency: edit.parentAgency, whatsapp: edit.whatsapp, discountRate: edit.discountRate, commissionRate: edit.commissionRate, balanceEnabled: edit.balanceEnabled, tradeEnabled: edit.tradeEnabled })}>
              {busy ? "Saving…" : "Save"}
            </button>
          </DialogContent>
        )}
      </Dialog>

      {/* Stock top-up / take back */}
      <Dialog open={Boolean(stock)} onClose={() => !busy && setStock(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 4 } }}>
        <DialogTitle sx={{ fontWeight: 700 }}>Seller coins · {stock?.row.user?.name}</DialogTitle>
        {stock && (
          <DialogContent dividers>
            <p className="small mb-2">
              Total in the app: <strong className="text-success">{(stock.row.totalCoins || 0).toLocaleString()}</strong> coins
              <span className="text-muted">{stock.row.type === "super" ? " (Balance + Trade Account)" : " (Balance)"}</span>
            </p>
            {field("Add Coins", stock.amount, (v) => setStock({ ...stock, amount: v.replace(/\D/g, "") }), { inputMode: "numeric", placeholder: "e.g. 100000" })}
            <p className="small text-muted mb-2">Coins go to (or come back from) the seller&apos;s Balance, which is part of the total for every seller type.</p>
            {field("Note (payment reference)", stock.note, (v) => setStock({ ...stock, note: v }), { maxLength: 200 })}
            <div className="d-flex gap-2 mt-2">
              <button className="btn btn-success flex-fill" disabled={busy} onClick={() => adjustStock(1)}>Add coins</button>
              <button className="btn btn-outline-danger flex-fill" disabled={busy} onClick={() => adjustStock(-1)}>Take back</button>
            </div>
          </DialogContent>
        )}
      </Dialog>

      {/* Delete seller */}
      <Dialog open={Boolean(remove)} onClose={() => !busy && setRemove(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 4 } }}>
        <DialogTitle sx={{ fontWeight: 700 }}>Delete seller · {remove?.user?.name}</DialogTitle>
        {remove && (
          <DialogContent dividers>
            <p className="mb-2">
              <strong>{remove.user?.name}</strong> (ID {remove.user?.specialId || remove.user?.uniqueId}) will no longer be a coin seller: removed from the Coins Seller List,
              and Coins Seller Management disappears from the app.
            </p>
            {(remove.sellerCoins || 0) + (remove.tradeCoins || 0) > 0 && (
              <p className="small text-danger mb-2">
                Remaining seller coins are cleared: Balance {(remove.sellerCoins || 0).toLocaleString()}, Trade Account {(remove.tradeCoins || 0).toLocaleString()}.
              </p>
            )}
            <p className="small text-muted mb-2">The user&apos;s own wallet and account are not touched. They can be registered as a seller again later.</p>
            <div className="d-flex gap-2 mt-2">
              <button className="btn btn-outline-secondary flex-fill" disabled={busy} onClick={() => setRemove(null)}>Cancel</button>
              <button className="btn btn-danger flex-fill" disabled={busy} onClick={deleteSeller}>{busy ? "Deleting…" : "Delete seller"}</button>
            </div>
          </DialogContent>
        )}
      </Dialog>

      {/* Coin reset: back to 0 */}
      <Dialog open={Boolean(reset)} onClose={() => !busy && setReset(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 4 } }}>
        <DialogTitle sx={{ fontWeight: 700 }}>Coin reset · {reset?.row.user?.name}</DialogTitle>
        {reset && (
          <DialogContent dividers>
            <div className="btn-group w-100 mb-2" role="group">
              {([["reset", "Reset to 0"], ["delete", "Delete coins"]] as const).map(([m, label]) => (
                <button key={m} type="button" className={`btn btn-sm ${reset.mode === m ? "btn-danger" : "btn-outline-danger"}`}
                  onClick={() => setReset({ ...reset, mode: m, account: m === "delete" && reset.account === "all" ? "balance" : reset.account })}>
                  {label}
                </button>
              ))}
            </div>
            <div className="btn-group w-100 mb-2" role="group">
              {(["all", "balance", "trade"] as const)
                .filter((a) => reset.mode === "reset" || a !== "all")
                .map((a) => (
                  <button key={a} type="button" className={`btn btn-sm ${reset.account === a ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setReset({ ...reset, account: a })}>
                    {a === "all" ? "Both" : a === "balance" ? `Balance (${(reset.row.sellerCoins || 0).toLocaleString()})` : `Trade Account (${(reset.row.tradeCoins || 0).toLocaleString()})`}
                  </button>
                ))}
            </div>
            {reset.mode === "delete" ? (
              <>
                {field("Coins to delete", reset.amount, (v) => setReset({ ...reset, amount: v }), {
                  type: "number",
                  min: 1,
                  max: reset.account === "balance" ? reset.row.sellerCoins || 0 : reset.row.tradeCoins || 0,
                  placeholder: "e.g. 5000",
                })}
                <p className="small text-muted mb-2">
                  Removes only this many coins from the {reset.account === "balance" ? "Balance" : "Trade Account"}; the rest stays. Saved in the seller&apos;s records.
                </p>
              </>
            ) : (
            <p className="small mb-2">
              {(reset.account !== "trade" ? reset.row.sellerCoins || 0 : 0) + (reset.account !== "balance" ? reset.row.tradeCoins || 0 : 0) > 0 ? (
                <>
                  <strong className="text-danger">
                    {((reset.account !== "trade" ? reset.row.sellerCoins || 0 : 0) + (reset.account !== "balance" ? reset.row.tradeCoins || 0 : 0)).toLocaleString()}
                  </strong>{" "}
                  coins will be set to 0. The reset is saved in the seller&apos;s records and cannot be undone (add coins again if needed).
                </>
              ) : (
                <span className="text-muted">Already at 0.</span>
              )}
            </p>
            )}
            {field("Reason (optional)", reset.note, (v) => setReset({ ...reset, note: v }), { maxLength: 200, placeholder: "e.g. Licence closed" })}
            <button className="btn btn-danger w-100 mt-2" style={{ borderRadius: 22 }} disabled={busy} onClick={resetCoins}>
              {busy ? "Saving…" : reset.mode === "delete" ? "Delete coins" : "Reset coins to 0"}
            </button>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

CoinSellers.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default CoinSellers;
