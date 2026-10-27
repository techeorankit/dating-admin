import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { FilterInput, Pager, downloadCsv, fmtTime } from "@/component/guild/GuildUi";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type Guild = {
  _id: string;
  kind: "agency" | "guild";
  familyId: string;
  agencyCode: string;
  hasGuild: boolean;
  name: string;
  image: string;
  announcement: string;
  memberCount: number;
  maxMembers: number;
  isBlock: boolean;
  level: number;
  ownerDream: string;
  owner: { name?: string; image?: string } | null;
  createdAt: string;
};
type Filters = { guildId: string; name: string; ownerDream: string };
type Form = { _id?: string; kind?: Guild["kind"]; ownerDream: string; name: string; file: File | null; preview: string };
const NONE: Filters = { guildId: "", name: "", ownerDream: "" };

const query = (f: Filters, start: number, limit: number) => {
  const q = new URLSearchParams({ start: String(start), limit: String(limit) });
  Object.entries(f).forEach(([k, v]) => v.trim() && q.set(k, v.trim()));
  return q.toString();
};

/**
 * Guild → Guild information management: every agency (the Agency page) with its guild page in the app, plus guilds
 * made in the app. New makes an agency and its guild; Delete removes both.
 */
const GuildInfo = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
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

  useEffect(() => {
    if (!canSee("Family")) router.push("/not-authorized");
  }, [canSee, router]);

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

  const search = () => {
    setPage(1);
    setApplied({ ...filters });
  };
  const chosen = rows.filter((r) => selected.includes(r._id));

  const save = async () => {
    if (!form) return;
    const data = new FormData();
    if (!form._id) data.append("ownerDream", form.ownerDream.trim());
    data.append("name", form.name.trim());
    if (form.file) data.append("image", form.file);
    setBusy(true);
    try {
      const res: any = form._id ? await apiInstanceFetch.patch(`api/admin/royal/guild/revise?id=${form._id}&kind=${form.kind}`, data) : await apiInstanceFetch.post("api/admin/royal/guild/create", data);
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

  const exportAll = async () => {
    try {
      const res: any = await apiInstanceFetch.get(`api/admin/royal/guild/list?${query(applied, 1, 5000)}`);
      const list: Guild[] = res?.data?.rows || [];
      downloadCsv("guilds", ["ID", "Guild ID", "Agency code", "Guild name", "Owner Dream ID", "Owner", "Level", "Members", "Photo", "Created"], list.map((g) => [g._id, g.familyId, g.agencyCode, g.name, g.ownerDream, g.owner?.name, g.level, g.memberCount, g.image ? getImageUrl(g.image) : "", fmtTime(g.createdAt)]));
    } catch (e: any) {
      setToast("error", e?.message || "Export failed");
    }
  };

  const pick = (file: File | null) => form && setForm({ ...form, file, preview: file ? URL.createObjectURL(file) : form.preview });

  return (
    <div className="userPage">
      <Title name="Guild information management" />
      <div className="d-flex flex-wrap gap-3 mb-2">
        <FilterInput label="Guild ID" value={filters.guildId} onChange={(v) => setFilters({ ...filters, guildId: v })} onEnter={search} />
        <FilterInput label="Guild name" value={filters.name} onChange={(v) => setFilters({ ...filters, name: v })} onEnter={search} />
        <FilterInput label="Owner Dream ID" value={filters.ownerDream} onChange={(v) => setFilters({ ...filters, ownerDream: v })} onEnter={search} />
        <button className="btn btn-sm btn-primary px-3" onClick={search}><i className="bi bi-search me-1" />Search</button>
        <button className="btn btn-sm btn-outline-secondary px-3" onClick={() => { setFilters(NONE); setApplied(NONE); setPage(1); }}><i className="bi bi-arrow-clockwise me-1" />Reset</button>
      </div>

      <div className="d-flex gap-2 mb-2">
        {can("Family", "Create") && (
          <button className="btn btn-sm btn-outline-primary" onClick={() => setForm({ ownerDream: "", name: "", file: null, preview: "" })}>
            <i className="bi bi-plus-lg me-1" />New
          </button>
        )}
        {can("Family", "Edit") && (
          <button className="btn btn-sm btn-outline-success" disabled={chosen.length !== 1} title="Select one guild"
            onClick={() => { const g = chosen[0]; setForm({ _id: g._id, kind: g.kind, ownerDream: g.ownerDream, name: g.name, file: null, preview: g.image ? getImageUrl(g.image) || "" : "" }); }}>
            <i className="bi bi-pencil me-1" />Revise
          </button>
        )}
        {can("Family", "Delete") && (
          <button className="btn btn-sm btn-outline-danger" disabled={!chosen.length || busy} onClick={() => remove(chosen)}><i className="bi bi-trash me-1" />Delete</button>
        )}
        <button className="btn btn-sm btn-outline-warning" onClick={exportAll}><i className="bi bi-download me-1" />Export</button>
        <button className="btn btn-sm btn-light border ms-auto rounded-circle" onClick={load} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>

      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-center small">
            <thead className="table-light">
              <tr>
                <th><input type="checkbox" className="form-check-input" aria-label="Select all" checked={rows.length > 0 && selected.length === rows.length} onChange={(e) => setSelected(e.target.checked ? rows.map((r) => r._id) : [])} /></th>
                <th>ID</th>
                <th>Guild ID</th>
                <th>Guild name</th>
                <th>Owner Dream ID</th>
                <th>Level</th>
                <th>Members</th>
                <th>Photo</th>
                <th>Created</th>
                {can("Family", "Delete") && <th>Operate</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10} className="p-4">Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={10} className="p-4 text-muted">No guilds.</td></tr>
              ) : (
                rows.map((g) => (
                  <tr key={g._id} className={selected.includes(g._id) ? "table-active" : ""}>
                    <td><input type="checkbox" className="form-check-input" aria-label={`Select ${g.name}`} checked={selected.includes(g._id)} onChange={(e) => setSelected(e.target.checked ? [...selected, g._id] : selected.filter((x) => x !== g._id))} /></td>
                    <td className="text-muted">{g._id}</td>
                    <td>
                      {g.familyId}
                      {g.agencyCode && g.agencyCode !== g.familyId && <div className="text-muted">{g.agencyCode}</div>}
                      {g.kind === "agency" && !g.hasGuild && <div><span className="badge bg-light text-secondary border">no guild page</span></div>}
                    </td>
                    <td>
                      {g.name}
                      {g.isBlock && <div><span className="badge bg-danger-subtle text-danger">blocked</span></div>}
                    </td>
                    <td>
                      {g.ownerDream}
                      {g.owner?.name && <div className="text-muted">{g.owner.name}</div>}
                    </td>
                    <td>{g.level}</td>
                    <td>{g.memberCount}</td>
                    <td>
                      {g.image || g.owner?.image ? (
                        <img src={getImageUrl(g.image || g.owner?.image || "")} alt="" width={64} height={64} style={{ objectFit: "cover", borderRadius: 4 }} />
                      ) : (
                        <div className="d-inline-flex align-items-center justify-content-center text-white fw-bold" style={{ width: 64, height: 64, background: "#3b4a5a", fontSize: 28 }}>{(g.name || "?").slice(0, 1).toUpperCase()}</div>
                      )}
                    </td>
                    <td className="text-nowrap">{fmtTime(g.createdAt)}</td>
                    {can("Family", "Delete") && (
                      <td>
                        <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => remove([g])} aria-label={`Delete ${g.name}`}>
                          <i className="bi bi-trash me-1" />Delete
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager total={total} page={page} size={size} onPage={setPage} onSize={(s) => { setSize(s); setPage(1); }} />

      <Dialog open={Boolean(form)} onClose={() => !busy && setForm(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          {form?._id ? "Revise guild" : "New guild"}
          <IconButton sx={{ ml: "auto" }} onClick={() => setForm(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {form && (
          <DialogContent dividers>
            <label className="form-label small fw-semibold mb-1">Owner Dream ID</label>
            <input className="form-control mb-1" value={form.ownerDream} disabled={Boolean(form._id)} placeholder="e.g. 1158170" onChange={(e) => setForm({ ...form, ownerDream: e.target.value })} />
            {!form._id && <div className="small text-muted mb-2">The owner must not be in another guild. The new guild also shows on the Agency page. To change the owner, use Guild members → Revise.</div>}
            <label className="form-label small fw-semibold mb-1 mt-1">Guild name</label>
            <input className="form-control mb-2" maxLength={30} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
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
