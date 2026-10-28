import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import ToggleSwitch from "@/extra/TogggleSwitch";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { formatCoins } from "@/utils/number";
import { basePath } from "@/utils/config";
import { getDefaultCurrency } from "@/store/settingSlice";
import { RootStore } from "@/store/store";
import countriesData from "@/api/countries.json";
import { FilterInput, Pager, downloadCsv, fmtTime } from "@/component/guild/GuildUi";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useRouter } from "next/router";
import { useDispatch, useSelector } from "react-redux";
import React, { useCallback, useEffect, useMemo, useState } from "react";

type Guild = {
  _id: string;
  kind: "agency" | "guild";
  familyId: string;
  agencyCode: string;
  hasGuild: boolean;
  name: string;
  image: string;
  memberCount: number;
  isBlock: boolean;
  level: number;
  exp: number;
  levelName: string;
  familyType: "voice" | "live";
  ownerDream: string;
  owner: { name?: string; image?: string } | null;
  commission: number;
  email: string;
  countryCode: number;
  mobileNumber: number;
  whatsapp: string;
  country: string;
  countryFlagImage: string;
  description: string;
  totalHosts: number;
  hostCoins: number;
  totalEarnings: number;
  netAvailableEarnings: number;
  createdAt: string;
};
type Filters = { guildId: string; name: string; ownerDream: string; isBlock: string };
type Form = {
  _id?: string;
  kind?: Guild["kind"];
  ownerDream: string;
  name: string;
  file: File | null;
  preview: string;
  commission: string;
  countryCode: string;
  mobileNumber: string;
  whatsapp: string;
  country: string;
  description: string;
  familyType: "voice" | "live";
};
const NONE: Filters = { guildId: "", name: "", ownerDream: "", isBlock: "" };

const COUNTRIES = (countriesData as any[])
  .filter((c) => c?.name?.common && c?.flags?.png)
  .map((c) => ({ name: c.name.common as string, flag: c.flags.png as string }))
  .sort((a, b) => a.name.localeCompare(b.name));
const flagOf = (country: string) => COUNTRIES.find((c) => c.name.toLowerCase() === country.trim().toLowerCase())?.flag || "";

const query = (f: Filters, start: number, limit: number) => {
  const q = new URLSearchParams({ start: String(start), limit: String(limit) });
  Object.entries(f).forEach(([k, v]) => v.trim() && q.set(k, v.trim()));
  return q.toString();
};

/**
 * Guild → Guild information management: every agency (with the Agency page's columns, enable/disable and edit)
 * and its guild page in the app, plus guilds made in the app. New makes an agency and its guild; Delete removes both.
 */
const GuildInfo = () => {
  const router = useRouter();
  const dispatch = useDispatch();
  const { can, canSee } = usePermission();
  const { defaultCurrency } = useSelector((state: RootStore) => state.setting);
  const [filters, setFilters] = useState<Filters>(NONE);
  const [applied, setApplied] = useState<Filters>(NONE);
  const [rows, setRows] = useState<Guild[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const cur = defaultCurrency?.symbol || "";
  const canEdit = can("Family", "Edit");
  const canDelete = can("Family", "Delete");

  useEffect(() => {
    if (!canSee("Family")) router.push("/not-authorized");
  }, [canSee, router]);

  useEffect(() => {
    dispatch(getDefaultCurrency());
  }, [dispatch]);

  const load = useCallback(() => {
    setLoading(true);
    apiInstanceFetch
      .get(`api/admin/royal/guild/list?${query(applied, page, size)}`)
      .then((res: any) => {
        if (!res?.status) return setToast("error", res?.message || "Could not load guilds");
        setRows(res.data?.rows || []);
        setTotal(res.data?.total || 0);
        setSelected([]);
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load guilds"))
      .finally(() => setLoading(false));
  }, [applied, page, size]);

  useEffect(() => load(), [load]);

  const search = (next: Filters = filters) => {
    setPage(1);
    setApplied({ ...next });
  };
  const chosen = rows.filter((r) => selected.includes(r._id));

  const blank: Form = { ownerDream: "", name: "", file: null, preview: "", commission: "", countryCode: "", mobileNumber: "", whatsapp: "", country: "", description: "", familyType: "voice" };
  //EXP of one agency: add, take or set
  const [expForm, setExpForm] = useState<{ g: Guild; mode: "add" | "subtract" | "set"; amount: string; note: string } | null>(null);
  const openEdit = (g: Guild) =>
    setForm({
      _id: g._id,
      kind: g.kind,
      ownerDream: g.ownerDream,
      name: g.name,
      file: null,
      preview: g.image ? getImageUrl(g.image) || "" : "",
      commission: g.commission ? String(g.commission) : "",
      countryCode: g.countryCode ? String(g.countryCode) : "",
      mobileNumber: g.mobileNumber ? String(g.mobileNumber) : "",
      whatsapp: g.whatsapp || "",
      country: g.country ? COUNTRIES.find((c) => c.name.toLowerCase() === g.country.toLowerCase())?.name || g.country : "",
      description: g.description || "",
      familyType: g.familyType || "voice",
    });

  const save = async () => {
    if (!form) return;
    const data = new FormData();
    if (!form._id) data.append("ownerDream", form.ownerDream.trim());
    data.append("name", form.name.trim());
    data.append("familyType", form.familyType);
    if (form.file) data.append("image", form.file);
    if (form.kind === "agency") {
      data.append("commission", form.commission.trim());
      data.append("countryCode", form.countryCode.trim());
      data.append("mobileNumber", form.mobileNumber.trim());
      data.append("whatsapp", form.whatsapp.trim());
      data.append("description", form.description.trim());
      if (form.country.trim()) {
        data.append("country", form.country.trim());
        if (flagOf(form.country)) data.append("countryFlagImage", flagOf(form.country));
      }
    }
    setBusy(true);
    try {
      const res: any = form._id
        ? await apiInstanceFetch.patch(`api/admin/royal/guild/revise?id=${form._id}&kind=${form.kind}`, data)
        : await apiInstanceFetch.post("api/admin/royal/guild/create", data);
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setForm(null);
        load();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const toggleBlock = async (g: Guild) => {
    const next = !g.isBlock;
    setRows((list) => list.map((r) => (r._id === g._id ? { ...r, isBlock: next } : r)));
    try {
      const res: any = await apiInstanceFetch.patch(`api/admin/royal/guild/block?id=${g._id}`, { isBlock: next });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (!res?.status) load();
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
      load();
    }
  };

  const remove = async (list: Guild[]) => {
    if (!list.length) return;
    const what = list.length === 1 ? `"${list[0].name}"` : `${list.length} guilds`;
    if (!window.confirm(`Delete ${what}? The agency is removed, all members leave and the guild closes. This cannot be undone.`)) return;
    setBusy(true);
    let ok = 0;
    for (const g of list) {
      try {
        const res: any = await apiInstanceFetch.delete(`api/admin/royal/guild/delete?id=${g._id}&kind=${g.kind}`);
        if (res?.status) ok++;
        else setToast("error", res?.message || "Failed");
      } catch (e: any) {
        setToast("error", e?.message || "Failed");
      }
    }
    setBusy(false);
    if (ok) setToast("success", `${ok} guild(s) deleted.`);
    load();
  };

  const saveExp = async () => {
    if (!expForm) return;
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.patch("api/admin/royal/guild/exp", { familyId: expForm.g._id, mode: expForm.mode, amount: expForm.amount, note: expForm.note });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setExpForm(null);
        load();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const manageHosts = (g: Guild) => {
    try {
      localStorage.setItem("agencyData", JSON.stringify({ ...g, _id: g._id, agencyCode: g.agencyCode }));
    } catch {}
    router.push({ pathname: "/Host/AgencyWiseHost", query: { id: g._id } });
  };

  const exportAll = async () => {
    try {
      const res: any = await apiInstanceFetch.get(`api/admin/royal/guild/list?${query(applied, 1, 5000)}`);
      const list: Guild[] = res?.data?.rows || [];
      downloadCsv(
        "guilds",
        ["Guild ID", "Agency code", "Guild name", "Owner Dream ID", "Owner", "Level", "Members", "Commission (%)", "Email", "Mobile", "WhatsApp", "Country", "Total host", "Host coin", `Total earning (${cur})`, `Net available earning (${cur})`, "Status", "Photo", "Created"],
        list.map((g) => [
          g.familyId, g.agencyCode, g.name, g.ownerDream, g.owner?.name, g.level, g.memberCount, g.commission, g.email,
          g.countryCode && g.mobileNumber ? `+${g.countryCode} ${g.mobileNumber}` : "", g.whatsapp, g.country, g.totalHosts, g.hostCoins,
          g.totalEarnings, g.netAvailableEarnings, g.kind === "agency" ? (g.isBlock ? "Disabled" : "Enabled") : "", g.image ? getImageUrl(g.image) : "", fmtTime(g.createdAt),
        ]),
      );
    } catch (e: any) {
      setToast("error", e?.message || "Export failed");
    }
  };

  const pick = (file: File | null) => form && setForm({ ...form, file, preview: file ? URL.createObjectURL(file) : form.preview });
  const columns = 19 + (canEdit || canDelete ? 1 : 0);
  const countryOptions = useMemo(() => COUNTRIES.map((c) => <option key={c.name} value={c.name} />), []);

  return (
    <div className="userPage">
      <Title name="Guild information management" />
      <div className="d-flex flex-wrap gap-3 mb-2">
        <FilterInput label="Guild ID / Agency code" value={filters.guildId} onChange={(v) => setFilters({ ...filters, guildId: v })} onEnter={() => search()} />
        <FilterInput label="Guild name" value={filters.name} onChange={(v) => setFilters({ ...filters, name: v })} onEnter={() => search()} />
        <FilterInput label="Owner Dream ID" value={filters.ownerDream} onChange={(v) => setFilters({ ...filters, ownerDream: v })} onEnter={() => search()} />
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold small text-nowrap">Status</label>
          <select className="form-select form-select-sm" style={{ width: 140 }} value={filters.isBlock} onChange={(e) => { const next = { ...filters, isBlock: e.target.value }; setFilters(next); search(next); }}>
            <option value="">All</option>
            <option value="false">Enabled</option>
            <option value="true">Disabled</option>
          </select>
        </div>
        <button className="btn btn-sm btn-primary px-3" onClick={() => search()}><i className="bi bi-search me-1" />Search</button>
        <button className="btn btn-sm btn-outline-secondary px-3" onClick={() => { setFilters(NONE); setApplied(NONE); setPage(1); }}><i className="bi bi-arrow-clockwise me-1" />Reset</button>
      </div>

      <div className="d-flex gap-2 mb-2">
        {can("Family", "Create") && (
          <button className="btn btn-sm btn-outline-primary" onClick={() => setForm({ ...blank })}>
            <i className="bi bi-plus-lg me-1" />New
          </button>
        )}
        {canDelete && (
          <button className="btn btn-sm btn-outline-danger" disabled={!chosen.length || busy} onClick={() => remove(chosen)}><i className="bi bi-trash me-1" />Delete selected</button>
        )}
        <button className="btn btn-sm btn-outline-warning" onClick={exportAll}><i className="bi bi-download me-1" />Export</button>
        <button className="btn btn-sm btn-light border ms-auto rounded-circle" onClick={load} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>

      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-center small">
            <thead className="table-light">
              <tr className="text-nowrap">
                <th><input type="checkbox" className="form-check-input" aria-label="Select all" checked={rows.length > 0 && selected.length === rows.length} onChange={(e) => setSelected(e.target.checked ? rows.map((r) => r._id) : [])} /></th>
                <th>No</th>
                <th>Agency</th>
                <th>Guild ID</th>
                <th>Owner Dream ID</th>
                <th>Level</th>
                <th>Members</th>
                <th title="Agency level, EXP and type (Agency Level page)">Level / EXP</th>
                <th>Commission (%)</th>
                <th>Email</th>
                <th>Mobile Number</th>
                <th>WhatsApp</th>
                <th>Country</th>
                <th>Total Host</th>
                <th>Host Coin</th>
                <th>Total Earning ({cur})</th>
                <th>Net Available Earning ({cur})</th>
                <th>Created At</th>
                <th title="Disabled agencies are blocked, as on the Agency page">Enable / Disable</th>
                {(canEdit || canDelete) && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={columns} className="p-4">Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={columns} className="p-4 text-muted">No guilds.</td></tr>
              ) : (
                rows.map((g, i) => {
                  const agency = g.kind === "agency";
                  return (
                    <tr key={g._id} className={selected.includes(g._id) ? "table-active" : ""}>
                      <td><input type="checkbox" className="form-check-input" aria-label={`Select ${g.name}`} checked={selected.includes(g._id)} onChange={(e) => setSelected(e.target.checked ? [...selected, g._id] : selected.filter((x) => x !== g._id))} /></td>
                      <td>{(page - 1) * size + i + 1}</td>
                      <td>
                        <div className="d-flex align-items-center gap-2 text-start" style={{ minWidth: 200 }}>
                          <img
                            src={getImageUrl(g.image || g.owner?.image || "") || `${basePath}/images/male.png`}
                            alt=""
                            width={48}
                            height={48}
                            style={{ objectFit: "cover", borderRadius: "50%", flexShrink: 0 }}
                            onError={(e: any) => { e.target.onerror = null; e.target.src = `${basePath}/images/male.png`; }}
                          />
                          <div>
                            <div className="fw-semibold">{g.name}</div>
                            <div className="text-muted">{g.agencyCode || "App guild"}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        {g.hasGuild || !agency ? g.familyId : <span className="badge bg-light text-secondary border">no guild page</span>}
                      </td>
                      <td>
                        {g.ownerDream || "—"}
                        {g.owner?.name && <div className="text-muted">{g.owner.name}</div>}
                      </td>
                      <td>{g.level}</td>
                      <td>{g.memberCount}</td>
                      <td className="text-nowrap">
                        {g.hasGuild || g.kind === "guild" ? (
                          <>
                            <span className="badge bg-warning-subtle text-dark border">Level {g.levelName || "-"}</span>
                            <div className="text-muted">{(g.exp || 0).toLocaleString()} EXP</div>
                            <div className="text-muted text-capitalize">{g.familyType || "voice"}</div>
                          </>
                        ) : "—"}
                      </td>
                      <td>{agency ? `${formatCoins(g.commission)} %` : "—"}</td>
                      <td className="text-lowercase">{g.email || "—"}</td>
                      <td className="text-nowrap">{g.countryCode && g.mobileNumber ? `+${g.countryCode} ${g.mobileNumber}` : "—"}</td>
                      <td className="text-nowrap">{g.whatsapp || "—"}</td>
                      <td>
                        {g.country ? (
                          <div className="d-flex align-items-center justify-content-center gap-2 text-capitalize text-nowrap">
                            {(g.countryFlagImage || flagOf(g.country)) && (
                              <img src={g.countryFlagImage || flagOf(g.country)} alt="" width={24} height={24} style={{ objectFit: "cover", borderRadius: "50%", border: "1px solid #ccc" }} onError={(e: any) => { e.target.style.display = "none"; }} />
                            )}
                            {g.country}
                          </div>
                        ) : "—"}
                      </td>
                      <td>{agency ? g.totalHosts : "—"}</td>
                      <td className="text-nowrap">
                        {agency ? (
                          <span className="d-inline-flex align-items-center gap-1">
                            <img src={`${basePath}/images/coin.webp`} alt="" width={18} height={18} style={{ objectFit: "contain" }} />
                            {formatCoins(g.hostCoins)}
                          </span>
                        ) : "—"}
                      </td>
                      <td className="text-nowrap">{agency ? `${formatCoins(g.totalEarnings)} ${cur}` : "—"}</td>
                      <td className="text-nowrap">{agency ? `${formatCoins(g.netAvailableEarnings)} ${cur}` : "—"}</td>
                      <td className="text-nowrap">{fmtTime(g.createdAt)}</td>
                      <td>
                        {agency ? (
                          <div className="d-flex flex-column align-items-center gap-1">
                            {canEdit ? (
                              <span title={g.isBlock ? "Disabled — click to enable" : "Enabled — click to disable"}>
                                <ToggleSwitch value={!g.isBlock} onClick={() => toggleBlock(g)} />
                              </span>
                            ) : null}
                            <span className={`badge ${g.isBlock ? "bg-danger-subtle text-danger" : "bg-success-subtle text-success"}`}>{g.isBlock ? "Disabled" : "Enabled"}</span>
                          </div>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      {(canEdit || canDelete) && (
                        <td>
                          <div className="d-flex justify-content-center gap-1 text-nowrap">
                            {agency && canSee("Agency") && (
                              <button className="btn btn-sm btn-outline-secondary" onClick={() => manageHosts(g)} title="Manage Host"><i className="bi bi-people" /></button>
                            )}
                            {canEdit && (
                              <button className="btn btn-sm btn-outline-success" onClick={() => openEdit(g)}><i className="bi bi-pencil me-1" />Edit</button>
                            )}
                            {canEdit && (g.hasGuild || g.kind === "guild") && (
                              <button className="btn btn-sm btn-outline-warning" onClick={() => setExpForm({ g, mode: "add", amount: "", note: "" })} title="Add, take or set the agency's EXP"><i className="bi bi-stars me-1" />EXP</button>
                            )}
                            {canDelete && (
                              <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => remove([g])} aria-label={`Delete ${g.name}`}>
                                <i className="bi bi-trash me-1" />Delete
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager total={total} page={page} size={size} onPage={setPage} onSize={(s) => { setSize(s); setPage(1); }} />

      <Dialog open={Boolean(expForm)} onClose={() => !busy && setExpForm(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          EXP · {expForm?.g.name}
          <IconButton sx={{ ml: "auto" }} onClick={() => setExpForm(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {expForm && (
          <DialogContent dividers>
            <p className="small mb-2">Now: <b>Level {expForm.g.levelName || "-"}</b> · {(expForm.g.exp || 0).toLocaleString()} EXP</p>
            <div className="btn-group w-100 mb-2" role="group">
              {(["add", "subtract", "set"] as const).map((m) => (
                <button key={m} type="button" className={`btn btn-sm ${expForm.mode === m ? "btn-primary" : "btn-outline-primary"}`} onClick={() => setExpForm({ ...expForm, mode: m })}>
                  {m === "add" ? "Add" : m === "subtract" ? "Take" : "Set to"}
                </button>
              ))}
            </div>
            <input className="form-control mb-2" inputMode="numeric" placeholder="EXP" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value.replace(/[^\d]/g, "") })} />
            <input className="form-control mb-2" maxLength={100} placeholder="Note (optional, saved in the operation record)" value={expForm.note} onChange={(e) => setExpForm({ ...expForm, note: e.target.value })} />
            <div className="small text-muted mb-2">The level and member cap follow the new EXP (levels are set on the Agency Level page).</div>
            <button className="btn btn-primary w-100" disabled={busy || !expForm.amount} onClick={saveExp}>{busy ? "Saving…" : "Save"}</button>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={Boolean(form)} onClose={() => !busy && setForm(null)} fullWidth maxWidth={form?.kind === "agency" ? "sm" : "xs"} PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          {form?._id ? (form.kind === "agency" ? "Edit agency" : "Edit guild") : "New guild"}
          <IconButton sx={{ ml: "auto" }} onClick={() => setForm(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {form && (
          <DialogContent dividers>
            <label className="form-label small fw-semibold mb-1">Owner Dream ID</label>
            <input className="form-control mb-1" value={form.ownerDream} disabled={Boolean(form._id)} placeholder="e.g. 1158170" onChange={(e) => setForm({ ...form, ownerDream: e.target.value })} />
            {!form._id && <div className="small text-muted mb-2">The owner must not be in another guild. The new guild also shows on the Agency page. To change the owner, use Guild members → Revise.</div>}
            <label className="form-label small fw-semibold mb-1 mt-1">{form.kind === "agency" ? "Agency / guild name" : "Guild name"}</label>
            <input className="form-control mb-2" maxLength={30} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <label className="form-label small fw-semibold mb-1">Type (shown in the app)</label>
            <select className="form-select mb-2" value={form.familyType} onChange={(e) => setForm({ ...form, familyType: e.target.value as Form["familyType"] })}>
              <option value="voice">Voice</option>
              <option value="live">Live</option>
            </select>

            {form.kind === "agency" && (
              <div className="row g-2 mb-2">
                <div className="col-6">
                  <label className="form-label small fw-semibold mb-1">Commission (%)</label>
                  <input className="form-control" type="number" min={1} max={100} value={form.commission} onChange={(e) => setForm({ ...form, commission: e.target.value })} />
                </div>
                <div className="col-6">
                  <label className="form-label small fw-semibold mb-1">Country</label>
                  <input className="form-control" list="guild-countries" value={form.country} placeholder="e.g. India" onChange={(e) => setForm({ ...form, country: e.target.value })} />
                  <datalist id="guild-countries">{countryOptions}</datalist>
                </div>
                <div className="col-4">
                  <label className="form-label small fw-semibold mb-1">Country code</label>
                  <input className="form-control" inputMode="numeric" placeholder="91" value={form.countryCode} onChange={(e) => setForm({ ...form, countryCode: e.target.value.replace(/\D/g, "") })} />
                </div>
                <div className="col-8">
                  <label className="form-label small fw-semibold mb-1">Mobile number</label>
                  <input className="form-control" inputMode="numeric" value={form.mobileNumber} onChange={(e) => setForm({ ...form, mobileNumber: e.target.value.replace(/\D/g, "") })} />
                </div>
                <div className="col-12">
                  <label className="form-label small fw-semibold mb-1">WhatsApp</label>
                  <input className="form-control" placeholder="+91 98765 43210" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} />
                </div>
                <div className="col-12">
                  <label className="form-label small fw-semibold mb-1">Description</label>
                  <textarea className="form-control" rows={2} maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </div>
                <div className="col-12 small text-muted">Login email and password are changed on the Agency page.</div>
              </div>
            )}

            <label className="form-label small fw-semibold mb-1">Photo</label>
            <div className="d-flex align-items-center gap-2">
              {form.preview && <img src={form.preview} alt="" width={48} height={48} style={{ objectFit: "cover", borderRadius: 4 }} />}
              <input className="form-control" type="file" accept="image/*" onChange={(e) => pick(e.target.files?.[0] || null)} />
            </div>
            {!form._id && !form.file && <div className="small text-muted mt-1">Without a photo the owner's profile picture is used.</div>}
            <button className="btn btn-primary w-100 mt-3" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</button>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

GuildInfo.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default GuildInfo;
