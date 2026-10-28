import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { Pager, fmtTime } from "@/component/guild/GuildUi";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type Period = "daily" | "weekly" | "monthly";
type StoreItem = { _id: string; name: string; image: string; category: string };
type MedalOpt = { _id: string; name: string; image: string; category: string };
type PrizeForm = { rank: number; items: { itemId: string; days: string }[]; coins: string; medalId: string; medalDays: string };
type Overview = { board: string; periods: { period: Period; isActive: boolean; ranks: number }[] }[];
type Result = { _id: string; board: string; period: string; from: string; to: string; paid: boolean; winners: { rank: number; userId: { name: string; uniqueId: string; specialId?: string } | null; score: number; given: string[] }[] };

const BOARDS: { key: string; label: string }[] = [
  { key: "lucky", label: "Lucky" },
  { key: "rich", label: "Rich" },
  { key: "charm", label: "Charm" },
  { key: "room", label: "Room" },
  { key: "play", label: "Play" },
  { key: "recharge", label: "Recharge" },
];
const PERIODS: Period[] = ["daily", "weekly", "monthly"];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const word: Record<Period, string> = { daily: "Day", weekly: "Week", monthly: "Month" };
const blank = (rank: number): PrizeForm => ({ rank, items: [], coins: "0", medalId: "", medalDays: "7" });

/**
 * Gifts & Store → Ranking Rewards: what the top 3 of each ranking (Lucky, Rich, Charm, Room, Play, Recharge) win for a day,
 * a week or a month — Mall items (frames, vehicles …), coins and a medal. When a period ends its top 3 are paid once,
 * automatically. The app shows these rewards, last period's winners and the time left (the icon next to Daily / Weekly / Monthly).
 */
const RankRewards = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const editable = can("Mall", "Edit");
  const [board, setBoard] = useState("rich");
  const [period, setPeriod] = useState<Period>("weekly");
  const [overview, setOverview] = useState<Overview>([]);
  const [isActive, setIsActive] = useState(false);
  const [prizes, setPrizes] = useState<PrizeForm[]>([blank(1), blank(2), blank(3)]);
  const [items, setItems] = useState<StoreItem[]>([]);
  const [medals, setMedals] = useState<MedalOpt[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [results, setResults] = useState<{ total: number; results: Result[] } | null>(null);
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!canSee("Mall")) router.push("/not-authorized");
  }, [canSee, router]);

  useEffect(() => {
    apiInstanceFetch.get("api/admin/royal/storeItem/list?start=1&limit=100").then((r: any) => r?.status && setItems((r.data || []).filter((i: StoreItem) => i.category !== "special_id"))).catch(() => null);
    apiInstanceFetch.get("api/admin/royal/medalCenter/medals").then((r: any) => r?.status && setMedals(r.data.medals || [])).catch(() => null);
  }, []);

  const loadOverview = useCallback(() => {
    apiInstanceFetch.get("api/admin/royal/rankReward/overview").then((r: any) => r?.status && setOverview(r.data)).catch(() => null);
  }, []);
  useEffect(() => loadOverview(), [loadOverview]);

  const load = useCallback(() => {
    setLoading(true);
    apiInstanceFetch
      .get(`api/admin/royal/rankReward?board=${board}&period=${period}`)
      .then((r: any) => {
        if (!r?.status) return setToast("error", r?.message || "Could not load");
        setIsActive(r.data.isActive);
        setPrizes(
          r.data.prizes.map((p: any) => ({
            rank: p.rank,
            items: (p.items || []).map((i: any) => ({ itemId: String(i.itemId || i._id), days: String(i.days) })),
            coins: String(p.coins || 0),
            medalId: p.medal?._id || "",
            medalDays: String(p.medal?.days ?? 7),
          })),
        );
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load"))
      .finally(() => setLoading(false));
  }, [board, period]);
  useEffect(() => load(), [load]);

  const loadResults = useCallback(() => {
    apiInstanceFetch
      .get(`api/admin/royal/rankReward/results?board=${board}&period=${period}&page=${page}&limit=10`)
      .then((r: any) => r?.status && setResults(r.data))
      .catch(() => null);
  }, [board, period, page]);
  useEffect(() => loadResults(), [loadResults]);

  const setPrize = (rank: number, patch: Partial<PrizeForm>) => setPrizes(prizes.map((p) => (p.rank === rank ? { ...p, ...patch } : p)));

  const save = async () => {
    if (isActive && !window.confirm(`Rewards for ${cap(board)} ${period} are ON. When a ${word[period].toLowerCase()} ends, its top 3 get these automatically. Save?`)) return;
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.patch("api/admin/royal/rankReward", { board, period, isActive, prizes });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        loadOverview();
        load();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const status = (b: string, p: Period) => overview.find((o) => o.board === b)?.periods.find((x) => x.period === p);
  const itemOf = (id: string) => items.find((i) => i._id === id);

  return (
    <div className="userPage">
      <Title name="Ranking Rewards" />
      <p className="small text-muted mb-3">
        Prizes for the top 3 of each ranking in the app. When a day / week / month ends, its top 3 get them automatically (once). The app shows them with the icon next to Daily · Weekly ·
        Monthly, along with last period&apos;s winners and the time left. A reward turned on now pays from the period running now.
      </p>

      <div className="d-flex flex-wrap gap-2 mb-2">
        {BOARDS.map((b) => (
          <button key={b.key} className={`btn btn-sm ${board === b.key ? "btn-primary" : "btn-outline-primary"}`} onClick={() => { setBoard(b.key); setPage(1); }}>
            {b.label}
            {PERIODS.some((p) => status(b.key, p)?.isActive) && <i className="bi bi-circle-fill text-success ms-1" style={{ fontSize: 8 }} />}
          </button>
        ))}
      </div>
      <div className="d-flex flex-wrap gap-2 mb-3 align-items-center">
        {PERIODS.map((p) => (
          <button key={p} className={`btn btn-sm ${period === p ? "btn-dark" : "btn-outline-dark"}`} onClick={() => { setPeriod(p); setPage(1); }}>
            {cap(p)} {status(board, p)?.isActive ? <span className="badge bg-success ms-1">On</span> : <span className="badge bg-light text-muted border ms-1">Off</span>}
          </button>
        ))}
        <label className="form-check form-switch ms-auto mb-0">
          <input type="checkbox" className="form-check-input" checked={isActive} disabled={!editable} onChange={(e) => setIsActive(e.target.checked)} />
          <span className="form-check-label fw-semibold">{isActive ? "Rewards on" : "Rewards off"}</span>
        </label>
      </div>

      {loading ? (
        <div className="p-3">Loading…</div>
      ) : (
        <div className="row g-3 mb-3">
          {prizes.map((p) => (
            <div className="col-lg-4" key={p.rank}>
              <div className="card shadow-sm h-100" style={{ borderTop: `4px solid ${["#F9A825", "#90A4AE", "#B87333"][p.rank - 1]}` }}>
                <div className="card-header fw-bold" style={{ background: "linear-gradient(90deg,#FFE082,#FFB300)" }}>
                  <i className="bi bi-trophy-fill me-1" />{word[period]} Top{p.rank}
                </div>
                <div className="card-body">
                  <label className="form-label small fw-semibold mb-1">Mall items</label>
                  {p.items.map((it, idx) => (
                    <div className="d-flex gap-1 mb-1 align-items-center" key={idx}>
                      {itemOf(it.itemId)?.image ? <img src={getImageUrl(itemOf(it.itemId)!.image) || ""} alt="" width={30} height={30} style={{ objectFit: "contain" }} /> : <span style={{ width: 30 }} />}
                      <select className="form-select form-select-sm" value={it.itemId} disabled={!editable} onChange={(e) => setPrize(p.rank, { items: p.items.map((x, j) => (j === idx ? { ...x, itemId: e.target.value } : x)) })} aria-label="Item">
                        <option value="">Choose an item</option>
                        {items.map((i) => <option key={i._id} value={i._id}>{i.category} · {i.name}</option>)}
                      </select>
                      <input className="form-control form-control-sm" style={{ width: 64 }} type="number" min={1} value={it.days} disabled={!editable} onChange={(e) => setPrize(p.rank, { items: p.items.map((x, j) => (j === idx ? { ...x, days: e.target.value } : x)) })} aria-label="Days" />
                      <span className="small">d</span>
                      {editable && <button className="btn btn-sm btn-link text-danger p-0" onClick={() => setPrize(p.rank, { items: p.items.filter((_, j) => j !== idx) })} aria-label="Remove item"><i className="bi bi-x-lg" /></button>}
                    </div>
                  ))}
                  {editable && p.items.length < 6 && <button className="btn btn-sm btn-outline-secondary mb-2" onClick={() => setPrize(p.rank, { items: [...p.items, { itemId: "", days: "7" }] })}><i className="bi bi-plus-lg me-1" />Item</button>}

                  <label className="form-label small fw-semibold mb-1 d-block">Coins</label>
                  <input className="form-control form-control-sm mb-2" type="number" min={0} value={p.coins} disabled={!editable} onChange={(e) => setPrize(p.rank, { coins: e.target.value })} />

                  <label className="form-label small fw-semibold mb-1">Medal</label>
                  <div className="d-flex gap-1">
                    <select className="form-select form-select-sm" value={p.medalId} disabled={!editable} onChange={(e) => setPrize(p.rank, { medalId: e.target.value })} aria-label="Medal">
                      <option value="">No medal</option>
                      {medals.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}
                    </select>
                    <input className="form-control form-control-sm" style={{ width: 64 }} type="number" min={0} value={p.medalDays} disabled={!editable || !p.medalId} onChange={(e) => setPrize(p.rank, { medalDays: e.target.value })} aria-label="Medal days" />
                    <span className="small align-self-center">d</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {editable && <button className="btn btn-primary px-4 mb-4" disabled={busy || loading} onClick={save}>{busy ? "Saving…" : `Save ${cap(board)} ${period}`}</button>}

      <h6 className="fw-bold mb-2">Paid {period} periods · {cap(board)}</h6>
      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-sm align-middle mb-0 small">
            <thead className="table-light"><tr><th>Period</th><th>Top1</th><th>Top2</th><th>Top3</th></tr></thead>
            <tbody>
              {!results?.results.length ? (
                <tr><td colSpan={4} className="p-3 text-center text-muted">Nothing paid yet.</td></tr>
              ) : (
                results.results.map((r) => (
                  <tr key={r._id}>
                    <td className="text-nowrap">{fmtTime(r.from).slice(0, 10)} → {fmtTime(r.to).slice(0, 10)}{!r.paid && <span className="badge bg-warning text-dark ms-1">paying</span>}</td>
                    {[1, 2, 3].map((rank) => {
                      const w = r.winners.find((x) => x.rank === rank);
                      return (
                        <td key={rank}>
                          {w?.userId ? <><b>{w.userId.name}</b> <span className="text-muted">({w.userId.specialId || w.userId.uniqueId})</span><div className="text-muted">{w.given.join(", ") || "—"}</div></> : "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager total={results?.total || 0} page={page} size={10} onPage={setPage} onSize={() => null} />
    </div>
  );
};

RankRewards.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default RankRewards;
