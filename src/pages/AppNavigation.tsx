import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useMemo, useState } from "react";

const img = (path?: string): string => (path ? getImageUrl(path) || "" : "");

type Bar = "bottom" | "top";
type Item = {
  _id: string;
  bar: Bar;
  label: string;
  screen: string;
  link: string;
  iconName: string;
  icon: string;
  activeIcon: string;
  isVisible: boolean;
  isEnabled: boolean;
  disabledMessage: string;
  badge: string;
  isCenter: boolean;
  placement: "tab" | "button";
  sort: number;
};
type Style = { backgroundImage?: string; backgroundColor?: string; activeColor?: string; textColor?: string; activeTextColor?: string };
type Form = Omit<Item, "_id" | "icon" | "activeIcon" | "sort"> & {
  _id?: string;
  iconFile: File | null;
  iconPreview: string;
  activeFile: File | null;
  activePreview: string;
  removeIcon: boolean;
  removeActiveIcon: boolean;
};

// what an item can open (must match NAV_SCREENS in the backend)
const PAGES: [string, string][] = [
  ["party", "Rooms (party room list)"],
  ["moments", "Moments"],
  ["messages", "Messages"],
  ["me", "Profile (Me)"],
  ["match", "Match"],
  ["explore", "Explore"],
  ["games", "Games"],
  ["live", "Live list"],
];
const ACTIONS: [string, string][] = [
  ["search", "Search"],
  ["myRoom", "My room"],
  ["create", "Create (room / live menu)"],
  ["goLive", "Go live"],
  ["wheel", "Lucky wheel"],
  ["ranking", "Ranking"],
  ["mall", "Mall"],
  ["family", "Guild / Family"],
  ["wallet", "Wallet"],
  ["topup", "Top up coins"],
  ["cp", "CP"],
  ["weeklyStar", "Weekly star"],
  ["level", "Level"],
];
const SCREEN_LABEL = Object.fromEntries([...PAGES, ...ACTIONS, ["link", "Web link"]]);
const PAGE_KEYS = new Set(PAGES.map((p) => p[0]));

// built-in icons the app draws (must match NAV_ICONS), with a look-alike for this page
const ICONS: Record<string, string> = {
  favorite: "bi-heart-fill",
  public: "bi-globe2",
  chat: "bi-chat-dots-fill",
  person: "bi-person-fill",
  mic: "bi-mic-fill",
  celebration: "bi-stars",
  sports_esports: "bi-controller",
  videocam: "bi-camera-video-fill",
  search: "bi-search",
  add: "bi-plus-lg",
  casino: "bi-dice-5-fill",
  emoji_events: "bi-trophy-fill",
  store: "bi-shop",
  groups: "bi-people-fill",
  photo: "bi-image-fill",
  wallet: "bi-wallet2",
  home: "bi-house-fill",
  star: "bi-star-fill",
  explore: "bi-compass-fill",
  notifications: "bi-bell-fill",
  local_fire_department: "bi-fire",
  card_giftcard: "bi-gift-fill",
  diamond: "bi-gem",
  crown: "bi-award-fill",
};

const COLORS: { key: keyof Style; label: string }[] = [
  { key: "backgroundColor", label: "Bar colour" },
  { key: "activeColor", label: "Selected colour" },
  { key: "textColor", label: "Text colour" },
  { key: "activeTextColor", label: "Selected text" },
];

const emptyForm = (bar: Bar): Form => ({
  bar,
  label: "",
  screen: bar === "bottom" ? "games" : "live",
  link: "",
  iconName: "star",
  isVisible: true,
  isEnabled: true,
  disabledMessage: "",
  badge: "",
  isCenter: false,
  placement: "tab",
  iconFile: null,
  iconPreview: "",
  activeFile: null,
  activePreview: "",
  removeIcon: false,
  removeActiveIcon: false,
});

const ItemIcon = ({ item, size = 26 }: { item: { icon?: string; iconName?: string }; size?: number }) =>
  item.icon ? (
    <img src={img(item.icon)} alt="" style={{ width: size, height: size, objectFit: "contain" }} />
  ) : (
    <i className={`bi ${ICONS[item.iconName || ""] || "bi-app"}`} style={{ fontSize: size * 0.8 }} />
  );

/**
 * App navigation: the items of the app's bottom bar and top header bar (add, edit, hide, disable, delete, order),
 * each item's icon (built-in or uploaded picture) and each bar's look (background picture and colours).
 * Changes reach the app the next time it opens the home screen.
 */
const AppNavigation = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const [bar, setBar] = useState<Bar>("bottom");
  const [items, setItems] = useState<Item[]>([]);
  const [style, setStyle] = useState<Style>({});
  const [bgFile, setBgFile] = useState<File | null>(null);
  const [bgPreview, setBgPreview] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Form | null>(null);

  useEffect(() => {
    if (!canSee("App Navigation")) router.push("/not-authorized");
  }, [canSee, router]);

  const creatable = can("App Navigation", "Create");
  const editable = can("App Navigation", "Edit");
  const deletable = can("App Navigation", "Delete");

  const load = useCallback(() => {
    setLoading(true);
    apiInstanceFetch
      .get(`api/admin/royal/appNav/list?bar=${bar}`)
      .then((res: any) => {
        if (!res?.status) return setToast("error", res?.message || "Could not load");
        setItems(res.data?.items || []);
        setStyle(res.data?.style || {});
        setBgFile(null);
        setBgPreview(res.data?.style?.backgroundImage ? img(res.data.style.backgroundImage) : "");
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load"))
      .finally(() => setLoading(false));
  }, [bar]);

  useEffect(() => load(), [load]);

  const send = async (fn: () => Promise<any>, after?: () => void) => {
    setBusy(true);
    try {
      const res: any = await fn();
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        after?.();
        load();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const visible = useMemo(() => items.filter((i) => i.isVisible), [items]);

  // ── items ──
  const toggle = (i: Item, key: "isVisible" | "isEnabled") => {
    const data = new FormData();
    data.append(key, String(!i[key]));
    send(() => apiInstanceFetch.patch(`api/admin/royal/appNav/update?id=${i._id}`, data));
  };

  const move = (index: number, dir: -1 | 1) => {
    const next = [...items];
    const j = index + dir;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j], next[index]];
    setItems(next);
    send(() => apiInstanceFetch.patch("api/admin/royal/appNav/reorder", { bar, ids: next.map((x) => x._id).join(",") }));
  };

  const remove = (i: Item) => {
    if (!window.confirm(`Delete "${i.label}" from the ${bar} bar?`)) return;
    send(() => apiInstanceFetch.delete(`api/admin/royal/appNav/delete?id=${i._id}`));
  };

  const edit = (i: Item) =>
    setForm({
      ...i,
      iconFile: null,
      iconPreview: i.icon ? img(i.icon) : "",
      activeFile: null,
      activePreview: i.activeIcon ? img(i.activeIcon) : "",
      removeIcon: false,
      removeActiveIcon: false,
    });

  const pickImage = (file: File | null, then: (f: File | null, url: string) => void) => {
    if (file && !/^image\//.test(file.type)) return setToast("error", "Choose a picture (PNG, WEBP, JPG or GIF)");
    then(file, file ? URL.createObjectURL(file) : "");
  };

  const save = () => {
    if (!form) return;
    if (!form.label.trim()) return setToast("error", "Enter the label");
    if (form.screen === "link" && !/^https:\/\/\S+$/i.test(form.link.trim())) return setToast("error", "The link must start with https://");
    const data = new FormData();
    data.append("bar", form.bar);
    data.append("label", form.label.trim());
    data.append("screen", form.screen);
    data.append("link", form.screen === "link" ? form.link.trim() : "");
    data.append("iconName", form.iconName || "");
    data.append("isVisible", String(form.isVisible));
    data.append("isEnabled", String(form.isEnabled));
    data.append("disabledMessage", form.disabledMessage.trim());
    data.append("badge", form.badge.trim());
    data.append("isCenter", String(form.bar === "bottom" && form.isCenter));
    data.append("placement", form.bar === "top" ? form.placement : "tab");
    if (form.iconFile) data.append("icon", form.iconFile);
    else if (form.removeIcon) data.append("removeIcon", "true");
    if (form.activeFile) data.append("activeIcon", form.activeFile);
    else if (form.removeActiveIcon) data.append("removeActiveIcon", "true");
    send(
      () => (form._id ? apiInstanceFetch.patch(`api/admin/royal/appNav/update?id=${form._id}`, data) : apiInstanceFetch.post("api/admin/royal/appNav/create", data)),
      () => setForm(null),
    );
  };

  // ── bar look ──
  const saveStyle = (removeBackground = false) => {
    for (const c of COLORS) {
      const v = (style[c.key] || "").trim();
      if (v && !/^#[0-9a-f]{6}$/i.test(v)) return setToast("error", `${c.label} must look like #RRGGBB`);
    }
    const data = new FormData();
    for (const c of COLORS) data.append(c.key, (style[c.key] || "").trim());
    if (bgFile) data.append("backgroundImage", bgFile);
    if (removeBackground) data.append("removeBackgroundImage", "true");
    send(() => apiInstanceFetch.patch(`api/admin/royal/appNav/style?bar=${bar}`, data));
  };

  // ── preview of the bar as the app draws it ──
  const preview = (
    <div
      className="rounded-3 p-2 d-flex align-items-center gap-1 position-relative overflow-hidden"
      style={{
        minHeight: 70,
        background: style.backgroundColor || (bar === "bottom" ? "linear-gradient(#0F3D3E,#06201F)" : "#1d0b45"),
        backgroundImage: bgPreview ? `url(${bgPreview})` : undefined,
        backgroundSize: "cover",
        backgroundPosition: "center",
        border: "2px solid #E8B33A",
      }}
    >
      {visible.map((i, n) => {
        const selected = n === 0;
        const button = bar === "top" && i.placement === "button";
        return (
          <div
            key={i._id}
            className={`text-center position-relative ${button ? "ms-auto" : "flex-fill"}`}
            style={{
              opacity: i.isEnabled ? 1 : 0.4,
              color: selected ? style.activeTextColor || "#FFE9A8" : style.textColor || "#fff",
              background: i.isCenter ? "#C2103A" : selected && !button ? style.activeColor || "rgba(255,90,78,.8)" : "transparent",
              borderRadius: i.isCenter ? "50% 50% 40% 40%" : button ? "50%" : 10,
              padding: button ? 6 : "4px 2px",
              transform: i.isCenter ? "translateY(-6px) scale(1.08)" : undefined,
              maxWidth: button ? 40 : undefined,
            }}
          >
            {i.badge && <span className="badge bg-danger position-absolute top-0 end-0" style={{ fontSize: 8 }}>{i.badge}</span>}
            {(bar === "bottom" || button) && <div><ItemIcon item={i} size={22} /></div>}
            {!button && <div style={{ fontSize: 11, fontWeight: 800 }}>{i.label}</div>}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="userPage">
      <Title name="App Navigation" />
      <p className="text-muted small mb-2">
        The app&apos;s <strong>bottom bar</strong> and <strong>top header bar</strong>: add, change, hide, disable, delete and order items; set each item&apos;s icon and each
        bar&apos;s background. The app picks up changes the next time the home screen opens.
      </p>

      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <div className="btn-group" role="tablist">
          {(["bottom", "top"] as const).map((b) => (
            <button key={b} type="button" role="tab" aria-selected={bar === b} className={`btn btn-sm ${bar === b ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setBar(b)}>
              {b === "bottom" ? "Bottom bar" : "Top header bar"}
            </button>
          ))}
        </div>
        {creatable && (
          <button className="btn btn-primary btn-sm ms-auto" onClick={() => setForm(emptyForm(bar))}>
            <i className="bi bi-plus-lg me-1" />
            Add item
          </button>
        )}
      </div>

      {loading ? (
        <div className="p-4 text-center">Loading…</div>
      ) : (
        <>
          <div className="card shadow-sm mb-3">
            <div className="card-body">
              <div className="d-flex align-items-center mb-2">
                <h6 className="mb-0 fw-bold">Preview</h6>
                <span className="small text-muted ms-2">({visible.length} shown{bar === "bottom" ? ", at most 7" : ""}; the first item is shown selected)</span>
              </div>
              {preview}
            </div>
          </div>

          <div className="row g-3">
            <div className="col-12 col-xl-8">
              <div className="card shadow-sm">
                <div className="table-responsive">
                  <table className="table align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th style={{ width: 70 }}>Order</th>
                        <th>Item</th>
                        <th>Opens</th>
                        <th className="text-center">Shown</th>
                        <th className="text-center">Enabled</th>
                        <th className="text-end">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((i, n) => (
                        <tr key={i._id} className={i.isVisible ? "" : "opacity-50"}>
                          <td>
                            {editable && (
                              <div className="btn-group-vertical btn-group-sm">
                                <button className="btn btn-outline-secondary py-0" disabled={busy || n === 0} onClick={() => move(n, -1)} aria-label="Move up">
                                  <i className="bi bi-chevron-up" />
                                </button>
                                <button className="btn btn-outline-secondary py-0" disabled={busy || n === items.length - 1} onClick={() => move(n, 1)} aria-label="Move down">
                                  <i className="bi bi-chevron-down" />
                                </button>
                              </div>
                            )}
                          </td>
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              <span className="d-inline-flex align-items-center justify-content-center rounded-3 bg-light border" style={{ width: 40, height: 40 }}>
                                <ItemIcon item={i} />
                              </span>
                              <div>
                                <div className="fw-semibold">
                                  {i.label}
                                  {i.badge && <span className="badge bg-danger ms-1">{i.badge}</span>}
                                </div>
                                <div className="d-flex flex-wrap gap-1 mt-1">
                                  {i.isCenter && <span className="badge bg-warning text-dark">Centre button</span>}
                                  {bar === "top" && <span className="badge bg-light text-dark border">{i.placement === "button" ? "Right button" : "Tab"}</span>}
                                  {!i.isEnabled && <span className="badge bg-secondary">Disabled{i.disabledMessage ? `: ${i.disabledMessage}` : ""}</span>}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="small">
                            {SCREEN_LABEL[i.screen] || i.screen}
                            {i.screen === "link" && <div className="text-muted text-truncate" style={{ maxWidth: 180 }}>{i.link}</div>}
                            {bar === "bottom" && !PAGE_KEYS.has(i.screen) && <div className="text-muted">opens on top</div>}
                          </td>
                          <td className="text-center">
                            <div className="form-check form-switch d-inline-block mb-0">
                              <input className="form-check-input" type="checkbox" role="switch" checked={i.isVisible} disabled={!editable || busy} onChange={() => toggle(i, "isVisible")} aria-label="Shown in app" />
                            </div>
                          </td>
                          <td className="text-center">
                            <div className="form-check form-switch d-inline-block mb-0">
                              <input className="form-check-input" type="checkbox" role="switch" checked={i.isEnabled} disabled={!editable || busy} onChange={() => toggle(i, "isEnabled")} aria-label="Enabled" />
                            </div>
                          </td>
                          <td className="text-end text-nowrap">
                            {editable && <button className="btn btn-sm btn-outline-primary me-1" onClick={() => edit(i)}>Edit</button>}
                            {deletable && <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => remove(i)}>Delete</button>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="col-12 col-xl-4">
              <div className="card shadow-sm">
                <div className="card-body">
                  <h6 className="fw-bold">Bar look</h6>
                  <label className="form-label small fw-semibold mb-1">Background picture</label>
                  <div className="mb-2 rounded-3 border" style={{ height: 70, background: bgPreview ? `url(${bgPreview}) center/cover` : "#f1f1f5" }}>
                    {!bgPreview && <div className="h-100 d-flex align-items-center justify-content-center text-muted small">The app&apos;s own design</div>}
                  </div>
                  {editable && (
                    <input
                      className="form-control form-control-sm mb-2"
                      type="file"
                      accept="image/*"
                      onChange={(e) => pickImage(e.target.files?.[0] || null, (f, url) => {
                        setBgFile(f);
                        setBgPreview(url || (style.backgroundImage ? img(style.backgroundImage) : ""));
                      })}
                    />
                  )}
                  <div className="small text-muted mb-2">Wide picture, e.g. 1080 × {bar === "bottom" ? "220" : "160"} px.</div>
                  <div className="row g-2">
                    {COLORS.map((c) => (
                      <div className="col-6" key={c.key}>
                        <label className="form-label small fw-semibold mb-1">{c.label}</label>
                        <div className="input-group input-group-sm">
                          <input
                            type="color"
                            className="form-control form-control-color"
                            value={/^#[0-9a-f]{6}$/i.test(style[c.key] || "") ? (style[c.key] as string) : "#000000"}
                            disabled={!editable}
                            onChange={(e) => setStyle({ ...style, [c.key]: e.target.value })}
                            title={c.label}
                          />
                          <input className="form-control" placeholder="default" value={style[c.key] || ""} disabled={!editable} onChange={(e) => setStyle({ ...style, [c.key]: e.target.value })} />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="small text-muted mt-1">Leave a colour empty to keep the app&apos;s own design.</div>
                  {editable && (
                    <div className="d-flex gap-2 mt-3">
                      <button className="btn btn-primary btn-sm flex-fill" disabled={busy} onClick={() => saveStyle(false)}>Save look</button>
                      {style.backgroundImage && (
                        <button className="btn btn-outline-danger btn-sm" disabled={busy} onClick={() => saveStyle(true)}>Remove picture</button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      <Dialog open={Boolean(form)} onClose={() => !busy && setForm(null)} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          {form?._id ? "Edit item" : `Add item to the ${bar === "bottom" ? "bottom bar" : "top header bar"}`}
          <IconButton sx={{ ml: "auto" }} onClick={() => setForm(null)} aria-label="Close">
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        {form && (
          <DialogContent dividers>
            <div className="row g-2">
              <div className="col-8">
                <label className="form-label small fw-semibold mb-1">Label</label>
                <input className="form-control" maxLength={20} value={form.label} placeholder="e.g. Games" onChange={(e) => setForm({ ...form, label: e.target.value })} />
              </div>
              <div className="col-4">
                <label className="form-label small fw-semibold mb-1">Badge</label>
                <input className="form-control" maxLength={6} value={form.badge} placeholder="NEW" onChange={(e) => setForm({ ...form, badge: e.target.value })} />
              </div>
            </div>

            <label className="form-label small fw-semibold mb-1 mt-2">Opens</label>
            <select className="form-select" value={form.screen} onChange={(e) => setForm({ ...form, screen: e.target.value })}>
              <optgroup label={form.bar === "bottom" ? "Pages (shown inside the bar)" : "Pages"}>
                {PAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </optgroup>
              <optgroup label="Actions (open on top)">
                {ACTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </optgroup>
              <optgroup label="Other">
                <option value="link">Web link</option>
              </optgroup>
            </select>
            {form.screen === "link" && (
              <input className="form-control mt-2" maxLength={300} value={form.link} placeholder="https://…" onChange={(e) => setForm({ ...form, link: e.target.value })} />
            )}

            {form.bar === "top" && (
              <>
                <label className="form-label small fw-semibold mb-1 mt-2">Shown as</label>
                <div className="d-flex gap-2">
                  {(["tab", "button"] as const).map((p) => (
                    <button key={p} type="button" aria-pressed={form.placement === p} className={`btn btn-sm flex-fill ${form.placement === p ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setForm({ ...form, placement: p })}>
                      {p === "tab" ? "Text tab (left)" : "Round icon button (right)"}
                    </button>
                  ))}
                </div>
              </>
            )}

            <label className="form-label small fw-semibold mb-1 mt-3">Icon</label>
            <div className="d-flex flex-wrap gap-1 mb-2">
              {Object.entries(ICONS).map(([k, cls]) => (
                <button
                  key={k}
                  type="button"
                  title={k}
                  aria-pressed={form.iconName === k}
                  className={`btn btn-sm ${form.iconName === k ? "btn-dark" : "btn-outline-secondary"}`}
                  style={{ width: 38 }}
                  onClick={() => setForm({ ...form, iconName: k })}
                >
                  <i className={`bi ${cls}`} />
                </button>
              ))}
            </div>
            <div className="row g-2">
              <div className="col-6">
                <label className="form-label small mb-1">Own picture (replaces the icon)</label>
                <div className="d-flex align-items-center gap-2 mb-1">
                  <span className="rounded border bg-light d-inline-flex align-items-center justify-content-center" style={{ width: 44, height: 44 }}>
                    {form.iconPreview && !form.removeIcon ? <img src={form.iconPreview} alt="" style={{ width: 36, height: 36, objectFit: "contain" }} /> : <i className={`bi ${ICONS[form.iconName] || "bi-app"}`} />}
                  </span>
                  {form.iconPreview && !form.removeIcon && (
                    <button type="button" className="btn btn-link btn-sm text-danger p-0" onClick={() => setForm({ ...form, iconFile: null, iconPreview: "", removeIcon: true })}>Remove</button>
                  )}
                </div>
                <input className="form-control form-control-sm" type="file" accept="image/*" onChange={(e) => pickImage(e.target.files?.[0] || null, (f, url) => setForm({ ...form, iconFile: f, iconPreview: url, removeIcon: false }))} />
              </div>
              <div className="col-6">
                <label className="form-label small mb-1">Picture when selected (optional)</label>
                <div className="d-flex align-items-center gap-2 mb-1">
                  <span className="rounded border bg-light d-inline-flex align-items-center justify-content-center" style={{ width: 44, height: 44 }}>
                    {form.activePreview && !form.removeActiveIcon ? <img src={form.activePreview} alt="" style={{ width: 36, height: 36, objectFit: "contain" }} /> : <span className="small text-muted">same</span>}
                  </span>
                  {form.activePreview && !form.removeActiveIcon && (
                    <button type="button" className="btn btn-link btn-sm text-danger p-0" onClick={() => setForm({ ...form, activeFile: null, activePreview: "", removeActiveIcon: true })}>Remove</button>
                  )}
                </div>
                <input className="form-control form-control-sm" type="file" accept="image/*" onChange={(e) => pickImage(e.target.files?.[0] || null, (f, url) => setForm({ ...form, activeFile: f, activePreview: url, removeActiveIcon: false }))} />
              </div>
            </div>
            <div className="small text-muted mt-1">Square PNG or WEBP with a clear background, e.g. 96 × 96 px.</div>

            <div className="mt-3 d-flex flex-column gap-2">
              <div className="form-check form-switch">
                <input className="form-check-input" type="checkbox" role="switch" id="nav-visible" checked={form.isVisible} onChange={(e) => setForm({ ...form, isVisible: e.target.checked })} />
                <label className="form-check-label" htmlFor="nav-visible">Show in the app</label>
              </div>
              <div className="form-check form-switch">
                <input className="form-check-input" type="checkbox" role="switch" id="nav-enabled" checked={form.isEnabled} onChange={(e) => setForm({ ...form, isEnabled: e.target.checked })} />
                <label className="form-check-label" htmlFor="nav-enabled">Enabled (when off it shows greyed out and cannot be opened)</label>
              </div>
              {!form.isEnabled && (
                <input className="form-control form-control-sm" maxLength={80} value={form.disabledMessage} placeholder="Message when tapped, e.g. Coming soon" onChange={(e) => setForm({ ...form, disabledMessage: e.target.value })} />
              )}
              {form.bar === "bottom" && (
                <div className="form-check form-switch">
                  <input className="form-check-input" type="checkbox" role="switch" id="nav-center" checked={form.isCenter} onChange={(e) => setForm({ ...form, isCenter: e.target.checked })} />
                  <label className="form-check-label" htmlFor="nav-center">Raised centre button (only one; the others move aside)</label>
                </div>
              )}
            </div>
            <button className="btn btn-primary w-100 mt-3" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</button>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

AppNavigation.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default AppNavigation;
