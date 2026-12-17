import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type Level = { level: number; days: number; hours: number; target: number; hostSalary: number; agencySalary: number; bdSalary: number; totalSalary: number };
type Policy = { _id: string; type: "live" | "audio"; title: string; levels: Level[]; rules: string[]; isActive: boolean };
type Row = Record<"days" | "hours" | "target" | "hostSalary" | "agencySalary" | "bdSalary", string>;
type Settings = { crystalsPerDollar: string; coinsPerCrystal: string; sellerCoinsPerCrystal: string; minCrystalWithdraw: string; minCrystalTransfer: string; minCrystalRecharge: string; crystalWithdrawFromDay: string; crystalWithdrawTips: string; salaryAutoPay: boolean; salaryPaysHost: boolean; withdrawNeedsAgency: boolean };

//column colours of the client's poster
const COLS: { key: keyof Row; label: string; sub: string; color: string }[] = [
  { key: "days", label: "Days", sub: "on air", color: "#ff3d9a" },
  { key: "hours", label: "Hours", sub: "a day", color: "#ff3d9a" },
  { key: "target", label: "Host target", sub: "gift coins", color: "#20b85a" },
  { key: "hostSalary", label: "Host salary", sub: "$", color: "#1e6bff" },
  { key: "agencySalary", label: "Agency salary", sub: "$", color: "#c9a400" },
  { key: "bdSalary", label: "BD salary", sub: "$", color: "#e53935" },
];
const toRow = (l: Level): Row => ({ days: String(l.days), hours: String(l.hours), target: String(l.target), hostSalary: String(l.hostSalary), agencySalary: String(l.agencySalary), bdSalary: String(l.bdSalary) });
const usd = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
//Indian grouping like the poster: 27,85,28,000
const inr = (n: number) => n.toLocaleString("en-IN");

/**
 * User Salary → Salary Policy: the live-host and audio-host tables (level, days on air with at least N hours, host target in gift
 * coins, host / agency / BD salary in dollars), the policy points, and the crystal rates. A host's agency type (Voice / Live)
 * picks the table; salaries are paid in crystals at the start of the next month.
 */
const SalaryPolicy = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const editable = can("Salary", "Edit");
  const [type, setType] = useState<"live" | "audio">("live");
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [rules, setRules] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [active, setActive] = useState(true);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!canSee("Salary")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([apiInstanceFetch.get("api/admin/royal/salary/policies"), apiInstanceFetch.get("api/admin/royal/salary/settings")])
      .then(([p, s]: any[]) => {
        if (!p?.status) return setToast("error", p?.message || "Could not load the policy");
        setPolicies(p.data || []);
        if (s?.status) setSettings({ crystalsPerDollar: String(s.data.crystalsPerDollar), coinsPerCrystal: String(s.data.coinsPerCrystal), sellerCoinsPerCrystal: String(s.data.sellerCoinsPerCrystal ?? 1), minCrystalWithdraw: String(s.data.minCrystalWithdraw), minCrystalTransfer: String(s.data.minCrystalTransfer), minCrystalRecharge: String(s.data.minCrystalRecharge), crystalWithdrawFromDay: String(s.data.crystalWithdrawFromDay), crystalWithdrawTips: s.data.crystalWithdrawTips || "", salaryAutoPay: s.data.salaryAutoPay, salaryPaysHost: s.data.salaryPaysHost === true, withdrawNeedsAgency: s.data.withdrawNeedsAgency !== false });
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load the policy"))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => load(), [load]);

  //the form follows the chosen table
  useEffect(() => {
    const p = policies.find((x) => x.type === type);
    setRows(p ? p.levels.map(toRow) : []);
    setRules(p ? [...p.rules] : []);
    setTitle(p?.title || "");
    setActive(p?.isActive !== false);
  }, [policies, type]);

  const setCell = (i: number, key: keyof Row, value: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [key]: value.replace(/[^\d.]/g, "") } : r)));
  const addLevel = () => {
    const last = rows[rows.length - 1];
    setRows([...rows, last ? { ...last, target: String((Number(last.target) || 0) * 2) } : { days: "25", hours: "2", target: "20000", hostSalary: "0", agencySalary: "0", bdSalary: "0" }]);
  };
  const total = (r: Row) => (Number(r.hostSalary) || 0) + (Number(r.agencySalary) || 0) + (Number(r.bdSalary) || 0);

  const save = async () => {
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.patch(`api/admin/royal/salary/policy?type=${type}`, { title, isActive: active, rules: rules.filter((r) => r.trim()), levels: rows });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) setPolicies(policies.map((p) => (p.type === type ? res.data : p)));
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const saveSettings = async () => {
    if (!settings) return;
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.patch("api/admin/royal/salary/settings", settings);
      setToast(res?.status ? "success" : "error", res?.message || "Done");
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const theme = type === "live" ? { head: "linear-gradient(90deg,#1a0b6e,#c2185b)", ring: "#ffb300" } : { head: "linear-gradient(90deg,#8e0e6a,#ff2fa0)", ring: "#ffb300" };
  const sums = rows.reduce((s, r) => ({ host: s.host + (Number(r.hostSalary) || 0), agency: s.agency + (Number(r.agencySalary) || 0), bd: s.bd + (Number(r.bdSalary) || 0) }), { host: 0, agency: 0, bd: 0 });

  return (
    <div className="userPage">
      <Title name="Salary Policy" />
      <p className="small text-muted mb-3">
        A host reaches a level in a month when they received the <b>host target</b> in gift coins and were on air at least <b>hours</b> a day on at least <b>days</b> days
        (audio: party-room mic time, live: live-stream time). The highest level reached is paid on the 1st of the next month: the host, their agency owner and the agency&apos;s BD
        get their salary in crystals. The agency&apos;s Type (Voice / Live, in Guild information) picks the table.
      </p>

      <div className="d-flex gap-2 mb-3">
        {(["live", "audio"] as const).map((t) => (
          <button key={t} className={`btn btn-sm ${type === t ? "btn-primary" : "btn-outline-primary"}`} onClick={() => setType(t)}>
            {t === "live" ? "Live host" : "Audio (chat room) host"}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="p-4">Loading…</div>
      ) : (
        <div className="row g-3">
          <div className="col-xl-9">
            <div className="card shadow-sm overflow-hidden" style={{ border: `3px solid ${theme.ring}`, borderRadius: 16 }}>
              <div className="p-3 text-white d-flex flex-wrap align-items-center gap-2" style={{ background: theme.head }}>
                <i className="bi bi-trophy-fill fs-4" style={{ color: theme.ring }} />
                <input className="form-control form-control-sm fw-bold text-uppercase" style={{ maxWidth: 360, background: "rgba(255,255,255,.12)", color: "#fff", borderColor: "rgba(255,255,255,.35)" }} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} disabled={!editable} aria-label="Policy title" />
                <label className="form-check form-switch ms-auto mb-0 small">
                  <input type="checkbox" className="form-check-input" checked={active} onChange={(e) => setActive(e.target.checked)} disabled={!editable} />
                  <span className="form-check-label">{active ? "Salary on" : "Salary off"}</span>
                </label>
              </div>
              <div className="table-responsive">
                <table className="table table-sm align-middle text-center mb-0 small" style={{ minWidth: 860 }}>
                  <thead>
                    <tr className="text-nowrap">
                      <th style={{ background: "#ffd400" }}>Level</th>
                      {COLS.map((c) => (
                        <th key={c.key} style={{ background: c.color, color: "#fff" }}>{c.label}<div className="fw-normal" style={{ fontSize: 11 }}>{c.sub}</div></th>
                      ))}
                      <th style={{ background: "#8e24ff", color: "#fff" }}>Total salary<div className="fw-normal" style={{ fontSize: 11 }}>$</div></th>
                      {editable && <th />}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i}>
                        <td className="fw-bold" style={{ background: "#fff6bf" }}>{i + 1} <i className="bi bi-gem text-warning" /></td>
                        {COLS.map((c) => (
                          <td key={c.key} style={{ background: `${c.color}14` }}>
                            <input className="form-control form-control-sm text-center" style={{ minWidth: c.key === "target" ? 110 : 64 }} inputMode="decimal" value={r[c.key]} onChange={(e) => setCell(i, c.key, e.target.value)} disabled={!editable} aria-label={`Level ${i + 1} ${c.label}`} />
                            {c.key === "target" && <div className="text-muted" style={{ fontSize: 10 }}>{inr(Number(r.target) || 0)}</div>}
                          </td>
                        ))}
                        <td className="fw-bold" style={{ background: "#8e24ff14" }}>{usd(total(r))}</td>
                        {editable && (
                          <td><button className="btn btn-sm btn-outline-danger" onClick={() => setRows(rows.filter((_, j) => j !== i))} disabled={rows.length <= 1} aria-label={`Remove level ${i + 1}`}><i className="bi bi-x-lg" /></button></td>
                        )}
                      </tr>
                    ))}
                    <tr className="fw-bold">
                      <td colSpan={4} className="text-end text-muted">All levels</td>
                      <td>{usd(sums.host)}</td>
                      <td>{usd(sums.agency)}</td>
                      <td>{usd(sums.bd)}</td>
                      <td>{usd(sums.host + sums.agency + sums.bd)}</td>
                      {editable && <td />}
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="p-3 border-top">
                <h6 className="fw-bold">Policy points (shown with the table)</h6>
                {rules.map((r, i) => (
                  <div className="d-flex gap-2 mb-2" key={i}>
                    <span className="badge rounded-circle bg-warning text-dark align-self-start mt-1" style={{ width: 26, height: 26, lineHeight: "18px" }}>{i + 1}</span>
                    <textarea className="form-control form-control-sm" rows={2} maxLength={400} value={r} onChange={(e) => setRules(rules.map((x, j) => (j === i ? e.target.value : x)))} disabled={!editable} />
                    {editable && <button className="btn btn-sm btn-outline-danger align-self-start" onClick={() => setRules(rules.filter((_, j) => j !== i))} aria-label={`Remove point ${i + 1}`}><i className="bi bi-x-lg" /></button>}
                  </div>
                ))}
                {editable && (
                  <div className="d-flex flex-wrap gap-2 mt-2">
                    <button className="btn btn-sm btn-outline-secondary" onClick={addLevel}><i className="bi bi-plus-lg me-1" />Level</button>
                    <button className="btn btn-sm btn-outline-secondary" onClick={() => setRules([...rules, ""])} disabled={rules.length >= 10}><i className="bi bi-plus-lg me-1" />Point</button>
                    <button className="btn btn-primary btn-sm ms-auto px-4" disabled={busy} onClick={save}>{busy ? "Saving…" : `Save ${type === "live" ? "live" : "audio"} policy`}</button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="col-xl-3">
            {settings && (
              <div className="card shadow-sm p-3">
                <h6 className="fw-bold mb-3">Crystals</h6>
                <label className="form-label small fw-semibold mb-1">Crystals per 1 dollar</label>
                <input className="form-control mb-1" type="number" min={1} value={settings.crystalsPerDollar} onChange={(e) => setSettings({ ...settings, crystalsPerDollar: e.target.value })} disabled={!editable} />
                <div className="small text-muted mb-2">Salaries are paid in crystals at this rate.</div>
                <label className="form-label small fw-semibold mb-1">Recharge By Salary: coins per crystal</label>
                <input className="form-control mb-1" type="number" min={0} step="0.01" value={settings.coinsPerCrystal} onChange={(e) => setSettings({ ...settings, coinsPerCrystal: e.target.value })} disabled={!editable} />
                <div className="small text-muted mb-2">0 turns Recharge By Salary off.</div>
                <label className="form-label small fw-semibold mb-1">Withdraw With Super Coins Seller: coins per crystal</label>
                <input className="form-control mb-1" type="number" min={0} step="0.01" value={settings.sellerCoinsPerCrystal} onChange={(e) => setSettings({ ...settings, sellerCoinsPerCrystal: e.target.value })} disabled={!editable} />
                <div className="small text-muted mb-2">Crystals a user withdraws to a super coins seller wait in the seller&apos;s app (Records → Received). When the seller accepts, the crystals become this many wallet coins each for the seller; cancel gives the crystals back to the user. 0 stops new seller withdrawals.</div>
                <label className="form-label small fw-semibold mb-1">Official Withdraw minimum (crystals)</label>
                <input className="form-control mb-2" type="number" min={1} value={settings.minCrystalWithdraw} onChange={(e) => setSettings({ ...settings, minCrystalWithdraw: e.target.value })} disabled={!editable} />
                <label className="form-label small fw-semibold mb-1">Seller / agent withdraw minimum (crystals)</label>
                <input className="form-control mb-2" type="number" min={1} value={settings.minCrystalTransfer} onChange={(e) => setSettings({ ...settings, minCrystalTransfer: e.target.value })} disabled={!editable} />
                <label className="form-label small fw-semibold mb-1">Recharge By Salary minimum (crystals)</label>
                <input className="form-control mb-2" type="number" min={1} value={settings.minCrystalRecharge} onChange={(e) => setSettings({ ...settings, minCrystalRecharge: e.target.value })} disabled={!editable} />
                <label className="form-label small fw-semibold mb-1">Official Withdraw opens on day</label>
                <input className="form-control mb-1" type="number" min={1} max={28} value={settings.crystalWithdrawFromDay} onChange={(e) => setSettings({ ...settings, crystalWithdrawFromDay: e.target.value })} disabled={!editable} />
                <div className="small text-muted mb-2">Day of the month (India time) from which users can ask. 1 = any day; 15 = from the 15th.</div>
                <label className="form-label small fw-semibold mb-1">Kind tips (Official Withdraw screen)</label>
                <textarea className="form-control mb-1" rows={4} maxLength={2000} value={settings.crystalWithdrawTips} onChange={(e) => setSettings({ ...settings, crystalWithdrawTips: e.target.value })} disabled={!editable} />
                <div className="small text-muted mb-2">One tip per line. The opening day and the minimum are added on top automatically.</div>
                <label className="form-check form-switch small mb-3">
                  <input type="checkbox" className="form-check-input" checked={settings.salaryAutoPay} onChange={(e) => setSettings({ ...settings, salaryAutoPay: e.target.checked })} disabled={!editable} />
                  <span className="form-check-label">Pay last month automatically on the 1st</span>
                </label>
                <label className="form-check form-switch small mb-1">
                  <input type="checkbox" className="form-check-input" checked={settings.salaryPaysHost} onChange={(e) => setSettings({ ...settings, salaryPaysHost: e.target.checked })} disabled={!editable} />
                  <span className="form-check-label">Also pay the host&apos;s salary from the chart</span>
                </label>
                <div className="small text-muted mb-3">
                  Every gift gives the receiver the same number of crystals right away (self gifts too), so by default the monthly payout gives the
                  host nothing more. Agency owners and BDs are always paid their chart salary. Turn this on only if hosts should get the chart salary on top.
                </div>
                <div className="small text-muted mb-3">Withdraw is available after a user creates or joins an agency.</div>
                {editable && <button className="btn btn-primary w-100" disabled={busy} onClick={saveSettings}>{busy ? "Saving…" : "Save"}</button>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

SalaryPolicy.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default SalaryPolicy;
