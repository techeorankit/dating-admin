import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { FilterInput, Pager, fmtTime } from "@/component/guild/GuildUi";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type GameKey = "food" | "fruit" | "race";
type Option = { key: string; label: string; emoji: string; image: string; mult: number | string; weight: number | string };
type DayStats = { day: string; bet: number; won: number; profit: number; players: number; bets: number };
type Game = {
  key: GameKey;
  name: string;
  isActive: boolean;
  betSec: number | string;
  showSec: number | string;
  chips: (number | string)[];
  maxBetPerRound: number | string;
  options: Option[];
  odds: { chance: number; rtp: number }[];
  today: DayStats;
};
type Round = { id: string; startAt: string; result: { label: string; emoji: string; mult: number } | null; totalBet: number; totalPayout: number; bets: number };
type Bet = { _id: string; at: string; user: { name: string; uniqueId: string } | null; round: string; pick: string; result: string | null; amount: number; mult: number; won: number; settled: boolean };

const ABOUT: Record<GameKey, string> = {
  food: "A wheel of 8 dishes. Players bet on dishes; the wheel stops on one and its bets pay the multiplier.",
  fruit: "Three boxes. Players bet on a box; the wheel lands on one and its bets pay the multiplier.",
  race: "A car race of 8 cars. Players bet on cars; the winning car's bets pay the multiplier.",
};
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const pct = (n: number) => `${n.toFixed(n >= 10 ? 1 : 2)}%`;

/** odds as they would be with the form's weights (before saving) */
const oddsOf = (options: Option[]) => {
  const total = options.reduce((s, o) => s + Math.max(0, Number(o.weight) || 0), 0);
  return options.map((o) => {
    const chance = total > 0 ? (Math.max(0, Number(o.weight) || 0) / total) * 100 : 0;
    return { chance, rtp: (chance * (Number(o.mult) || 0)) };
  });
};

/**
 * Games: Food Carnival, Fruit Spin and Turbo Race — on/off, round timing, chips, each option's name / picture / multiplier /
 * chance, and today's bets, payouts and profit, the last rounds and every bet.
 */
const Games = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const editable = can("Games", "Edit");
  const [games, setGames] = useState<Game[]>([]);
  const [key, setKey] = useState<GameKey>("food");
  const [form, setForm] = useState<Game | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"settings" | "rounds" | "bets" | "report">("settings");
  const [rounds, setRounds] = useState<{ total: number; rounds: Round[] }>({ total: 0, rounds: [] });
  const [bets, setBets] = useState<{ total: number; bets: Bet[] }>({ total: 0, bets: [] });
  const [report, setReport] = useState<DayStats[]>([]);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [dreamId, setDreamId] = useState("");

  useEffect(() => {
    if (!canSee("Games")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(() => {
    apiInstanceFetch
      .get("api/admin/royal/games")
      .then((res: any) => (res?.status ? setGames(res.data || []) : setToast("error", res?.message || "Could not load the games")))
      .catch((e: any) => setToast("error", e?.message || "Could not load the games"));
  }, []);
  useEffect(() => load(), [load]);
  useEffect(() => {
    const g = games.find((x) => x.key === key);
    if (g) setForm(JSON.parse(JSON.stringify(g)));
  }, [games, key]);

  const loadList = useCallback(() => {
    if (tab === "rounds")
      apiInstanceFetch.get(`api/admin/royal/games/rounds?key=${key}&start=${page}&limit=${size}`).then((res: any) => res?.status && setRounds(res.data)).catch(() => null);
    if (tab === "bets")
      apiInstanceFetch
        .get(`api/admin/royal/games/bets?key=${key}&start=${page}&limit=${size}&dreamId=${encodeURIComponent(dreamId.trim())}`)
        .then((res: any) => res?.status && setBets(res.data))
        .catch(() => null);
    if (tab === "report") apiInstanceFetch.get(`api/admin/royal/games/stats?key=${key}&days=14`).then((res: any) => res?.status && setReport(res.data || [])).catch(() => null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, key, page, size]);
  useEffect(() => loadList(), [loadList]);

  const call = async (fn: () => Promise<any>, after?: (data: any) => void) => {
    setBusy(true);
    try {
      const res: any = await fn();
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) after?.(res.data);
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const save = (patch?: Partial<Game>) => {
    if (!form) return;
    const body = { ...form, ...patch };
    call(
      () =>
        apiInstanceFetch.patch("api/admin/royal/games", {
          key: body.key,
          name: body.name,
          isActive: body.isActive,
          betSec: Number(body.betSec),
          showSec: Number(body.showSec),
          maxBetPerRound: Number(body.maxBetPerRound) || 0,
          chips: body.chips.map(Number).filter((c) => c > 0),
          options: body.options.map((o) => ({ ...o, mult: Number(o.mult), weight: Number(o.weight) })),
        }),
      load,
    );
  };

  const setOpt = (i: number, patch: Partial<Option>) => form && setForm({ ...form, options: form.options.map((o, j) => (j === i ? { ...o, ...patch } : o)) });
  const upload = (i: number, file: File) => {
    const data = new FormData();
    data.append("image", file);
    call(() => apiInstanceFetch.post("api/admin/royal/games/image", data), (d) => setOpt(i, { image: d.path }));
  };

  const odds = form ? oddsOf(form.options) : [];
  const avgRtp = odds.length ? odds.reduce((s, o) => s + o.rtp, 0) / odds.length : 0;

  return (
    <div className="userPage">
      <Title name="Games" />
      <p className="small text-muted mb-3">
        The round games in the app (party room → Games). A round is <b>betting time</b> then <b>result time</b>; the server picks the result by the chances below and pays winning
        bets <b>bet × multiplier</b>. Return to players (RTP) of an option = chance × multiplier; under 100% the house keeps the rest.
      </p>

      <div className="d-flex flex-wrap gap-2 mb-3">
        {games.map((g) => (
          <button key={g.key} className={`btn btn-sm ${key === g.key ? "btn-primary" : "btn-outline-primary"}`} onClick={() => (setKey(g.key), setPage(1))}>
            {g.name} <span className={`badge ms-1 ${g.isActive ? "bg-success" : "bg-secondary"}`}>{g.isActive ? "On" : "Off"}</span>
          </button>
        ))}
      </div>

      {form && (
        <>
          <div className="row g-3 mb-3">
            {[
              ["Bets today", fmt(form.today.bet)],
              ["Paid to winners", fmt(form.today.won)],
              ["Profit today", fmt(form.today.profit)],
              ["Players today", fmt(form.today.players)],
            ].map(([label, value]) => (
              <div className="col-6 col-md-3" key={label}>
                <div className="card shadow-sm p-3 h-100">
                  <div className="small text-muted">{label}</div>
                  <div className={`fs-5 fw-bold ${label === "Profit today" && form.today.profit < 0 ? "text-danger" : ""}`}>{value}</div>
                </div>
              </div>
            ))}
          </div>

          <ul className="nav nav-tabs mb-3">
            {(["settings", "rounds", "bets", "report"] as const).map((t) => (
              <li className="nav-item" key={t}>
                <button className={`nav-link ${tab === t ? "active" : ""}`} onClick={() => (setTab(t), setPage(1))}>
                  {{ settings: "Settings", rounds: "Rounds", bets: "Bets", report: "Daily report" }[t]}
                </button>
              </li>
            ))}
          </ul>

          {tab === "settings" && (
            <>
              <div className="card shadow-sm p-3 mb-3">
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <h6 className="mb-0">{form.name}</h6>
                  <div className="form-check form-switch m-0">
                    <input className="form-check-input" type="checkbox" id="game-on" disabled={!editable || busy} checked={form.isActive} onChange={(e) => save({ isActive: e.target.checked })} />
                    <label className="form-check-label" htmlFor="game-on">{form.isActive ? "On in the app" : "Off"}</label>
                  </div>
                </div>
                <div className="small text-muted mb-3">{ABOUT[form.key]}</div>
                <div className="row g-3">
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold mb-1">Game name</label>
                    <input className="form-control form-control-sm" disabled={!editable} value={form.name} maxLength={40} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small fw-semibold mb-1">Betting time (sec)</label>
                    <input type="number" className="form-control form-control-sm" disabled={!editable} min={5} max={300} value={form.betSec} onChange={(e) => setForm({ ...form, betSec: e.target.value })} />
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small fw-semibold mb-1">Result time (sec)</label>
                    <input type="number" className="form-control form-control-sm" disabled={!editable} min={3} max={60} value={form.showSec} onChange={(e) => setForm({ ...form, showSec: e.target.value })} />
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small fw-semibold mb-1">Max bet per round</label>
                    <input type="number" className="form-control form-control-sm" disabled={!editable} min={0} value={form.maxBetPerRound} onChange={(e) => setForm({ ...form, maxBetPerRound: e.target.value })} />
                    <div className="small text-muted">0 = no limit</div>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold mb-1">Chips (coins, up to 6)</label>
                    <div className="d-flex flex-wrap gap-1">
                      {form.chips.map((c, i) => (
                        <div className="input-group input-group-sm" style={{ width: 110 }} key={i}>
                          <input type="number" className="form-control" disabled={!editable} value={c} onChange={(e) => setForm({ ...form, chips: form.chips.map((x, j) => (j === i ? e.target.value : x)) })} />
                          {editable && form.chips.length > 1 && (
                            <button className="btn btn-outline-danger" onClick={() => setForm({ ...form, chips: form.chips.filter((_, j) => j !== i) })}>
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                      {editable && form.chips.length < 6 && (
                        <button className="btn btn-sm btn-outline-primary" onClick={() => setForm({ ...form, chips: [...form.chips, ""] })}>
                          + Chip
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <div className="small text-muted mt-2">A new round time starts after the running round ends.</div>
              </div>

              <div className="card shadow-sm p-3 mb-3">
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <h6 className="mb-0">Board</h6>
                  <span className="small">
                    Average RTP: <b className={avgRtp > 100 ? "text-danger" : ""}>{pct(avgRtp)}</b>
                  </span>
                </div>
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead>
                      <tr className="small text-muted">
                        <th>#</th>
                        <th>Picture</th>
                        <th>Name</th>
                        <th>Emoji</th>
                        <th>Multiplier ×</th>
                        <th>Weight</th>
                        <th>Chance</th>
                        <th>RTP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {form.options.map((o, i) => (
                        <tr key={o.key}>
                          <td>{i + 1}</td>
                          <td style={{ minWidth: 150 }}>
                            <div className="d-flex align-items-center gap-2">
                              {o.image ? <img src={getImageUrl(o.image) || ""} alt="" width={36} height={36} style={{ objectFit: "contain" }} /> : <span style={{ fontSize: 26 }}>{o.emoji || "?"}</span>}
                              {editable && (
                                <label className="btn btn-sm btn-link p-0 mb-0">
                                  Upload
                                  <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(i, e.target.files[0])} />
                                </label>
                              )}
                              {editable && o.image && (
                                <button className="btn btn-sm btn-link text-danger p-0" onClick={() => setOpt(i, { image: "" })}>
                                  Remove
                                </button>
                              )}
                            </div>
                          </td>
                          <td>
                            <input className="form-control form-control-sm" style={{ minWidth: 120 }} disabled={!editable} maxLength={24} value={o.label} onChange={(e) => setOpt(i, { label: e.target.value })} />
                          </td>
                          <td>
                            <input className="form-control form-control-sm" style={{ width: 70 }} disabled={!editable} value={o.emoji} onChange={(e) => setOpt(i, { emoji: e.target.value })} />
                          </td>
                          <td>
                            <input type="number" className="form-control form-control-sm" style={{ width: 90 }} disabled={!editable} min={1.01} step="any" value={o.mult} onChange={(e) => setOpt(i, { mult: e.target.value })} />
                          </td>
                          <td>
                            <input type="number" className="form-control form-control-sm" style={{ width: 100 }} disabled={!editable} min={0} value={o.weight} onChange={(e) => setOpt(i, { weight: e.target.value })} />
                          </td>
                          <td className="small">{pct(odds[i]?.chance || 0)}</td>
                          <td className={`small fw-semibold ${(odds[i]?.rtp || 0) > 100 ? "text-danger" : ""}`}>{pct(odds[i]?.rtp || 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="small text-muted mt-2">Chance = weight ÷ all weights. An RTP above 100% (red) pays out more than is bet on that option over time.</div>
              </div>

              {editable && (
                <div className="d-flex gap-2 mb-4">
                  <button className="btn btn-primary" disabled={busy} onClick={() => save()}>
                    Save
                  </button>
                  <button className="btn btn-outline-secondary" disabled={busy} onClick={() => setForm(JSON.parse(JSON.stringify(games.find((g) => g.key === key))))}>
                    Undo changes
                  </button>
                </div>
              )}
            </>
          )}

          {tab === "rounds" && (
            <div className="card shadow-sm p-3 mb-3">
              <div className="table-responsive">
                <table className="table table-sm align-middle">
                  <thead>
                    <tr className="small text-muted">
                      <th>Round</th>
                      <th>Time</th>
                      <th>Result</th>
                      <th>Bets</th>
                      <th>Coins bet</th>
                      <th>Paid</th>
                      <th>Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rounds.rounds.map((r) => (
                      <tr key={r.id}>
                        <td className="small">{r.id}</td>
                        <td className="small">{fmtTime(r.startAt)}</td>
                        <td>{r.result ? `${r.result.emoji} ${r.result.label} ×${r.result.mult}` : <span className="text-muted small">waiting</span>}</td>
                        <td>{r.bets}</td>
                        <td>{fmt(r.totalBet)}</td>
                        <td>{fmt(r.totalPayout)}</td>
                        <td className={r.totalBet - r.totalPayout < 0 ? "text-danger" : ""}>{fmt(r.totalBet - r.totalPayout)}</td>
                      </tr>
                    ))}
                    {!rounds.rounds.length && (
                      <tr>
                        <td colSpan={7} className="text-center text-muted small py-3">
                          No rounds yet
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <Pager total={rounds.total} page={page} size={size} onPage={setPage} onSize={(s) => (setSize(s), setPage(1))} />
            </div>
          )}

          {tab === "bets" && (
            <div className="card shadow-sm p-3 mb-3">
              <div className="d-flex gap-2 mb-2">
                <FilterInput label="Dream ID" value={dreamId} onChange={setDreamId} onEnter={() => (page === 1 ? loadList() : setPage(1))} />
                <button className="btn btn-sm btn-primary" onClick={() => (page === 1 ? loadList() : setPage(1))}>
                  Search
                </button>
              </div>
              <div className="table-responsive">
                <table className="table table-sm align-middle">
                  <thead>
                    <tr className="small text-muted">
                      <th>Time</th>
                      <th>User</th>
                      <th>Round</th>
                      <th>Bet on</th>
                      <th>Coins</th>
                      <th>Result</th>
                      <th>Won</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bets.bets.map((b) => (
                      <tr key={b._id}>
                        <td className="small">{fmtTime(b.at)}</td>
                        <td className="small">
                          {b.user?.name} <span className="text-muted">({b.user?.uniqueId})</span>
                        </td>
                        <td className="small">{b.round}</td>
                        <td>
                          {b.pick} ×{b.mult}
                        </td>
                        <td>{fmt(b.amount)}</td>
                        <td>{b.result || <span className="text-muted small">waiting</span>}</td>
                        <td className={b.won > 0 ? "text-success fw-semibold" : ""}>{b.settled ? fmt(b.won) : "—"}</td>
                      </tr>
                    ))}
                    {!bets.bets.length && (
                      <tr>
                        <td colSpan={7} className="text-center text-muted small py-3">
                          No bets
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <Pager total={bets.total} page={page} size={size} onPage={setPage} onSize={(s) => (setSize(s), setPage(1))} />
            </div>
          )}

          {tab === "report" && (
            <div className="card shadow-sm p-3 mb-3">
              <div className="table-responsive">
                <table className="table table-sm align-middle mb-0">
                  <thead>
                    <tr className="small text-muted">
                      <th>Day</th>
                      <th>Players</th>
                      <th>Bets</th>
                      <th>Coins bet</th>
                      <th>Paid</th>
                      <th>Profit</th>
                      <th>Paid back</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.map((d) => (
                      <tr key={d.day}>
                        <td>{d.day}</td>
                        <td>{fmt(d.players)}</td>
                        <td>{fmt(d.bets)}</td>
                        <td>{fmt(d.bet)}</td>
                        <td>{fmt(d.won)}</td>
                        <td className={d.profit < 0 ? "text-danger" : ""}>{fmt(d.profit)}</td>
                        <td className="small">{d.bet ? pct((d.won / d.bet) * 100) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

Games.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default Games;
