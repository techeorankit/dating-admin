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

type EmojiType = "emoji" | "image" | "animated";
type Pack = { _id: string; name: string; icon: string; sort: number; isActive: boolean; total: number; byType: Partial<Record<EmojiType, number>> };
type Emoji = { _id: string; packId: string; type: EmojiType; char: string; image: string; name: string; sort: number; isActive: boolean };
type PackForm = { _id?: string; name: string; icon: string; sort: string; isActive: boolean; file: File | null; preview: string };
type EmojiForm = { e: Emoji; name: string; sort: string; type: EmojiType; isActive: boolean; packId: string; char: string };

const TYPE_LABEL: Record<EmojiType, string> = { emoji: "Normal emoji", image: "Picture", animated: "Animation / GIF" };
const isPic = (icon: string) => icon.startsWith("storage/") || icon.startsWith("http");

/** a pack icon: an emoji character or an uploaded picture */
const PackIcon = ({ icon, size = 28 }: { icon: string; size?: number }) =>
  isPic(icon) ? <img src={getImageUrl(icon) || ""} alt="" width={size} height={size} style={{ objectFit: "contain" }} /> : <span style={{ fontSize: size * 0.85, lineHeight: 1 }}>{icon || "🙂"}</span>;

/**
 * Party Rooms → Emoji Chatroom: the emoji packs of the party-room chat. Normal emojis go into the message text; pictures and
 * animations (GIF / animated WebP) are sent as stickers that show in the chat and above the sender's seat. Hidden packs or
 * emojis disappear from the app at once.
 */
const EmojiChatroom = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const editable = can("Voice Room", "Edit");
  const [packs, setPacks] = useState<Pack[]>([]);
  const [packId, setPackId] = useState("");
  const [emojis, setEmojis] = useState<Emoji[]>([]);
  const [filter, setFilter] = useState<"" | EmojiType>("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [fileType, setFileType] = useState<"animated" | "image">("animated");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [packForm, setPackForm] = useState<PackForm | null>(null);
  const [emojiForm, setEmojiForm] = useState<EmojiForm | null>(null);

  useEffect(() => {
    if (!canSee("Voice Room")) router.push("/not-authorized");
  }, [canSee, router]);

  const call = async (fn: () => Promise<any>, after?: () => void) => {
    setBusy(true);
    try {
      const res: any = await fn();
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) after?.();
      return res?.status;
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const loadPacks = useCallback(() => {
    apiInstanceFetch
      .get("api/admin/royal/emoji/packs")
      .then((res: any) => {
        if (!res?.status) return setToast("error", res?.message || "Could not load packs");
        setPacks(res.data || []);
        setPackId((cur) => (cur && res.data.some((p: Pack) => p._id === cur) ? cur : res.data[0]?._id || ""));
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load packs"))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => loadPacks(), [loadPacks]);

  const loadEmojis = useCallback(() => {
    if (!packId) return setEmojis([]);
    apiInstanceFetch
      .get(`api/admin/royal/emoji/list?packId=${packId}`)
      .then((res: any) => (res?.status ? setEmojis(res.data || []) : setToast("error", res?.message || "Could not load emojis")))
      .catch((e: any) => setToast("error", e?.message || "Could not load emojis"));
  }, [packId]);
  useEffect(() => {
    setSelected(new Set());
    loadEmojis();
  }, [loadEmojis]);

  const reload = () => {
    loadPacks();
    loadEmojis();
  };

  const pack = packs.find((p) => p._id === packId);
  const shown = filter ? emojis.filter((e) => e.type === filter) : emojis;

  const savePack = () => {
    if (!packForm) return;
    const data = new FormData();
    data.append("name", packForm.name.trim());
    data.append("sort", packForm.sort || "0");
    data.append("isActive", String(packForm.isActive));
    if (packForm.file) data.append("icon", packForm.file);
    else data.append("icon", packForm.icon.trim());
    call(
      () => (packForm._id ? apiInstanceFetch.patch(`api/admin/royal/emoji/pack?id=${packForm._id}`, data) : apiInstanceFetch.post("api/admin/royal/emoji/pack", data)),
      () => {
        setPackForm(null);
        loadPacks();
      },
    );
  };

  const togglePack = (p: Pack) => {
    const data = new FormData();
    data.append("isActive", String(!p.isActive));
    call(() => apiInstanceFetch.patch(`api/admin/royal/emoji/pack?id=${p._id}`, data), loadPacks);
  };

  const deletePack = (p: Pack) => {
    if (!window.confirm(`Delete pack ${p.name} and its ${p.total} emojis?`)) return;
    call(() => apiInstanceFetch.delete(`api/admin/royal/emoji/pack?id=${p._id}`), loadPacks);
  };

  const addText = () => call(() => apiInstanceFetch.post("api/admin/royal/emoji/text", { packId, text }), () => { setText(""); reload(); });

  const upload = () => {
    const data = new FormData();
    data.append("packId", packId);
    data.append("type", fileType);
    files.forEach((f) => data.append("images", f));
    call(() => apiInstanceFetch.post("api/admin/royal/emoji/files", data), () => { setFiles([]); reload(); });
  };

  const saveEmoji = () => {
    if (!emojiForm) return;
    const { e, ...body } = emojiForm;
    call(() => apiInstanceFetch.patch(`api/admin/royal/emoji?id=${e._id}`, body), () => { setEmojiForm(null); reload(); });
  };

  const toggleEmoji = (e: Emoji) => call(() => apiInstanceFetch.patch(`api/admin/royal/emoji?id=${e._id}`, { isActive: !e.isActive }), loadEmojis);

  const deleteSelected = () => {
    if (!window.confirm(`Delete ${selected.size} selected?`)) return;
    call(() => apiInstanceFetch.patch("api/admin/royal/emoji/delete", { ids: [...selected] }), () => { setSelected(new Set()); reload(); });
  };

  const pick = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  return (
    <div className="userPage">
      <Title name="Emoji Chatroom" />
      <p className="small text-muted mb-3">
        Emojis in the party-room chat. <b>Normal emojis</b> are typed into the message; <b>pictures</b> and <b>animations (GIF / animated WebP)</b> are sent as stickers that show in the
        chat and above the sender&apos;s seat. Turned-off packs and emojis disappear from the app.
      </p>

      <div className="row g-3">
        {/* packs */}
        <div className="col-lg-3">
          <div className="d-flex align-items-center mb-2">
            <h6 className="fw-bold mb-0">Packs</h6>
            {can("Voice Room", "Create") && (
              <button className="btn btn-sm btn-outline-primary ms-auto" onClick={() => setPackForm({ name: "", icon: "😀", sort: String(packs.length + 1), isActive: true, file: null, preview: "" })}>
                <i className="bi bi-plus-lg me-1" />New pack
              </button>
            )}
          </div>
          {loading ? (
            <div className="p-3">Loading…</div>
          ) : !packs.length ? (
            <div className="p-3 text-muted small">No packs yet.</div>
          ) : (
            <div className="list-group shadow-sm">
              {packs.map((p) => (
                <div key={p._id} className={`list-group-item list-group-item-action d-flex align-items-center gap-2 ${p._id === packId ? "active" : ""}`} style={{ cursor: "pointer", opacity: p.isActive ? 1 : 0.55 }} onClick={() => setPackId(p._id)}>
                  <PackIcon icon={p.icon} />
                  <div className="flex-grow-1">
                    <div className="fw-semibold">{p.name}{!p.isActive && <span className="badge bg-secondary ms-1">Off</span>}</div>
                    <div className="small" style={{ opacity: 0.75 }}>
                      {p.total} · {p.byType.emoji || 0} emoji · {p.byType.image || 0} pic · {p.byType.animated || 0} anim
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* emojis of the pack */}
        <div className="col-lg-9">
          {pack && (
            <>
              <div className="card shadow-sm p-3 mb-3">
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <PackIcon icon={pack.icon} size={34} />
                  <h5 className="fw-bold mb-0">{pack.name}</h5>
                  <span className={`badge ${pack.isActive ? "bg-success" : "bg-secondary"}`}>{pack.isActive ? "Shown in the app" : "Hidden"}</span>
                  {editable && (
                    <div className="ms-auto d-flex gap-2">
                      <button className="btn btn-sm btn-outline-secondary" disabled={busy} onClick={() => togglePack(pack)}>{pack.isActive ? "Hide pack" : "Show pack"}</button>
                      <button className="btn btn-sm btn-outline-success" onClick={() => setPackForm({ _id: pack._id, name: pack.name, icon: isPic(pack.icon) ? "" : pack.icon, sort: String(pack.sort), isActive: pack.isActive, file: null, preview: isPic(pack.icon) ? getImageUrl(pack.icon) || "" : "" })}>
                        <i className="bi bi-pencil me-1" />Edit
                      </button>
                      {can("Voice Room", "Delete") && <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => deletePack(pack)}><i className="bi bi-trash me-1" />Delete</button>}
                    </div>
                  )}
                </div>

                {editable && (
                  <div className="row g-3 mt-1">
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold mb-1">Add normal emojis</label>
                      <textarea className="form-control mb-2" rows={2} placeholder="Paste or type emojis, e.g. 😀🎉❤️🔥" value={text} onChange={(e) => setText(e.target.value)} />
                      <button className="btn btn-sm btn-primary" disabled={busy || !text.trim()} onClick={addText}>Add emojis</button>
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold mb-1">Upload pictures / GIFs (up to 50)</label>
                      <input className="form-control form-control-sm mb-2" type="file" multiple accept=".gif,.webp,.png,.jpg,.jpeg" onChange={(e) => setFiles(Array.from(e.target.files || []))} />
                      <div className="d-flex gap-2 align-items-center">
                        <select className="form-select form-select-sm" style={{ width: 200 }} value={fileType} onChange={(e) => setFileType(e.target.value as any)} aria-label="Type">
                          <option value="animated">Animation (WebP / PNG)</option>
                          <option value="image">Picture (still)</option>
                        </select>
                        <button className="btn btn-sm btn-primary" disabled={busy || !files.length} onClick={upload}>Upload {files.length || ""}</button>
                      </div>
                      <div className="small text-muted mt-1">GIFs are always animations. Square art around 120×120 looks best.</div>
                    </div>
                  </div>
                )}
              </div>

              <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                <div className="btn-group btn-group-sm" role="group">
                  {(["", "emoji", "image", "animated"] as const).map((t) => (
                    <button key={t || "all"} className={`btn ${filter === t ? "btn-dark" : "btn-outline-dark"}`} onClick={() => setFilter(t)}>
                      {t ? TYPE_LABEL[t] : "All"} ({t ? emojis.filter((e) => e.type === t).length : emojis.length})
                    </button>
                  ))}
                </div>
                {can("Voice Room", "Delete") && selected.size > 0 && (
                  <button className="btn btn-sm btn-danger ms-auto" disabled={busy} onClick={deleteSelected}><i className="bi bi-trash me-1" />Delete {selected.size}</button>
                )}
              </div>

              <div className="card shadow-sm p-3">
                {!shown.length ? (
                  <div className="text-muted small p-3">No emojis here yet.</div>
                ) : (
                  <div className="d-flex flex-wrap gap-2">
                    {shown.map((e) => (
                      <div key={e._id} className={`border rounded-3 position-relative text-center ${selected.has(e._id) ? "border-danger border-2" : ""}`} style={{ width: 84, padding: "8px 4px 4px", opacity: e.isActive ? 1 : 0.4, background: "#fafafa" }}>
                        {can("Voice Room", "Delete") && (
                          <input type="checkbox" className="form-check-input position-absolute" style={{ top: 4, left: 4 }} checked={selected.has(e._id)} onChange={() => pick(e._id)} aria-label="Select" />
                        )}
                        <div style={{ height: 52, display: "flex", alignItems: "center", justifyContent: "center", cursor: editable ? "pointer" : "default" }} onClick={() => editable && setEmojiForm({ e, name: e.name, sort: String(e.sort), type: e.type, isActive: e.isActive, packId: e.packId, char: e.char })}>
                          {e.type === "emoji" ? <span style={{ fontSize: 36, lineHeight: 1 }}>{e.char}</span> : <img src={getImageUrl(e.image) || ""} alt={e.name} width={52} height={52} style={{ objectFit: "contain" }} />}
                        </div>
                        <div className="small text-truncate" title={e.name}>{e.type === "emoji" ? "emoji" : e.type === "animated" ? "anim" : "pic"} · {e.sort}</div>
                        {editable && (
                          <div className="form-check form-switch d-flex justify-content-center m-0">
                            <input className="form-check-input" type="checkbox" checked={e.isActive} disabled={busy} onChange={() => toggleEmoji(e)} aria-label="Shown" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <Dialog open={Boolean(packForm)} onClose={() => !busy && setPackForm(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          {packForm?._id ? "Edit pack" : "New pack"}
          <IconButton sx={{ ml: "auto" }} onClick={() => setPackForm(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {packForm && (
          <DialogContent dividers>
            <label className="form-label small fw-semibold mb-1">Name</label>
            <input className="form-control mb-2" maxLength={30} value={packForm.name} onChange={(e) => setPackForm({ ...packForm, name: e.target.value })} />
            <label className="form-label small fw-semibold mb-1">Tab icon: an emoji, or a picture</label>
            <div className="d-flex gap-2 align-items-center mb-2">
              {packForm.preview ? <img src={packForm.preview} alt="" width={36} height={36} style={{ objectFit: "contain" }} /> : <PackIcon icon={packForm.icon} size={36} />}
              <input className="form-control" style={{ width: 90 }} maxLength={16} value={packForm.icon} placeholder="😀" onChange={(e) => setPackForm({ ...packForm, icon: e.target.value, file: null, preview: "" })} />
              <input className="form-control form-control-sm" type="file" accept=".gif,.webp,.png,.jpg,.jpeg" onChange={(e) => { const f = e.target.files?.[0] || null; setPackForm({ ...packForm, file: f, preview: f ? URL.createObjectURL(f) : "" }); }} />
            </div>
            <label className="form-label small fw-semibold mb-1">Order</label>
            <input className="form-control mb-2" type="number" value={packForm.sort} onChange={(e) => setPackForm({ ...packForm, sort: e.target.value })} />
            <label className="form-check form-switch mb-3">
              <input type="checkbox" className="form-check-input" checked={packForm.isActive} onChange={(e) => setPackForm({ ...packForm, isActive: e.target.checked })} />
              <span className="form-check-label">Shown in the app</span>
            </label>
            <button className="btn btn-primary w-100" disabled={busy || !packForm.name.trim()} onClick={savePack}>{busy ? "Saving…" : "Save"}</button>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={Boolean(emojiForm)} onClose={() => !busy && setEmojiForm(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          Edit emoji
          <IconButton sx={{ ml: "auto" }} onClick={() => setEmojiForm(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {emojiForm && (
          <DialogContent dividers>
            <div className="text-center mb-3">
              {emojiForm.e.type === "emoji" ? <span style={{ fontSize: 56 }}>{emojiForm.char}</span> : <img src={getImageUrl(emojiForm.e.image) || ""} alt="" width={90} height={90} style={{ objectFit: "contain" }} />}
            </div>
            {emojiForm.e.type === "emoji" ? (
              <>
                <label className="form-label small fw-semibold mb-1">Emoji</label>
                <input className="form-control mb-2" maxLength={16} value={emojiForm.char} onChange={(e) => setEmojiForm({ ...emojiForm, char: e.target.value })} />
              </>
            ) : (
              <>
                <label className="form-label small fw-semibold mb-1">Type</label>
                <select className="form-select mb-2" value={emojiForm.type} onChange={(e) => setEmojiForm({ ...emojiForm, type: e.target.value as EmojiType })}>
                  <option value="animated">Animation / GIF</option>
                  <option value="image">Picture</option>
                </select>
                <label className="form-label small fw-semibold mb-1">Name</label>
                <input className="form-control mb-2" maxLength={40} value={emojiForm.name} onChange={(e) => setEmojiForm({ ...emojiForm, name: e.target.value })} />
              </>
            )}
            <label className="form-label small fw-semibold mb-1">Pack</label>
            <select className="form-select mb-2" value={emojiForm.packId} onChange={(e) => setEmojiForm({ ...emojiForm, packId: e.target.value })}>
              {packs.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
            <label className="form-label small fw-semibold mb-1">Order</label>
            <input className="form-control mb-2" type="number" value={emojiForm.sort} onChange={(e) => setEmojiForm({ ...emojiForm, sort: e.target.value })} />
            <label className="form-check form-switch mb-3">
              <input type="checkbox" className="form-check-input" checked={emojiForm.isActive} onChange={(e) => setEmojiForm({ ...emojiForm, isActive: e.target.checked })} />
              <span className="form-check-label">Shown in the app</span>
            </label>
            <button className="btn btn-primary w-100" disabled={busy} onClick={saveEmoji}>{busy ? "Saving…" : "Save"}</button>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

EmojiChatroom.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default EmojiChatroom;
