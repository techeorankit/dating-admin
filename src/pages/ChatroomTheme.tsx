import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { FilterInput, Pager } from "@/component/guild/GuildUi";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type Theme = { key: string; name: string; image: string; isActive: boolean; isDefault: boolean; ownerRooms: number; adminRooms: number };
type Background = { image: string; key: string; source: "admin" | "owner" | "default"; locked: boolean };
type Room = {
  _id: string;
  roomId: string;
  name: string;
  coverImage: string;
  isActive: boolean;
  isDemo?: boolean;
  participantCount: number;
  owner: { name: string; uniqueId: string; specialId?: string } | null;
  adminThemeBy: string;
  background: Background;
};
type ThemeForm = { key?: string; name: string; file: File | null; preview: string };
type RoomForm = { room: Room; key: string; file: File | null; preview: string };

const SOURCE: Record<Background["source"], { label: string; cls: string }> = {
  admin: { label: "Set by admin (locked)", cls: "bg-danger" },
  owner: { label: "Owner's choice", cls: "bg-primary" },
  default: { label: "Default", cls: "bg-secondary" },
};

/** a background shown upright like a phone screen */
const Shot = ({ src, w = 54 }: { src: string; w?: number }) =>
  src ? (
    <img src={getImageUrl(src) || ""} alt="" width={w} height={Math.round(w * 1.78)} className="rounded border" style={{ objectFit: "cover" }} />
  ) : (
    <div className="rounded border bg-light d-flex align-items-center justify-content-center text-muted small" style={{ width: w, height: Math.round(w * 1.78) }}>none</div>
  );

/**
 * Party Rooms → Chatroom Theme: the backgrounds of the party rooms. One theme is the default of every room. A room owner can
 * pick another theme or upload a picture in the app. The admin can fix a theme or a picture on one room; that room keeps it
 * and the owner cannot change it until the admin removes it.
 */
const ChatroomTheme = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const editable = can("Voice Room", "Edit");
  const [themes, setThemes] = useState<Theme[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [themeForm, setThemeForm] = useState<ThemeForm | null>(null);
  const [rooms, setRooms] = useState<{ total: number; rooms: Room[] } | null>(null);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [show, setShow] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [roomForm, setRoomForm] = useState<RoomForm | null>(null);

  useEffect(() => {
    if (!canSee("Voice Room")) router.push("/not-authorized");
  }, [canSee, router]);

  const loadThemes = useCallback(() => {
    apiInstanceFetch
      .get("api/admin/royal/roomTheme/list")
      .then((res: any) => (res?.status ? setThemes(res.data.themes || []) : setToast("error", res?.message || "Could not load themes")))
      .catch((e: any) => setToast("error", e?.message || "Could not load themes"))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => loadThemes(), [loadThemes]);

  const loadRooms = useCallback(() => {
    apiInstanceFetch
      .get(`api/admin/royal/roomTheme/rooms?${new URLSearchParams({ q: query, show, page: String(page), limit: String(size) })}`)
      .then((res: any) => (res?.status ? setRooms(res.data) : setToast("error", res?.message || "Could not load rooms")))
      .catch((e: any) => setToast("error", e?.message || "Could not load rooms"));
  }, [query, show, page, size]);
  useEffect(() => loadRooms(), [loadRooms]);

  const call = async (fn: () => Promise<any>, after?: () => void) => {
    setBusy(true);
    try {
      const res: any = await fn();
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) after?.();
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };
  const refresh = () => {
    loadThemes();
    loadRooms();
  };

  const saveTheme = () => {
    if (!themeForm) return;
    const data = new FormData();
    data.append("name", themeForm.name.trim());
    if (themeForm.file) data.append("image", themeForm.file);
    call(
      () => (themeForm.key ? apiInstanceFetch.patch(`api/admin/royal/roomTheme?key=${themeForm.key}`, data) : apiInstanceFetch.post("api/admin/royal/roomTheme", data)),
      () => {
        setThemeForm(null);
        refresh();
      },
    );
  };

  const toggleTheme = (t: Theme) => {
    const data = new FormData();
    data.append("isActive", String(!t.isActive));
    call(() => apiInstanceFetch.patch(`api/admin/royal/roomTheme?key=${t.key}`, data), refresh);
  };

  const deleteTheme = (t: Theme) => {
    if (!window.confirm(`Delete ${t.name}? Rooms using it show the default theme.`)) return;
    call(() => apiInstanceFetch.delete(`api/admin/royal/roomTheme?key=${t.key}`), refresh);
  };

  const makeDefault = (t: Theme) => call(() => apiInstanceFetch.patch("api/admin/royal/roomTheme/default", { key: t.key }), refresh);

  const applyAll = () => {
    if (!window.confirm("Put every room on the default theme? Owners' own choices are cleared; rooms with an admin theme keep it.")) return;
    call(() => apiInstanceFetch.patch("api/admin/royal/roomTheme/applyDefault", {}), refresh);
  };

  const saveRoom = () => {
    if (!roomForm) return;
    const data = new FormData();
    data.append("roomId", roomForm.room.roomId);
    if (roomForm.file) data.append("image", roomForm.file);
    else data.append("key", roomForm.key);
    call(() => apiInstanceFetch.patch("api/admin/royal/roomTheme/room", data), () => {
      setRoomForm(null);
      refresh();
    });
  };

  const clearRoom = (r: Room) => {
    if (!window.confirm(`Remove the admin theme of ${r.name || r.roomId}? The owner's choice (or the default) comes back.`)) return;
    call(() => apiInstanceFetch.patch("api/admin/royal/roomTheme/room/clear", { roomId: r.roomId }), refresh);
  };

  const active = themes.filter((t) => t.isActive);
  const def = themes.find((t) => t.isDefault);

  return (
    <div className="userPage">
      <Title name="Chatroom Theme" />
      <p className="small text-muted mb-3">
        The background of the party rooms. The <b>default</b> theme shows in every room. A room owner can choose another theme or a picture in the app. A theme or picture you set
        on one room <b>stays</b> there; the owner cannot change it until you remove it. Changes show in open rooms at once.
      </p>

      {/* theme library */}
      <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
        <h6 className="fw-bold mb-0">Themes</h6>
        {def && <span className="small text-muted">Default: <b>{def.name}</b></span>}
        <div className="ms-auto d-flex gap-2">
          {editable && <button className="btn btn-sm btn-outline-secondary" disabled={busy || !def} onClick={applyAll}><i className="bi bi-arrow-repeat me-1" />Default on all rooms</button>}
          {can("Voice Room", "Create") && <button className="btn btn-sm btn-primary" onClick={() => setThemeForm({ name: "", file: null, preview: "" })}><i className="bi bi-plus-lg me-1" />Add theme</button>}
        </div>
      </div>
      <div className="card shadow-sm p-3 mb-4">
        {loading ? (
          <div>Loading…</div>
        ) : !themes.length ? (
          <div className="text-muted small">No themes yet. Add one.</div>
        ) : (
          <div className="d-flex flex-wrap gap-3">
            {themes.map((t) => (
              <div key={t.key} className={`border rounded-3 p-2 text-center ${t.isDefault ? "border-success border-2" : ""}`} style={{ width: 150, opacity: t.isActive ? 1 : 0.5 }}>
                <div className="position-relative d-inline-block">
                  <Shot src={t.image} w={100} />
                  {t.isDefault && <span className="badge bg-success position-absolute" style={{ top: 4, left: 4 }}>Default</span>}
                  {!t.isActive && <span className="badge bg-secondary position-absolute" style={{ top: 4, right: 4 }}>Off</span>}
                </div>
                <div className="fw-semibold small mt-1 text-truncate" title={t.name}>{t.name}</div>
                <div className="text-muted" style={{ fontSize: 11 }}>{t.ownerRooms} chosen · {t.adminRooms} set by admin</div>
                {editable && (
                  <div className="d-flex flex-wrap justify-content-center gap-1 mt-2">
                    {!t.isDefault && t.isActive && <button className="btn btn-sm btn-outline-success py-0 px-1" disabled={busy} onClick={() => makeDefault(t)}>Default</button>}
                    <button className="btn btn-sm btn-outline-primary py-0 px-1" onClick={() => setThemeForm({ key: t.key, name: t.name, file: null, preview: getImageUrl(t.image) || "" })} aria-label={`Edit ${t.name}`}><i className="bi bi-pencil" /></button>
                    {!t.isDefault && <button className="btn btn-sm btn-outline-secondary py-0 px-1" disabled={busy} onClick={() => toggleTheme(t)}>{t.isActive ? "Off" : "On"}</button>}
                    {!t.isDefault && can("Voice Room", "Delete") && <button className="btn btn-sm btn-outline-danger py-0 px-1" disabled={busy} onClick={() => deleteTheme(t)} aria-label={`Delete ${t.name}`}><i className="bi bi-trash" /></button>}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* one room */}
      <h6 className="fw-bold mb-2">Room backgrounds</h6>
      <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
        <FilterInput label="Room" placeholder="Room ID, name, owner Dream ID" width={230} value={q} onChange={setQ} onEnter={() => { setQuery(q.trim()); setPage(1); }} />
        <button className="btn btn-sm btn-primary" onClick={() => { setQuery(q.trim()); setPage(1); }}>Search</button>
        <div className="btn-group btn-group-sm" role="group">
          {[["", "All rooms"], ["open", "Open now"], ["admin", "Set by admin"]].map(([v, l]) => (
            <button key={v || "all"} className={`btn ${show === v ? "btn-dark" : "btn-outline-dark"}`} onClick={() => { setShow(v); setPage(1); }}>{l}</button>
          ))}
        </div>
        <button className="btn btn-sm btn-light border rounded-circle ms-auto" onClick={refresh} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>
      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 small">
            <thead className="table-light">
              <tr className="text-nowrap"><th>Room</th><th>Owner</th><th className="text-center">Status</th><th className="text-center">Background now</th><th>Set by</th>{editable && <th className="text-center">Action</th>}</tr>
            </thead>
            <tbody>
              {!rooms ? (
                <tr><td colSpan={6} className="p-4 text-center">Loading…</td></tr>
              ) : !rooms.rooms.length ? (
                <tr><td colSpan={6} className="p-4 text-center text-muted">No rooms.</td></tr>
              ) : (
                rooms.rooms.map((r) => (
                  <tr key={r._id}>
                    <td>
                      <div className="d-flex align-items-center gap-2">
                        {r.coverImage ? <img src={getImageUrl(r.coverImage) || ""} alt="" width={40} height={40} className="rounded" style={{ objectFit: "cover" }} /> : <div className="rounded bg-light" style={{ width: 40, height: 40 }} />}
                        <div>
                          <div className="fw-semibold">{r.name || "—"}{r.isDemo && <span className="badge bg-info text-dark ms-1">Demo</span>}</div>
                          <div className="text-muted">ID {r.roomId}</div>
                        </div>
                      </div>
                    </td>
                    <td>{r.owner ? `${r.owner.name} (${r.owner.specialId || r.owner.uniqueId})` : "—"}</td>
                    <td className="text-center">{r.isActive ? <span className="badge bg-success">Open · {r.participantCount}</span> : <span className="badge bg-light text-dark border">Closed</span>}</td>
                    <td className="text-center">
                      <Shot src={r.background.image} w={40} />
                      <div className="mt-1"><span className={`badge ${SOURCE[r.background.source].cls}`}>{SOURCE[r.background.source].label}</span></div>
                      <div className="text-muted">{r.background.key === "custom" ? "Custom picture" : themes.find((t) => t.key === r.background.key)?.name || r.background.key || "—"}</div>
                    </td>
                    <td className="text-muted">{r.background.source === "admin" ? r.adminThemeBy || "admin" : "—"}</td>
                    {editable && (
                      <td className="text-center text-nowrap">
                        <button className="btn btn-sm btn-outline-primary me-1" disabled={!active.length} onClick={() => setRoomForm({ room: r, key: r.background.source === "admin" && r.background.key !== "custom" ? r.background.key : def?.key || active[0]?.key || "", file: null, preview: "" })}>
                          <i className="bi bi-palette me-1" />Set theme
                        </button>
                        {r.background.source === "admin" && <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => clearRoom(r)}>Remove</button>}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager total={rooms?.total || 0} page={page} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1); }} />

      <Dialog open={Boolean(themeForm)} onClose={() => !busy && setThemeForm(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          {themeForm?.key ? "Edit theme" : "Add theme"}
          <IconButton sx={{ ml: "auto" }} onClick={() => setThemeForm(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {themeForm && (
          <DialogContent dividers>
            <label className="form-label small fw-semibold mb-1">Name</label>
            <input className="form-control mb-2" maxLength={30} value={themeForm.name} onChange={(e) => setThemeForm({ ...themeForm, name: e.target.value })} />
            <label className="form-label small fw-semibold mb-1">Background picture (portrait, e.g. 1080×1920)</label>
            <input className="form-control mb-2" type="file" accept=".jpg,.jpeg,.png,.webp,.gif" onChange={(e) => { const f = e.target.files?.[0] || null; setThemeForm({ ...themeForm, file: f, preview: f ? URL.createObjectURL(f) : themeForm.preview }); }} />
            {themeForm.preview && <div className="text-center mb-2"><img src={themeForm.preview} alt="" width={120} height={213} className="rounded border" style={{ objectFit: "cover" }} /></div>}
            <button className="btn btn-primary w-100" disabled={busy || !themeForm.name.trim() || (!themeForm.key && !themeForm.file)} onClick={saveTheme}>{busy ? "Saving…" : "Save"}</button>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={Boolean(roomForm)} onClose={() => !busy && setRoomForm(null)} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          Theme of {roomForm?.room.name || roomForm?.room.roomId}
          <IconButton sx={{ ml: "auto" }} onClick={() => setRoomForm(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {roomForm && (
          <DialogContent dividers>
            <p className="small text-muted mb-2">This room keeps the theme you set here; the owner cannot change it until you remove it.</p>
            <div className="d-flex flex-wrap gap-2 mb-3">
              {active.map((t) => (
                <button key={t.key} type="button" className={`btn p-1 border ${!roomForm.file && roomForm.key === t.key ? "border-primary border-3" : ""}`} onClick={() => setRoomForm({ ...roomForm, key: t.key, file: null, preview: "" })}>
                  <Shot src={t.image} w={60} />
                  <div className="small text-truncate" style={{ maxWidth: 64 }}>{t.name}</div>
                </button>
              ))}
            </div>
            <label className="form-label small fw-semibold mb-1">Or a picture only for this room</label>
            <input className="form-control mb-2" type="file" accept=".jpg,.jpeg,.png,.webp,.gif" onChange={(e) => { const f = e.target.files?.[0] || null; setRoomForm({ ...roomForm, file: f, preview: f ? URL.createObjectURL(f) : "" }); }} />
            {roomForm.preview && <div className="text-center mb-2"><img src={roomForm.preview} alt="" width={120} height={213} className="rounded border border-primary border-3" style={{ objectFit: "cover" }} /></div>}
            <button className="btn btn-primary w-100" disabled={busy || (!roomForm.file && !roomForm.key)} onClick={saveRoom}>{busy ? "Saving…" : "Set on this room"}</button>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

ChatroomTheme.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default ChatroomTheme;
