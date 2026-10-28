import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useMemo, useState } from "react";

type Track = "send" | "receive";
type Band = { from: number | string; to: number | string; colorA: string; colorB: string; name: string; icon: string };
type Settings = { title: string; base: number | string; power: number | string; maxLevel: number | string; description: string[]; bands: Band[] };
type LevelUser = { _id: string; name: string; image: string; uniqueId: string; specialId?: string; wealth: number; charm: number; sendLevel: number; receiveLevel: number };
type Mode = "level" | "add" | "subtract" | "set";

const TRACK_LABEL: Record<Track, string> = { send: "Send (Wealth)", receive: "Receive (Charm)" };
const FIELD: Record<Track, "wealth" | "charm"> = { send: "wealth", receive: "charm" };
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const threshold = (s: Settings, level: number) => (level <= 0 ? 0 : Math.round(Number(s.base) * Math.pow(level, Number(s.power))));

/** the badge as the app draws it: an emblem (or the band's picture) and the level on a two-colour pill */
const Badge = ({ level, band, receive }: { level: number; band?: Band; receive: boolean }) => {
  const a = band?.colorA || "#43E97B";
  const b = band?.colorB || "#1FAF6A";
  return (
    <span className="d-inline-flex align-items-center" style={{ position: "relative", height: 26 }}>
      <span className="d-inline-flex align-items-center justify-content-center rounded-circle" style={{ width: 26, height: 26, background: `radial-gradient(${a}, ${b})`, border: "1.5px solid #fff", boxShadow: `0 0 4px ${b}`, zIndex: 1, overflow: "hidden" }}>
        {band?.icon ? <img src={getImageUrl(band.icon) || ""} alt="" width={26} height={26} style={{ objectFit: "cover" }} /> : <i className={`bi ${receive ? "bi-heart-fill" : "bi-shield-fill"} text-white`} style={{ fontSize: 13 }} />}
      </span>
      <span className="text-white fw-bold" style={{ marginLeft: -10, padding: "0 10px 0 14px", height: 20, lineHeight: "20px", fontSize: 12, borderRadius: 10, background: `linear-gradient(90deg, ${a}, ${b})`, border: "1px solid rgba(255,255,255,.7)" }}>{level}</span>
    </span>
  );
};

/**
 * Users → Wealth & Charm Level: the Send (wealth) and Receive (charm) levels shown under the ID on profiles, in chats and
 * rankings — the EXP curve, the highest level, the badge of each band of levels, the Level page text — and one user's level.
 */
const UserLevel = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const editable = can("User", "Edit");
  const [track, setTrack] = useState<Track>("send");
  const [all, setAll] = useState<Record<Track, Settings> | null>(null);
  const [form, setForm] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [dreamId, setDreamId] = useState("");
  const [user, setUser] = useState<LevelUser | null>(null);
  const [adjust, setAdjust] = useState<{ track: Track; mode: Mode; value: string }>({ track: "send", mode: "level", value: "" });
  const [top, setTop] = useState<LevelUser[]>([]);

  useEffect(() => {
    if (!canSee("User")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(() => {
    apiInstanceFetch
      .get("api/admin/royal/userLevel/settings")
      .then((res: any) => (res?.status ? setAll(res.data) : setToast("error", res?.message || "Could not load the levels")))
      .catch((e: any) => setToast("error", e?.message || "Could not load the levels"));
  }, []);
  useEffect(() => load(), [load]);
  useEffect(() => {
    if (all) setForm(JSON.parse(JSON.stringify(all[track])));
  }, [all, track]);

  const loadTop = useCallback(() => {
    apiInstanceFetch
      .get(`api/admin/royal/userLevel/top?track=${track}&limit=20`)
      .then((res: any) => res?.status && setTop(res.data || []))
      .catch(() => null);
  }, [track]);
  useEffect(() => loadTop(), [loadTop]);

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

  const save = () =>
    form &&
    call(() => apiInstanceFetch.patch(`api/admin/royal/userLevel/settings?track=${track}`, { ...form, description: form.description.filter((l) => l.trim()) }), () => {
      load();
      loadTop();
    });

  const reset = () => window.confirm(`Put ${TRACK_LABEL[track]} back to the default levels and badges?`) && call(() => apiInstanceFetch.patch(`api/admin/royal/userLevel/reset?track=${track}`, {}), load);

  const setBand = (i: number, patch: Partial<Band>) => form && setForm({ ...form, bands: form.bands.map((b, j) => (j === i ? { ...b, ...patch } : b)) });

  //bands of 10 levels up to the max, keeping the colours / names / pictures in order
  const tenBands = () => {
    if (!form) return;
    const max = Math.max(1, parseInt(String(form.maxLevel), 10) || 1);
    const bands: Band[] = [];
    for (let i = 0, from = 1; from <= max; i++, from += 10) {
      const old = form.bands[i] || form.bands[form.bands.length - 1] || { colorA: "#43E97B", colorB: "#1FAF6A", name: "", icon: "" };
      bands.push({ ...old, from, to: Math.min(max, from + 9) });
    }
    setForm({ ...form, bands });
  };

  const uploadIcon = async (i: number, file: File) => {
    const data = new FormData();
    data.append("image", file);
    call(() => apiInstanceFetch.post("api/admin/royal/userLevel/icon", data), (d) => setBand(i, { icon: d.path }));
  };

  const findUser = () =>
    dreamId.trim() &&
    apiInstanceFetch
      .get(`api/admin/royal/userLevel/user?dreamId=${encodeURIComponent(dreamId.trim())}`)
      .then((res: any) => {
        if (!res?.status) {
          setUser(null);
          return setToast("error", res?.message || "Not found");
        }
        setUser(res.data);
        setAdjust({ track, mode: "level", value: String(track === "send" ? res.data.sendLevel : res.data.receiveLevel) });
      })
      .catch((e: any) => setToast("error", e?.message || "Failed"));

  const saveUser = () =>
    user &&
    call(() => apiInstanceFetch.patch("api/admin/royal/userLevel/adjust", { dreamId: user.uniqueId, ...adjust }), (d) => {
      setUser(d.user);
      loadTop();
    });

  //EXP preview at a few levels
  const preview = useMemo(() => {
    if (!form) return [];
    const max = parseInt(String(form.maxLevel), 10) || 0;
    const marks = [1, 2, 5, 10, 20, 30, 50, 75, 100, 122, 150, 200, 300, 500].filter((l) => l < max);
    return [...marks, max].map((l) => [l, threshold(form, l)] as const);
  }, [form]);
  const bandOf = (level: number) => form?.bands.find((b) => level >= Number(b.from) && level <= Number(b.to));
  const receive = track === "receive";

  return (
    <div className="userPage">
      <Title name="Wealth & Charm Level" />
      <p className="small text-muted mb-3">
        The levels under the ID on profiles (the diamond is <b>Wealth</b> = coins sent as gifts, the coin is <b>Charm</b> = gift value received), also in chats and rankings. Level <i>n</i> needs
        <b> base × n<sup>power</sup></b> EXP. Changes reach the app the next time a profile or the Level page opens.
      </p>

      <div className="d-flex gap-2 mb-3">
        {(["send", "receive"] as Track[]).map((t) => (
          <button key={t} className={`btn btn-sm ${track === t ? "btn-primary" : "btn-outline-primary"}`} onClick={() => setTrack(t)}>{TRACK_LABEL[t]}</button>
        ))}
      </div>

      {!form ? (
        <div className="p-3">Loading…</div>
      ) : (
        <div className="row g-3">
          <div className="col-xl-8">
            <div className="card shadow-sm p-3 mb-3">
              <h6 className="fw-bold">Level curve</h6>
              <div className="row g-2">
                <div className="col-6 col-md-3">
                  <label className="form-label small fw-semibold mb-1">Name</label>
                  <input className="form-control form-control-sm" maxLength={20} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} disabled={!editable} />
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label small fw-semibold mb-1">Base EXP</label>
                  <input className="form-control form-control-sm" type="number" min={1} value={form.base} onChange={(e) => setForm({ ...form, base: e.target.value })} disabled={!editable} />
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label small fw-semibold mb-1">Power (1–4)</label>
                  <input className="form-control form-control-sm" type="number" min={1} max={4} step={0.1} value={form.power} onChange={(e) => setForm({ ...form, power: e.target.value })} disabled={!editable} />
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label small fw-semibold mb-1">Highest level</label>
                  <input className="form-control form-control-sm" type="number" min={1} max={500} value={form.maxLevel} onChange={(e) => setForm({ ...form, maxLevel: e.target.value })} disabled={!editable} />
                </div>
              </div>
              <div className="d-flex flex-wrap gap-2 mt-3">
                {preview.map(([l, exp]) => (
                  <div key={l} className="border rounded px-2 py-1 small text-center" style={{ minWidth: 92 }}>
                    <Badge level={l} band={bandOf(l)} receive={receive} />
                    <div className="text-muted mt-1">{fmt(exp)} EXP</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card shadow-sm p-3 mb-3">
              <div className="d-flex align-items-center mb-2">
                <h6 className="fw-bold mb-0">Badges (one per band of levels)</h6>
                {editable && (
                  <div className="ms-auto d-flex gap-2">
                    <button className="btn btn-sm btn-outline-secondary" onClick={tenBands}>Bands of 10 up to Lv {form.maxLevel}</button>
                    <button className="btn btn-sm btn-outline-primary" onClick={() => setForm({ ...form, bands: [...form.bands, { ...(form.bands[form.bands.length - 1] || { colorA: "#43E97B", colorB: "#1FAF6A", name: "", icon: "" }), from: Number(form.bands[form.bands.length - 1]?.to || 0) + 1, to: form.maxLevel }] })}>
                      <i className="bi bi-plus-lg me-1" />Band
                    </button>
                  </div>
                )}
              </div>
              <div className="table-responsive">
                <table className="table table-sm align-middle small mb-0">
                  <thead className="table-light">
                    <tr className="text-nowrap"><th>Badge</th><th>From Lv</th><th>To Lv</th><th>Colours</th><th>Name</th><th>Picture (optional)</th>{editable && <th />}</tr>
                  </thead>
                  <tbody>
                    {form.bands.map((b, i) => (
                      <tr key={i}>
                        <td><Badge level={Number(b.to) || 1} band={b} receive={receive} /></td>
                        <td><input className="form-control form-control-sm" style={{ width: 70 }} type="number" min={1} value={b.from} onChange={(e) => setBand(i, { from: e.target.value })} disabled={!editable} /></td>
                        <td><input className="form-control form-control-sm" style={{ width: 70 }} type="number" min={1} value={b.to} onChange={(e) => setBand(i, { to: e.target.value })} disabled={!editable} /></td>
                        <td className="text-nowrap">
                          <input type="color" className="form-control form-control-color d-inline-block" value={b.colorA} onChange={(e) => setBand(i, { colorA: e.target.value })} disabled={!editable} aria-label="Colour 1" />
                          <input type="color" className="form-control form-control-color d-inline-block ms-1" value={b.colorB} onChange={(e) => setBand(i, { colorB: e.target.value })} disabled={!editable} aria-label="Colour 2" />
                        </td>
                        <td><input className="form-control form-control-sm" style={{ width: 110 }} maxLength={20} placeholder="e.g. Gold" value={b.name} onChange={(e) => setBand(i, { name: e.target.value })} disabled={!editable} /></td>
                        <td className="text-nowrap">
                          {editable && <input className="form-control form-control-sm d-inline-block" style={{ width: 170 }} type="file" accept=".png,.jpg,.jpeg,.webp,.gif" onChange={(e) => e.target.files?.[0] && uploadIcon(i, e.target.files[0])} />}
                          {b.icon && editable && <button className="btn btn-sm btn-link text-danger" onClick={() => setBand(i, { icon: "" })}>Remove</button>}
                        </td>
                        {editable && <td><button className="btn btn-sm btn-outline-danger" onClick={() => setForm({ ...form, bands: form.bands.filter((_, j) => j !== i) })} disabled={form.bands.length <= 1} aria-label="Remove band"><i className="bi bi-x-lg" /></button></td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card shadow-sm p-3 mb-3">
              <h6 className="fw-bold">Level description (Level page in the app)</h6>
              {form.description.map((l, i) => (
                <div className="d-flex gap-2 mb-2" key={i}>
                  <span className="small text-muted pt-1">{i + 1}.</span>
                  <input className="form-control form-control-sm" maxLength={200} value={l} onChange={(e) => setForm({ ...form, description: form.description.map((x, j) => (j === i ? e.target.value : x)) })} disabled={!editable} />
                  {editable && <button className="btn btn-sm btn-outline-danger" onClick={() => setForm({ ...form, description: form.description.filter((_, j) => j !== i) })} aria-label="Remove line"><i className="bi bi-x-lg" /></button>}
                </div>
              ))}
              {editable && <button className="btn btn-sm btn-outline-secondary align-self-start" disabled={form.description.length >= 10} onClick={() => setForm({ ...form, description: [...form.description, ""] })}><i className="bi bi-plus-lg me-1" />Line</button>}
            </div>

            {editable && (
              <div className="d-flex gap-2 mb-3">
                <button className="btn btn-primary px-4" disabled={busy} onClick={save}>{busy ? "Saving…" : `Save ${TRACK_LABEL[track]}`}</button>
                <button className="btn btn-outline-secondary" disabled={busy} onClick={reset}>Reset to default</button>
              </div>
            )}
          </div>

          <div className="col-xl-4">
            <div className="card shadow-sm p-3 mb-3">
              <h6 className="fw-bold">One user&apos;s level</h6>
              <div className="d-flex gap-2 mb-2">
                <input className="form-control form-control-sm" placeholder="Dream ID" value={dreamId} onChange={(e) => setDreamId(e.target.value)} onKeyDown={(e) => e.key === "Enter" && findUser()} />
                <button className="btn btn-sm btn-primary" onClick={findUser}>Find</button>
              </div>
              {user && (
                <>
                  <div className="d-flex align-items-center gap-2 mb-2">
                    <img src={getImageUrl(user.image) || ""} alt="" width={42} height={42} className="rounded-circle border" style={{ objectFit: "cover" }} />
                    <div>
                      <div className="fw-semibold">{user.name}</div>
                      <div className="small text-muted">ID {user.specialId || user.uniqueId}</div>
                    </div>
                  </div>
                  <div className="small mb-2">
                    <div>Wealth: <b>Lv {user.sendLevel}</b> · {fmt(user.wealth)} EXP</div>
                    <div>Charm: <b>Lv {user.receiveLevel}</b> · {fmt(user.charm)} EXP</div>
                  </div>
                  {editable && (
                    <>
                      <div className="btn-group btn-group-sm w-100 mb-2" role="group">
                        {(["send", "receive"] as Track[]).map((t) => (
                          <button key={t} className={`btn ${adjust.track === t ? "btn-dark" : "btn-outline-dark"}`} onClick={() => setAdjust({ ...adjust, track: t, value: adjust.mode === "level" ? String(t === "send" ? user.sendLevel : user.receiveLevel) : adjust.value })}>{t === "send" ? "Wealth" : "Charm"}</button>
                        ))}
                      </div>
                      <select className="form-select form-select-sm mb-2" value={adjust.mode} onChange={(e) => setAdjust({ ...adjust, mode: e.target.value as Mode, value: "" })} aria-label="Change">
                        <option value="level">Set level</option>
                        <option value="add">Add EXP</option>
                        <option value="subtract">Take EXP</option>
                        <option value="set">Set EXP</option>
                      </select>
                      <input className="form-control form-control-sm mb-1" inputMode="numeric" placeholder={adjust.mode === "level" ? "Level" : "EXP"} value={adjust.value} onChange={(e) => setAdjust({ ...adjust, value: e.target.value.replace(/[^\d]/g, "") })} />
                      <div className="small text-muted mb-2">
                        {adjust.mode === "level" && adjust.value && all ? `Lv ${adjust.value} = ${fmt(threshold(all[adjust.track], Number(adjust.value)))} EXP` : "Wealth also orders the wealth ranking."}
                      </div>
                      <button className="btn btn-sm btn-primary w-100" disabled={busy || !adjust.value} onClick={saveUser}>{busy ? "Saving…" : "Save"}</button>
                    </>
                  )}
                </>
              )}
            </div>

            <div className="card shadow-sm p-3">
              <h6 className="fw-bold">Top {receive ? "Charm" : "Wealth"}</h6>
              {!top.length ? (
                <div className="small text-muted">No one yet.</div>
              ) : (
                <ol className="small mb-0 ps-3">
                  {top.map((u) => (
                    <li key={u._id} className="mb-1">
                      <button className="btn btn-link btn-sm p-0 text-start" onClick={() => { setDreamId(u.specialId || u.uniqueId); setUser(u); setAdjust({ track, mode: "level", value: String(receive ? u.receiveLevel : u.sendLevel) }); }}>
                        {u.name}
                      </button>{" "}
                      <span className="text-muted">Lv {receive ? u.receiveLevel : u.sendLevel} · {fmt(u[FIELD[track]])}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

UserLevel.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default UserLevel;
