import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { FilterInput, Pager, downloadCsv, fmtTime } from "@/component/guild/GuildUi";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type Currency = "coin" | "diamond" | "crystal";
type Mode = "add" | "subtract";
type WalletUser = { _id: string; name: string; image: string; uniqueId: string; specialId?: string; isBlock?: boolean; coin: number; diamonds: number; crystals: number };
type Log = { _id: string; user: { name: string; uniqueId: string; specialId?: string } | null; currency: Currency; mode: Mode; amount: number; before: number; after: number; note: string; by: string; createdAt: string };

const CUR: Record<Currency, { label: string; field: "coin" | "diamonds" | "crystals"; icon: string; color: string; bg: string }> = {
  coin: { label: "Coins", field: "coin", icon: "bi bi-coin", color: "#E69500", bg: "linear-gradient(135deg,#FFF4D6,#FFE29A)" },
  diamond: { label: "Diamonds", field: "diamonds", icon: "bi bi-gem", color: "#7B3FE4", bg: "linear-gradient(135deg,#F1E8FF,#D9C4FF)" },
  crystal: { label: "Crystals", field: "crystals", icon: "bi bi-diamond-half", color: "#1E88E5", bg: "linear-gradient(135deg,#E3F2FD,#B3DDFB)" },
};
const fmt = (n: number) => (n || 0).toLocaleString("en-US");

/**
 * User Salary → Salary User: find a user and add or take their coins, diamonds and crystals. Nothing goes below zero; coins
 * also show in the user's coin history and crystals in their crystal records; every change is listed below.
 */
const SalaryUser = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const editable = can("Salary", "Edit");
  const [dreamId, setDreamId] = useState("");
  const [user, setUser] = useState<WalletUser | null>(null);
  const [form, setForm] = useState<{ currency: Currency; mode: Mode; amount: string; note: string } | null>(null);
  const [busy, setBusy] = useState(false);
  //record
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [currency, setCurrency] = useState("");
  const [mode, setMode] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(50);
  const [data, setData] = useState<{ total: number; totals: Partial<Record<Currency, Record<Mode, number>>>; logs: Log[] } | null>(null);

  useEffect(() => {
    if (!canSee("Salary")) router.push("/not-authorized");
  }, [canSee, router]);

  const loadLogs = useCallback(() => {
    apiInstanceFetch
      .get(`api/admin/royal/wallet/logs?${new URLSearchParams({ q: query, currency, mode, from, to, page: String(page), limit: String(size) })}`)
      .then((res: any) => (res?.status ? setData(res.data) : setToast("error", res?.message || "Could not load the record")))
      .catch((e: any) => setToast("error", e?.message || "Could not load the record"));
  }, [query, currency, mode, from, to, page, size]);
  useEffect(() => loadLogs(), [loadLogs]);

  const find = (id = dreamId) => {
    if (!id.trim()) return;
    apiInstanceFetch
      .get(`api/admin/royal/wallet/user?dreamId=${encodeURIComponent(id.trim())}`)
      .then((res: any) => {
        if (!res?.status) {
          setUser(null);
          return setToast("error", res?.message || "Not found");
        }
        setUser(res.data);
        setForm(null);
      })
      .catch((e: any) => setToast("error", e?.message || "Failed"));
  };

  const save = async () => {
    if (!user || !form) return;
    const n = parseInt(form.amount, 10) || 0;
    if (!window.confirm(`${form.mode === "add" ? "Add" : "Take"} ${fmt(n)} ${CUR[form.currency].label.toLowerCase()} ${form.mode === "add" ? "to" : "from"} ${user.name}?`)) return;
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.patch("api/admin/royal/wallet/adjust", { dreamId: user._id, ...form });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setUser(res.data.user);
        setForm(null);
        loadLogs();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () =>
    data &&
    downloadCsv("salary-user-record", ["Date", "User", "Dream ID", "Currency", "Change", "Amount", "Before", "After", "Note", "By"], data.logs.map((l) => [fmtTime(l.createdAt), l.user?.name, l.user?.specialId || l.user?.uniqueId, CUR[l.currency].label, l.mode === "add" ? "Add" : "Take", l.amount, l.before, l.after, l.note, l.by]));

  return (
    <div className="userPage">
      <Title name="Salary User" />
      <p className="small text-muted mb-3">Find a user by Dream ID and add or take their coins, diamonds and crystals. A balance never goes below zero. Every change is kept in the record below.</p>

      <div className="card shadow-sm p-3 mb-3">
        <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
          <input className="form-control" style={{ maxWidth: 260 }} placeholder="Dream ID" value={dreamId} onChange={(e) => setDreamId(e.target.value)} onKeyDown={(e) => e.key === "Enter" && find()} />
          <button className="btn btn-primary" onClick={() => find()}><i className="bi bi-search me-1" />Find</button>
          {user && <button className="btn btn-light border" onClick={() => find(user.uniqueId)} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>}
        </div>

        {user && (
          <>
            <div className="d-flex align-items-center gap-3 mb-3">
              <img src={getImageUrl(user.image) || ""} alt="" width={56} height={56} className="rounded-circle border" style={{ objectFit: "cover" }} />
              <div>
                <div className="fw-bold fs-5">{user.name}{user.isBlock && <span className="badge bg-danger ms-2">Blocked</span>}</div>
                <div className="text-muted small">Dream ID {user.specialId || user.uniqueId}</div>
              </div>
            </div>

            <div className="row g-3">
              {(Object.keys(CUR) as Currency[]).map((c) => {
                const meta = CUR[c];
                const open = form?.currency === c;
                return (
                  <div className="col-md-4" key={c}>
                    <div className="rounded-3 p-3 h-100" style={{ background: meta.bg, border: open ? `2px solid ${meta.color}` : "2px solid transparent" }}>
                      <div className="d-flex align-items-center gap-2" style={{ color: meta.color }}>
                        <i className={meta.icon} style={{ fontSize: 22 }} />
                        <span className="fw-semibold">{meta.label}</span>
                      </div>
                      <div className="fw-bold my-2" style={{ fontSize: 26, color: "#222" }}>{fmt(user[meta.field])}</div>
                      {editable && (
                        <div className="d-flex gap-2">
                          <button className="btn btn-sm btn-success flex-fill" onClick={() => setForm({ currency: c, mode: "add", amount: "", note: "" })}><i className="bi bi-plus-lg me-1" />Add</button>
                          <button className="btn btn-sm btn-outline-danger flex-fill bg-white" disabled={!user[meta.field]} onClick={() => setForm({ currency: c, mode: "subtract", amount: "", note: "" })}><i className="bi bi-dash-lg me-1" />Take</button>
                        </div>
                      )}
                      {open && form && (
                        <div className="mt-3 bg-white rounded-3 p-2">
                          <div className="small fw-semibold mb-1">{form.mode === "add" ? "Add" : "Take"} {meta.label.toLowerCase()}</div>
                          <input className="form-control form-control-sm mb-1" inputMode="numeric" placeholder="Amount" autoFocus value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/[^\d]/g, "") })} />
                          {form.mode === "subtract" && (
                            <button type="button" className="btn btn-link btn-sm p-0 mb-1" onClick={() => setForm({ ...form, amount: String(user[meta.field] || 0) })}>All ({fmt(user[meta.field])})</button>
                          )}
                          <input className="form-control form-control-sm mb-2" maxLength={200} placeholder="Note (optional)" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
                          {form.amount && (
                            <div className="small text-muted mb-2">
                              After: <b>{fmt(form.mode === "add" ? user[meta.field] + Number(form.amount) : user[meta.field] - Number(form.amount))}</b>
                              {form.mode === "subtract" && Number(form.amount) > user[meta.field] && <span className="text-danger ms-1">more than the balance</span>}
                            </div>
                          )}
                          <div className="d-flex gap-2">
                            <button className={`btn btn-sm ${form.mode === "add" ? "btn-success" : "btn-danger"} flex-fill`} disabled={busy || !Number(form.amount) || (form.mode === "subtract" && Number(form.amount) > user[meta.field])} onClick={save}>
                              {busy ? "Saving…" : "Save"}
                            </button>
                            <button className="btn btn-sm btn-light border" onClick={() => setForm(null)}>Cancel</button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <h6 className="fw-bold mb-2">Record</h6>
      <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
        <FilterInput label="Dream ID" width={140} value={q} onChange={setQ} onEnter={() => { setQuery(q.trim()); setPage(1); }} />
        <select className="form-select form-select-sm" style={{ width: 140 }} value={currency} onChange={(e) => { setCurrency(e.target.value); setPage(1); }} aria-label="Currency">
          <option value="">All currencies</option>
          <option value="coin">Coins</option>
          <option value="diamond">Diamonds</option>
          <option value="crystal">Crystals</option>
        </select>
        <select className="form-select form-select-sm" style={{ width: 120 }} value={mode} onChange={(e) => { setMode(e.target.value); setPage(1); }} aria-label="Change">
          <option value="">Add + take</option>
          <option value="add">Added</option>
          <option value="subtract">Taken</option>
        </select>
        <div className="d-flex align-items-center gap-2">
          <input type="date" className="form-control form-control-sm" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="From" />
          <span className="small">to</span>
          <input type="date" className="form-control form-control-sm" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="To" />
        </div>
        <button className="btn btn-sm btn-primary" onClick={() => { setQuery(q.trim()); setPage(1); }}>Search</button>
        <button className="btn btn-sm btn-outline-secondary" onClick={exportCsv}><i className="bi bi-download me-1" />CSV</button>
        <button className="btn btn-sm btn-light border rounded-circle ms-auto" onClick={loadLogs} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>

      {data && (
        <div className="d-flex flex-wrap gap-3 mb-3">
          {(Object.keys(CUR) as Currency[]).map((c) => (
            <div key={c} className="card shadow-sm px-3 py-2">
              <div className="small text-muted">{CUR[c].label}</div>
              <div className="small"><span className="text-success fw-bold">+{fmt(data.totals[c]?.add || 0)}</span> · <span className="text-danger fw-bold">−{fmt(data.totals[c]?.subtract || 0)}</span></div>
            </div>
          ))}
        </div>
      )}

      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-center small">
            <thead className="table-light">
              <tr className="text-nowrap"><th>Date</th><th className="text-start">User</th><th>Currency</th><th>Change</th><th>Before</th><th>After</th><th className="text-start">Note</th><th>By</th></tr>
            </thead>
            <tbody>
              {!data ? (
                <tr><td colSpan={8} className="p-4">Loading…</td></tr>
              ) : !data.logs.length ? (
                <tr><td colSpan={8} className="p-4 text-muted">No changes yet.</td></tr>
              ) : (
                data.logs.map((l) => (
                  <tr key={l._id}>
                    <td className="text-nowrap">{fmtTime(l.createdAt)}</td>
                    <td className="text-start">
                      <button className="btn btn-link btn-sm p-0" onClick={() => l.user && (setDreamId(l.user.specialId || l.user.uniqueId), find(l.user.uniqueId))}>{l.user?.name || "—"}</button>
                      <div className="text-muted">{l.user?.specialId || l.user?.uniqueId}</div>
                    </td>
                    <td><i className={CUR[l.currency].icon} style={{ color: CUR[l.currency].color }} /> {CUR[l.currency].label}</td>
                    <td className={`fw-bold ${l.mode === "add" ? "text-success" : "text-danger"}`}>{l.mode === "add" ? "+" : "−"}{fmt(l.amount)}</td>
                    <td>{fmt(l.before)}</td>
                    <td>{fmt(l.after)}</td>
                    <td className="text-start">{l.note || "—"}</td>
                    <td className="text-muted">{l.by || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager total={data?.total || 0} page={page} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1); }} />
    </div>
  );
};

SalaryUser.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default SalaryUser;
