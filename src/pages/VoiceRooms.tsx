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

type Person = { _id: string; name?: string; image?: string; uniqueId?: string; specialId?: string };
type RoomRow = {
  _id: string;
  roomId: string;
  name: string;
  category: string;
  coverImage: string;
  announcement: string;
  welcomeMessage: string;
  owner: Person | null;
  isPasswordProtected: boolean;
  isSuspended: boolean;
  isHidden?: boolean;
  isPinned?: boolean;
  isRecommended?: boolean;
  isActive: boolean;
  participantCount: number;
  occupiedSeats: number;
  seatCount: number;
  charmToday: number;
  mode?: "audio" | "video";
  country?: string;
};
type RoomCountry = { key: string; name: string; code: string; flag: string };
type Flag = "isSuspended" | "isHidden" | "isPinned" | "isRecommended";
type Filters = { name: string; tag: string; roomId: string; hide: string; recommended: boolean; pinned: boolean; ownerDream: string; country: string };
const NO_FILTERS: Filters = { name: "", tag: "", roomId: "", hide: "", recommended: false, pinned: false, ownerDream: "", country: "" };

type Revise = { row: RoomRow; name: string; category: string; country: string; announcement: string; welcomeMessage: string; removeCover: boolean; password: string; removePassword: boolean };
type Seat = { index: number; isLocked: boolean; user: Person | null };
type Mic = { row: RoomRow; seatCount: number; micMode: string; mode: string; seatCounts: number[]; seats: Seat[]; locked: number[] };
type Gift = { _id: string; sender: Person | null; receiver: Person | null; giftImage: string; giftCount: number; giftCoin: number; coins: number; createdAt: string };

const idOf = (p?: Person | null) => p?.specialId || p?.uniqueId || "";
const Switch = ({ on, disabled, onChange, label }: { on: boolean; disabled?: boolean; onChange: (v: boolean) => void; label: string }) => (
  <div className="form-check form-switch d-inline-block mb-0">
    <input className="form-check-input" type="checkbox" role="switch" aria-label={label} checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
  </div>
);

/**
 * Voice Room → Room list: search rooms and manage each one (ban, hide, pin to top, recommend, revise details,
 * microphone positions, gift history, clean up the public chat).
 */
const VoiceRooms = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const editable = can("Voice Room", "Edit");

  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [applied, setApplied] = useState<Filters>(NO_FILTERS);
  const [rows, setRows] = useState<RoomRow[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [countries, setCountries] = useState<RoomCountry[]>([]);
  //"" = Global; a country with a tab shows its flag, any other country is listed as it is
  const countryLabel = (key?: string) => {
    if (!key) return "🌐 Global";
    const c = countries.find((x) => x.key === key);
    return c ? `${c.flag} ${c.name}` : `${key.replace(/\b\w/g, (l) => l.toUpperCase())} (Global tab)`;
  };
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [revise, setRevise] = useState<Revise | null>(null);
  const [mic, setMic] = useState<Mic | null>(null);
  const [gifts, setGifts] = useState<{ row: RoomRow; page: number; total: number; totalCoins: number; rows: Gift[] } | null>(null);

  useEffect(() => {
    if (!canSee("Voice Room")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(() => {
    setLoading(true);
    const q = new URLSearchParams({ start: String(page), limit: String(size) });
    if (applied.name.trim()) q.set("name", applied.name.trim());
    if (applied.tag.trim()) q.set("tag", applied.tag.trim());
    if (applied.roomId.trim()) q.set("roomId", applied.roomId.trim());
    if (applied.hide) q.set("hide", applied.hide);
    if (applied.recommended) q.set("recommended", "true");
    if (applied.pinned) q.set("pinned", "true");
    if (applied.ownerDream.trim()) q.set("ownerDream", applied.ownerDream.trim());
    if (applied.country) q.set("country", applied.country);
    apiInstanceFetch
      .get(`api/admin/voiceRoom/roomList?${q.toString()}`)
      .then((res: any) => {
        if (!res?.status) return setToast("error", res?.message || "Could not load rooms");
        setRows(res.data?.rows || []);
        setTotal(res.data?.total || 0);
        setTags((res.data?.tags || []).filter(Boolean));
        setCountries(res.data?.countries || []);
        setSelected([]);
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load rooms"))
      .finally(() => setLoading(false));
  }, [page, size, applied]);

  useEffect(() => load(), [load]);

  const pages = Math.max(1, Math.ceil(total / size));

  const call = async (fn: () => Promise<any>, after?: (res: any) => void) => {
    setBusy(true);
    try {
      const res: any = await fn();
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) after?.(res);
      return res;
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const setFlag = (row: RoomRow, flag: Flag, value: boolean) => {
    if (flag === "isSuspended" && value && !window.confirm(`Ban room "${row.name}"? Everyone inside is removed and it cannot be opened until unbanned.`)) return;
    call(() => apiInstanceFetch.patch(`api/admin/voiceRoom/roomFlag?voiceRoomId=${row._id}`, { flag, value }), () =>
      setRows((list) => list.map((r) => (r._id === row._id ? { ...r, [flag]: value, ...(flag === "isSuspended" && value ? { isActive: false } : {}) } : r))),
    );
  };

  const bulkFlag = async (flag: Flag, value: boolean) => {
    const list = rows.filter((r) => selected.includes(r._id));
    if (!list.length) return;
    if (flag === "isSuspended" && value && !window.confirm(`Ban ${list.length} room(s)?`)) return;
    setBusy(true);
    let ok = 0;
    for (const r of list) {
      try {
        const res: any = await apiInstanceFetch.patch(`api/admin/voiceRoom/roomFlag?voiceRoomId=${r._id}`, { flag, value });
        if (res?.status) ok++;
      } catch {
        /* counted below */
      }
    }
    setBusy(false);
    setToast(ok === list.length ? "success" : "error", `${ok} of ${list.length} room(s) updated.`);
    load();
  };

  const saveRevise = () => {
    if (!revise) return;
    const body: Record<string, unknown> = { name: revise.name, category: revise.category, country: revise.country, announcement: revise.announcement, welcomeMessage: revise.welcomeMessage };
    if (revise.removeCover) body.removeCover = true;
    if (revise.removePassword) body.removePassword = true;
    else if (revise.password) body.password = revise.password;
    call(() => apiInstanceFetch.patch(`api/admin/voiceRoom/roomRevise?voiceRoomId=${revise.row._id}`, body), () => {
      setRevise(null);
      load();
    });
  };

  const openMic = async (row: RoomRow) => {
    try {
      const res: any = await apiInstanceFetch.get(`api/admin/voiceRoom/roomSeats?voiceRoomId=${row._id}`);
      if (!res?.status) return setToast("error", res?.message || "Could not load seats");
      const d = res.data;
      setMic({ row, seatCount: d.seatCount, micMode: d.micMode, mode: d.mode, seatCounts: d.seatCounts, seats: d.seats, locked: d.seats.filter((s: Seat) => s.isLocked).map((s: Seat) => s.index) });
    } catch (e: any) {
      setToast("error", e?.message || "Could not load seats");
    }
  };

  const saveMic = () => {
    if (!mic) return;
    call(() => apiInstanceFetch.patch(`api/admin/voiceRoom/roomMicSettings?voiceRoomId=${mic.row._id}`, { seatCount: mic.seatCount, micMode: mic.micMode, lockedSeats: mic.locked.filter((i) => i < mic.seatCount) }), () => {
      setMic(null);
      load();
    });
  };

  const loadGifts = async (row: RoomRow, p = 1) => {
    try {
      const res: any = await apiInstanceFetch.get(`api/admin/voiceRoom/roomGiftHistory?voiceRoomId=${row._id}&start=${p}&limit=20`);
      if (!res?.status) return setToast("error", res?.message || "Could not load gifts");
      setGifts({ row, page: p, total: res.data.total, totalCoins: res.data.totalCoins, rows: res.data.rows });
    } catch (e: any) {
      setToast("error", e?.message || "Could not load gifts");
    }
  };

  const clearChat = (row: RoomRow) => {
    if (!window.confirm(`Clean up the public chat of "${row.name}" on every phone in the room?`)) return;
    call(() => apiInstanceFetch.patch(`api/admin/voiceRoom/roomClearChat?voiceRoomId=${row._id}`, {}));
  };

  const search = () => {
    setPage(1);
    setApplied({ ...filters });
  };

  const text = (label: string, key: "name" | "tag" | "roomId" | "ownerDream", list?: string) => (
    <div className="d-flex align-items-center gap-2">
      <label className="fw-semibold text-nowrap small" style={{ minWidth: 120, textAlign: "right" }}>{label}</label>
      <input className="form-control form-control-sm" style={{ width: 190 }} placeholder="Please enter" list={list} value={filters[key]}
        onChange={(e) => setFilters({ ...filters, [key]: e.target.value })} onKeyDown={(e) => e.key === "Enter" && search()} />
    </div>
  );

  const link = (label: string, icon: string, onClick: () => void) => (
    <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none d-block text-nowrap" style={{ fontSize: 12 }} onClick={onClick}>
      <i className={`bi ${icon} me-1`} />
      {label}
    </button>
  );

  return (
    <div className="userPage">
      <Title name="Room list" />

      <div className="d-flex flex-wrap gap-3 mb-2">
        {text("Room Name", "name")}
        {text("Room tags", "tag", "room-tags")}
        <datalist id="room-tags">{tags.map((t) => <option key={t} value={t} />)}</datalist>
        {text("Room number", "roomId")}
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold small" style={{ minWidth: 120, textAlign: "right" }}>Hide</label>
          <select className="form-select form-select-sm" style={{ width: 190 }} value={filters.hide} onChange={(e) => setFilters({ ...filters, hide: e.target.value })}>
            <option value="">Please select</option>
            <option value="yes">Hidden</option>
            <option value="no">Shown</option>
          </select>
        </div>
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold small" style={{ minWidth: 120, textAlign: "right" }}>Is it recommended?</label>
          <div className="form-check mb-0">
            <input className="form-check-input" type="checkbox" id="f-rec" checked={filters.recommended} onChange={(e) => setFilters({ ...filters, recommended: e.target.checked })} />
            <label className="form-check-label small" htmlFor="f-rec">Show only recommendations</label>
          </div>
        </div>
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold small" style={{ minWidth: 120, textAlign: "right" }}>Pinned</label>
          <div className="form-check mb-0">
            <input className="form-check-input" type="checkbox" id="f-pin" checked={filters.pinned} onChange={(e) => setFilters({ ...filters, pinned: e.target.checked })} />
            <label className="form-check-label small" htmlFor="f-pin">Show only pinned posts</label>
          </div>
        </div>
        {text("Homeowner Dream", "ownerDream")}
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold small" style={{ minWidth: 120, textAlign: "right" }}>Country tab</label>
          <select className="form-select form-select-sm" style={{ width: 190 }} value={filters.country} onChange={(e) => setFilters({ ...filters, country: e.target.value })}>
            <option value="">All</option>
            <option value="global">🌐 Global</option>
            {countries.map((c) => <option key={c.key} value={c.key}>{c.flag} {c.name}</option>)}
          </select>
        </div>
        <div className="d-flex align-items-center gap-2">
          <button className="btn btn-sm text-white px-3" style={{ background: "#20b2aa" }} onClick={search}>
            <i className="bi bi-search me-1" />search
          </button>
          <button className="btn btn-sm btn-outline-secondary px-3" onClick={() => { setFilters(NO_FILTERS); setApplied(NO_FILTERS); setPage(1); }}>
            <i className="bi bi-arrow-clockwise me-1" />Reset
          </button>
        </div>
      </div>

      {editable && selected.length > 0 && (
        <div className="d-flex flex-wrap align-items-center gap-2 mb-2 small">
          <span className="fw-semibold">{selected.length} selected:</span>
          <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => bulkFlag("isSuspended", true)}>Ban</button>
          <button className="btn btn-sm btn-outline-success" disabled={busy} onClick={() => bulkFlag("isSuspended", false)}>Unban</button>
          <button className="btn btn-sm btn-outline-secondary" disabled={busy} onClick={() => bulkFlag("isHidden", true)}>Hide</button>
          <button className="btn btn-sm btn-outline-secondary" disabled={busy} onClick={() => bulkFlag("isHidden", false)}>Show</button>
          <button className="btn btn-sm btn-outline-primary" disabled={busy} onClick={() => bulkFlag("isRecommended", true)}>Recommend</button>
          <button className="btn btn-sm btn-outline-primary" disabled={busy} onClick={() => bulkFlag("isRecommended", false)}>Remove recommendation</button>
        </div>
      )}

      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table align-middle mb-0 text-center small">
            <thead className="table-light">
              <tr>
                <th>
                  <input type="checkbox" className="form-check-input" aria-label="Select all" checked={rows.length > 0 && selected.length === rows.length}
                    onChange={(e) => setSelected(e.target.checked ? rows.map((r) => r._id) : [])} />
                </th>
                <th>Room ID</th>
                <th>Should it be banned?</th>
                <th>Room cover</th>
                <th>Room Name</th>
                <th>Room tags</th>
                <th>Country</th>
                <th>Room number</th>
                <th>Lock or lock?</th>
                <th>password</th>
                <th>Hide</th>
                <th>Homeowner Dream</th>
                <th>Homeowner&apos;s nickname</th>
                <th>Charm Value of the Day</th>
                <th>Should it be pinned to the top?</th>
                <th>Is it recommended?</th>
                <th style={{ minWidth: 200 }}>Room Announcement</th>
                <th>operate</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={18} className="p-4">Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={18} className="p-4 text-muted">No rooms.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r._id} className={selected.includes(r._id) ? "table-active" : ""}>
                    <td>
                      <input type="checkbox" className="form-check-input" aria-label={`Select room ${r.roomId}`} checked={selected.includes(r._id)}
                        onChange={(e) => setSelected(e.target.checked ? [...selected, r._id] : selected.filter((x) => x !== r._id))} />
                    </td>
                    <td className="text-muted" title={r._id} style={{ maxWidth: 110, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r._id}</td>
                    <td>
                      <Switch label="Ban room" on={r.isSuspended} disabled={!editable || busy} onChange={(v) => setFlag(r, "isSuspended", v)} />
                      {r.isSuspended ? <div className="text-danger" style={{ fontSize: 11 }}>Banned</div> : r.participantCount > 0 && r.isActive ? <div className="text-success" style={{ fontSize: 11 }}>Live · {r.participantCount}</div> : null}
                    </td>
                    <td>
                      {r.coverImage ? (
                        <img src={getImageUrl(r.coverImage)} alt="" width={64} height={64} style={{ objectFit: "cover", borderRadius: 4 }} />
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td style={{ maxWidth: 140 }}>{r.name}</td>
                    <td className="text-primary">{r.category}</td>
                    <td className="text-nowrap">{countryLabel(r.country)}</td>
                    <td className="text-primary">{r.roomId}</td>
                    <td>{r.isPasswordProtected ? <span className="text-danger">yes</span> : "no"}</td>
                    <td>{r.isPasswordProtected ? <span title="Stored encrypted; set a new one in Revise">••••</span> : ""}</td>
                    <td><Switch label="Hide room" on={Boolean(r.isHidden)} disabled={!editable || busy} onChange={(v) => setFlag(r, "isHidden", v)} /></td>
                    <td className="text-primary">{idOf(r.owner)}</td>
                    <td style={{ maxWidth: 120 }}>{r.owner?.name || ""}</td>
                    <td className="text-primary">{(r.charmToday || 0).toLocaleString()}</td>
                    <td>
                      {editable ? (
                        <button type="button" className={`btn btn-link btn-sm p-0 text-decoration-none ${r.isPinned ? "text-danger" : ""}`} disabled={busy}
                          onClick={() => setFlag(r, "isPinned", !r.isPinned)}>
                          {r.isPinned ? "📌 Pinned · unpin" : "Click to pin to top"}
                        </button>
                      ) : r.isPinned ? "Pinned" : "—"}
                    </td>
                    <td><Switch label="Recommend room" on={Boolean(r.isRecommended)} disabled={!editable || busy} onChange={(v) => setFlag(r, "isRecommended", v)} /></td>
                    <td className="text-start" style={{ color: "#c0392b", fontSize: 12, whiteSpace: "pre-wrap" }}>{r.announcement}</td>
                    <td className="text-start">
                      {editable &&
                        link("Revise", "bi-pencil-square", () =>
                          setRevise({ row: r, name: r.name, category: r.category, country: r.country || "", announcement: r.announcement || "", welcomeMessage: r.welcomeMessage || "", removeCover: false, password: "", removePassword: false }),
                        )}
                      {link("View gift history", "bi-gift", () => loadGifts(r))}
                      {editable && link("Microphone position settings", "bi-mic", () => openMic(r))}
                      {editable && link("Clean up public chat", "bi-trash3", () => clearChat(r))}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="d-flex flex-wrap align-items-center justify-content-end gap-3 mt-3 small">
        <span>{total} items in total</span>
        <select className="form-select form-select-sm" style={{ width: 110 }} value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(1); }}>
          {[10, 20, 50, 100].map((n) => <option key={n} value={n}>{n} / page</option>)}
        </select>
        <div className="btn-group">
          <button className="btn btn-sm btn-light border" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">‹</button>
          <button className="btn btn-sm btn-primary" disabled>{page} / {pages}</button>
          <button className="btn btn-sm btn-light border" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">›</button>
        </div>
      </div>

      {/* Revise */}
      <Dialog open={Boolean(revise)} onClose={() => !busy && setRevise(null)} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          Revise room · {revise?.row.roomId}
          <IconButton sx={{ ml: "auto" }} onClick={() => setRevise(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {revise && (
          <DialogContent dividers>
            <div className="row g-2">
              <div className="col-8">
                <label className="form-label small fw-semibold mb-1">Room Name</label>
                <input className="form-control" maxLength={40} value={revise.name} onChange={(e) => setRevise({ ...revise, name: e.target.value })} />
              </div>
              <div className="col-4">
                <label className="form-label small fw-semibold mb-1">Room tags</label>
                <input className="form-control" maxLength={20} list="room-tags" value={revise.category} onChange={(e) => setRevise({ ...revise, category: e.target.value })} />
              </div>
            </div>
            <label className="form-label small fw-semibold mb-1 mt-2">Country (chatroom list tab in the app)</label>
            <select className="form-select" value={revise.country} onChange={(e) => setRevise({ ...revise, country: e.target.value })}>
              <option value="">🌐 Global</option>
              {countries.map((c) => <option key={c.key} value={c.key}>{c.flag} {c.name}</option>)}
              {revise.country && !countries.some((c) => c.key === revise.country) && <option value={revise.country}>{countryLabel(revise.country)}</option>}
            </select>
            <div className="form-text">Country tabs are set in Royal Settings → Chatroom country tabs.</div>
            <label className="form-label small fw-semibold mb-1 mt-2">Room Announcement</label>
            <textarea className="form-control" rows={3} maxLength={300} value={revise.announcement} onChange={(e) => setRevise({ ...revise, announcement: e.target.value })} />
            <label className="form-label small fw-semibold mb-1 mt-2">Welcome message</label>
            <input className="form-control" maxLength={150} value={revise.welcomeMessage} onChange={(e) => setRevise({ ...revise, welcomeMessage: e.target.value })} />
            <div className="row g-2 mt-1 align-items-end">
              <div className="col-6">
                <label className="form-label small fw-semibold mb-1">Password (4–8 digits)</label>
                <input className="form-control" inputMode="numeric" maxLength={8} disabled={revise.removePassword} placeholder={revise.row.isPasswordProtected ? "Set a new password" : "No password"}
                  value={revise.password} onChange={(e) => setRevise({ ...revise, password: e.target.value.replace(/\D/g, "") })} />
              </div>
              <div className="col-6">
                {revise.row.isPasswordProtected && (
                  <div className="form-check">
                    <input className="form-check-input" type="checkbox" id="rv-nopw" checked={revise.removePassword} onChange={(e) => setRevise({ ...revise, removePassword: e.target.checked, password: "" })} />
                    <label className="form-check-label small" htmlFor="rv-nopw">Remove password (unlock room)</label>
                  </div>
                )}
              </div>
            </div>
            {revise.row.coverImage && (
              <div className="d-flex align-items-center gap-2 mt-3">
                <img src={getImageUrl(revise.row.coverImage)} alt="" width={48} height={48} style={{ objectFit: "cover", borderRadius: 4, opacity: revise.removeCover ? 0.3 : 1 }} />
                <div className="form-check">
                  <input className="form-check-input" type="checkbox" id="rv-cover" checked={revise.removeCover} onChange={(e) => setRevise({ ...revise, removeCover: e.target.checked })} />
                  <label className="form-check-label small" htmlFor="rv-cover">Remove the cover picture (e.g. not allowed content)</label>
                </div>
              </div>
            )}
            <button className="btn btn-primary w-100 mt-3" disabled={busy} onClick={saveRevise}>{busy ? "Saving…" : "Save"}</button>
          </DialogContent>
        )}
      </Dialog>

      {/* Microphone position settings */}
      <Dialog open={Boolean(mic)} onClose={() => !busy && setMic(null)} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          Microphone positions · {mic?.row.name}
          <IconButton sx={{ ml: "auto" }} onClick={() => setMic(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {mic && (
          <DialogContent dividers>
            <div className="row g-2 mb-3">
              <div className="col-6">
                <label className="form-label small fw-semibold mb-1">Number of mics</label>
                <select className="form-select" value={mic.seatCount} disabled={mic.mode === "video"} onChange={(e) => setMic({ ...mic, seatCount: Number(e.target.value) })}>
                  {mic.seatCounts.map((n) => <option key={n} value={n}>{n} mics</option>)}
                </select>
              </div>
              <div className="col-6">
                <label className="form-label small fw-semibold mb-1">Taking a mic</label>
                <select className="form-select" value={mic.micMode} onChange={(e) => setMic({ ...mic, micMode: e.target.value })}>
                  <option value="free">Free (anyone can sit)</option>
                  <option value="apply">Apply (moderators approve)</option>
                </select>
              </div>
            </div>
            <p className="small text-muted mb-2">Tap a mic to lock or unlock it. A mic with someone on it stays open.</p>
            <div className="d-flex flex-wrap gap-2">
              {Array.from({ length: mic.seatCount }, (_, i) => {
                const seat = mic.seats.find((s) => s.index === i);
                const locked = mic.locked.includes(i);
                const taken = Boolean(seat?.user);
                return (
                  <button key={i} type="button" disabled={taken} title={taken ? seat?.user?.name : locked ? "Locked" : "Open"}
                    className={`btn btn-sm ${taken ? "btn-success" : locked ? "btn-dark" : "btn-outline-secondary"}`} style={{ width: 86 }}
                    onClick={() => setMic({ ...mic, locked: locked ? mic.locked.filter((x) => x !== i) : [...mic.locked, i] })}>
                    <i className={`bi ${taken ? "bi-person-fill" : locked ? "bi-lock-fill" : "bi-mic"} me-1`} />
                    {i + 1}
                    <span className="d-block text-truncate" style={{ fontSize: 10 }}>{taken ? seat?.user?.name : locked ? "Locked" : "Open"}</span>
                  </button>
                );
              })}
            </div>
            <button className="btn btn-primary w-100 mt-3" disabled={busy} onClick={saveMic}>{busy ? "Saving…" : "Save"}</button>
          </DialogContent>
        )}
      </Dialog>

      {/* Gift history */}
      <Dialog open={Boolean(gifts)} onClose={() => setGifts(null)} fullWidth maxWidth="md" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          Gift history · {gifts?.row.name}
          <IconButton sx={{ ml: "auto" }} onClick={() => setGifts(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {gifts && (
          <DialogContent dividers>
            <p className="small mb-2">{gifts.total} gifts · {gifts.totalCoins.toLocaleString()} coins in total</p>
            <div className="table-responsive">
              <table className="table table-sm align-middle text-center small mb-0">
                <thead className="table-light">
                  <tr><th>Time</th><th>Sender</th><th>Receiver</th><th>Gift</th><th>Count</th><th>Coins</th></tr>
                </thead>
                <tbody>
                  {gifts.rows.length === 0 ? (
                    <tr><td colSpan={6} className="text-muted p-3">No gifts in this room yet.</td></tr>
                  ) : (
                    gifts.rows.map((g) => (
                      <tr key={g._id}>
                        <td className="text-nowrap">{new Date(g.createdAt).toLocaleString()}</td>
                        <td>{g.sender?.name} <span className="text-muted">({idOf(g.sender)})</span></td>
                        <td>{g.receiver?.name} <span className="text-muted">({idOf(g.receiver)})</span></td>
                        <td>{g.giftImage ? <img src={getImageUrl(g.giftImage)} alt="" width={32} height={32} style={{ objectFit: "contain" }} /> : "—"}</td>
                        <td>×{g.giftCount}</td>
                        <td>{(g.coins || 0).toLocaleString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="d-flex justify-content-end align-items-center gap-2 mt-2">
              <button className="btn btn-sm btn-light border" disabled={gifts.page <= 1} onClick={() => loadGifts(gifts.row, gifts.page - 1)}>‹</button>
              <span className="small">{gifts.page} / {Math.max(1, Math.ceil(gifts.total / 20))}</span>
              <button className="btn btn-sm btn-light border" disabled={gifts.page >= Math.ceil(gifts.total / 20)} onClick={() => loadGifts(gifts.row, gifts.page + 1)}>›</button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

VoiceRooms.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default VoiceRooms;
