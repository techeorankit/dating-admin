import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type Seller = { _id: string; name?: string; image?: string; uniqueId?: string; specialId?: string; coin?: number; tradeCoins?: number; displayRoles?: string[] };

/** Coin sellers (role granted in Roles & Frames). Super sellers get a trade account the admin tops up here. */
const CoinSellers = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const [rows, setRows] = useState<Seller[]>([]);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState<Record<string, string>>({});
  const [note, setNote] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");

  useEffect(() => {
    if (!canSee("User Role")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(() => {
    setLoading(true);
    apiInstanceFetch
      .get("api/admin/royal/seller/list")
      .then((res: any) => (res?.status ? setRows(res.data || []) : setToast("error", res?.message || "Could not load sellers")))
      .catch((e: any) => setToast("error", e?.message || "Could not load sellers"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => load(), [load]);

  const adjust = async (s: Seller, sign: 1 | -1) => {
    const value = Math.round(Number(amount[s._id] || 0));
    if (!value || value < 0) return setToast("error", "Enter a positive amount");
    if (!window.confirm(`${sign > 0 ? "Add" : "Remove"} ${value} trade coins ${sign > 0 ? "to" : "from"} ${s.name}?`)) return;
    setBusy(s._id);
    try {
      const res: any = await apiInstanceFetch.patch("api/admin/royal/seller/trade", { userId: s._id, amount: sign * value, note: note[s._id] || "" });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setAmount({ ...amount, [s._id]: "" });
        load();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy("");
    }
  };

  const editable = can("User Role", "Edit");

  return (
    <div className="userPage">
      <Title name="Coin Sellers" />
      <p className="text-muted small">
        Give users the <strong>Coin seller</strong> or <strong>Super coin seller</strong> role in Roles &amp; Frames. Sellers send coins to customers from their balance in the app
        (Coins Seller Management); super sellers can also send from the trade account you fund here. Every change is recorded.
      </p>
      <div className="card p-3 shadow-sm">
        {loading ? (
          <div className="text-center p-4">Loading…</div>
        ) : rows.length === 0 ? (
          <div className="text-center p-4 text-muted">No coin sellers yet.</div>
        ) : (
          <table className="table table-sm align-middle">
            <thead>
              <tr>
                <th>Seller</th>
                <th>Type</th>
                <th>Balance</th>
                <th>Trade account</th>
                <th>Adjust trade coins</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const isSuper = (s.displayRoles || []).includes("super_coin_seller");
                return (
                  <tr key={s._id}>
                    <td>
                      <div className="d-flex align-items-center gap-2">
                        {s.image ? <img src={getImageUrl(s.image)} alt="" width={32} height={32} style={{ borderRadius: "50%", objectFit: "cover" }} /> : null}
                        <div>
                          <div className="fw-semibold">{s.name}</div>
                          <div className="small text-muted">ID {s.specialId || s.uniqueId}</div>
                        </div>
                      </div>
                    </td>
                    <td>{isSuper ? <span className="badge bg-warning text-dark">Super</span> : <span className="badge bg-secondary">Normal</span>}</td>
                    <td>{(s.coin || 0).toLocaleString()}</td>
                    <td>{isSuper ? (s.tradeCoins || 0).toLocaleString() : "—"}</td>
                    <td>
                      {isSuper && editable ? (
                        <div className="d-flex gap-1 flex-wrap">
                          <input className="form-control form-control-sm" style={{ width: 120 }} type="number" min={1} placeholder="Coins"
                            value={amount[s._id] || ""} onChange={(e) => setAmount({ ...amount, [s._id]: e.target.value })} />
                          <input className="form-control form-control-sm" style={{ width: 160 }} placeholder="Note (payment ref)"
                            value={note[s._id] || ""} onChange={(e) => setNote({ ...note, [s._id]: e.target.value })} />
                          <button className="btn btn-sm btn-success" disabled={busy === s._id} onClick={() => adjust(s, 1)}>Add</button>
                          <button className="btn btn-sm btn-outline-danger" disabled={busy === s._id} onClick={() => adjust(s, -1)}>Remove</button>
                        </div>
                      ) : (
                        <span className="small text-muted">{isSuper ? "View only" : "Uses own balance"}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

CoinSellers.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default CoinSellers;
