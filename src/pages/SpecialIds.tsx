import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { FilterInput, Pager, fmtTime } from "@/component/guild/GuildUi";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type Holder = { user: { _id: string; name: string; uniqueId: string; specialId?: string } | null; expiresAt: string; isEquipped: boolean } | null;
type Item = { _id: string; name: string; price: number; durationDays: number; isActive: boolean; isFeatured: boolean; sort: number; holder: Holder };
type EditForm = { item: Item; name: string; price: string; durationDays: string; isFeatured: boolean; isActive: boolean; sort: string };

const fmt = (n: number) => (n || 0).toLocaleString("en-US");
const FOREVER = 36500;
const isForever = (iso: string) => new Date(iso).getTime() - Date.now() > 3650 * 24 * 3600 * 1000;

/** the special ID as a gold plate, like the app shows it */
const Plate = ({ id }: { id: string }) => (
  <span className="d-inline-flex align-items-center fw-bold px-2 py-1 rounded-pill" style={{ background: "linear-gradient(90deg,#FFE082,#F9A825)", color: "#5D3A00", border: "1px solid #E0A100", letterSpacing: 1 }}>
    <i className="bi bi-gem me-1" />ID {id}
  </span>
);

/**
 * Gifts & Store → Special ID: the pretty IDs of the Mall (numbers like 8888 or names like KING). Users buy them with coins in the
 * app (Mall → Special ID). Add IDs one by one, as a list or a range; give one straight to a user (for some days or permanent);
 * take it back. A special ID belongs to one person at a time and never copies anyone's normal ID.
 */
const SpecialIds = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const editable = can("Mall", "Edit");
  const [data, setData] = useState<{ total: number; counts: { all: number; owned: number; hidden: number }; items: Item[] } | null>(null);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(50);
  const [busy, setBusy] = useState(false);
  const [add, setAdd] = useState({ ids: "", price: "", durationDays: "30", isFeatured: false, isActive: true });
  const [skipped, setSkipped] = useState<{ id: string; reason: string }[]>([]);
  const [give, setGive] = useState({ dreamId: "", name: "", days: "30", forever: false });
  const [edit, setEdit] = useState<EditForm | null>(null);

  useEffect(() => {
    if (!canSee("Mall")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(() => {
    apiInstanceFetch
      .get(`api/admin/royal/specialId/list?${new URLSearchParams({ q: query, status, page: String(page), limit: String(size) })}`)
      .then((res: any) => (res?.status ? setData(res.data) : setToast("error", res?.message || "Could not load")))
      .catch((e: any) => setToast("error", e?.message || "Could not load"));
  }, [query, status, page, size]);
  useEffect(() => load(), [load]);

  const call = async (fn: () => Promise<any>, after?: (d: any) => void) => {
    setBusy(true);
    try {
      const res: any = await fn();
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        after?.(res.data);
        load();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const create = () =>
    call(() => apiInstanceFetch.post("api/admin/royal/specialId", add), (d) => {
      setSkipped(d.skipped || []);
      setAdd({ ...add, ids: "" });
    });

  const giveId = () =>
    call(() => apiInstanceFetch.patch("api/admin/royal/specialId/give", { dreamId: give.dreamId.trim(), name: give.name.trim(), days: give.forever ? 0 : give.days }), () => setGive({ dreamId: "", name: "", days: "30", forever: false }));

  const giveItem = (i: Item) => {
    const dreamId = window.prompt(`Give special ID ${i.name} to which Dream ID?`);
    if (!dreamId?.trim()) return;
    const days = window.prompt("For how many days? (0 = permanent)", String(i.durationDays));
    if (days === null) return;
    call(() => apiInstanceFetch.patch("api/admin/royal/specialId/give", { dreamId: dreamId.trim(), itemId: i._id, days }));
  };

  const revoke = (i: Item) => window.confirm(`Take special ID ${i.name} back from ${i.holder?.user?.name || "its holder"}?`) && call(() => apiInstanceFetch.patch("api/admin/royal/specialId/revoke", { itemId: i._id }));
  const remove = (i: Item) => window.confirm(`Delete special ID ${i.name}?`) && call(() => apiInstanceFetch.delete(`api/admin/royal/specialId?id=${i._id}`));
  const toggle = (i: Item, patch: Partial<Item>) => call(() => apiInstanceFetch.patch(`api/admin/royal/specialId?id=${i._id}`, patch));
  const saveEdit = () => {
    if (!edit) return;
    const { item, ...body } = edit;
    call(() => apiInstanceFetch.patch(`api/admin/royal/specialId?id=${item._id}`, body), () => setEdit(null));
  };

  const c = data?.counts;
  return (
    <div className="userPage">
      <Title name="Special ID" />
      <p className="small text-muted mb-3">
        Pretty IDs shown instead of the normal Dream ID. Users buy them with coins in the app (Mall → Special ID) for the days you set, or you give one straight to a user. One ID belongs to
        one person at a time and can never copy an existing Dream ID. IDs are 3–16 letters or numbers.
      </p>

      {editable && (
        <div className="row g-3 mb-3">
          <div className="col-lg-7">
            <div className="card shadow-sm p-3 h-100">
              <h6 className="fw-bold">Add IDs to the Mall</h6>
              <textarea className="form-control mb-2" rows={3} placeholder={"Numbers or names, e.g. 8888, 520520, KING\nA range: 8888001-8888050"} value={add.ids} onChange={(e) => setAdd({ ...add, ids: e.target.value })} />
              <div className="d-flex flex-wrap gap-2 align-items-center">
                <div className="input-group input-group-sm" style={{ width: 190 }}>
                  <span className="input-group-text"><i className="bi bi-coin" /></span>
                  <input className="form-control" type="number" min={0} placeholder="Price (coins)" value={add.price} onChange={(e) => setAdd({ ...add, price: e.target.value })} />
                </div>
                <div className="input-group input-group-sm" style={{ width: 150 }}>
                  <input className="form-control" type="number" min={1} value={add.durationDays} onChange={(e) => setAdd({ ...add, durationDays: e.target.value })} />
                  <span className="input-group-text">days</span>
                </div>
                <label className="form-check small mb-0"><input type="checkbox" className="form-check-input" checked={add.isFeatured} onChange={(e) => setAdd({ ...add, isFeatured: e.target.checked })} /> Featured</label>
                <label className="form-check small mb-0"><input type="checkbox" className="form-check-input" checked={add.isActive} onChange={(e) => setAdd({ ...add, isActive: e.target.checked })} /> On sale</label>
                <button className="btn btn-sm btn-primary ms-auto" disabled={busy || !add.ids.trim() || add.price === ""} onClick={create}><i className="bi bi-plus-lg me-1" />Add</button>
              </div>
              {skipped.length > 0 && (
                <div className="alert alert-warning small mt-2 mb-0 py-2">
                  Skipped: {skipped.map((s) => `${s.id} (${s.reason})`).join(", ")}
                  <button type="button" className="btn-close btn-sm float-end" onClick={() => setSkipped([])} aria-label="Close" />
                </div>
              )}
            </div>
          </div>
          <div className="col-lg-5">
            <div className="card shadow-sm p-3 h-100">
              <h6 className="fw-bold">Give a special ID to a user</h6>
              <input className="form-control form-control-sm mb-2" placeholder="User's Dream ID" value={give.dreamId} onChange={(e) => setGive({ ...give, dreamId: e.target.value })} />
              <input className="form-control form-control-sm mb-1" maxLength={16} placeholder="Special ID (from the list, or a new number / name)" value={give.name} onChange={(e) => setGive({ ...give, name: e.target.value.replace(/[^A-Za-z0-9]/g, "") })} />
              <div className="small text-muted mb-2">A new ID is made only for this user (not sold in the Mall). The user wears it at once.</div>
              <div className="d-flex gap-2 align-items-center">
                <div className="input-group input-group-sm" style={{ width: 140 }}>
                  <input className="form-control" type="number" min={1} disabled={give.forever} value={give.days} onChange={(e) => setGive({ ...give, days: e.target.value })} />
                  <span className="input-group-text">days</span>
                </div>
                <label className="form-check small mb-0"><input type="checkbox" className="form-check-input" checked={give.forever} onChange={(e) => setGive({ ...give, forever: e.target.checked })} /> Permanent</label>
                <button className="btn btn-sm btn-success ms-auto" disabled={busy || !give.dreamId.trim() || !give.name.trim()} onClick={giveId}><i className="bi bi-gift me-1" />Give</button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
        <div className="btn-group btn-group-sm" role="group">
          {[["", `All (${c?.all ?? 0})`], ["available", "On sale, free"], ["owned", `Owned (${c?.owned ?? 0})`], ["hidden", `Hidden (${c?.hidden ?? 0})`]].map(([v, l]) => (
            <button key={v || "all"} className={`btn ${status === v ? "btn-dark" : "btn-outline-dark"}`} onClick={() => { setStatus(v); setPage(1); }}>{l}</button>
          ))}
        </div>
        <FilterInput label="Search" placeholder="Special ID or owner's Dream ID" width={220} value={q} onChange={setQ} onEnter={() => { setQuery(q.trim()); setPage(1); }} />
        <button className="btn btn-sm btn-primary" onClick={() => { setQuery(q.trim()); setPage(1); }}>Search</button>
        <button className="btn btn-sm btn-light border rounded-circle ms-auto" onClick={load} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>

      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 small">
            <thead className="table-light">
              <tr className="text-nowrap"><th>Special ID</th><th className="text-end">Price</th><th className="text-center">Days</th><th className="text-center">In the Mall</th><th>Owner</th>{editable && <th className="text-center">Action</th>}</tr>
            </thead>
            <tbody>
              {!data ? (
                <tr><td colSpan={6} className="p-4 text-center">Loading…</td></tr>
              ) : !data.items.length ? (
                <tr><td colSpan={6} className="p-4 text-center text-muted">No special IDs.</td></tr>
              ) : (
                data.items.map((i) => (
                  <tr key={i._id}>
                    <td>
                      <Plate id={i.name} />
                      {i.isFeatured && <span className="badge bg-warning text-dark ms-2">Featured</span>}
                    </td>
                    <td className="text-end">{fmt(i.price)} <i className="bi bi-coin text-warning" /></td>
                    <td className="text-center">{i.durationDays >= FOREVER ? "Permanent" : i.durationDays}</td>
                    <td className="text-center">
                      {editable ? (
                        <div className="form-check form-switch d-inline-block m-0">
                          <input className="form-check-input" type="checkbox" checked={i.isActive} disabled={busy} onChange={() => toggle(i, { isActive: !i.isActive })} aria-label="On sale" />
                        </div>
                      ) : i.isActive ? "On sale" : "Hidden"}
                    </td>
                    <td>
                      {i.holder?.user ? (
                        <>
                          <div className="fw-semibold">{i.holder.user.name} <span className="text-muted">({i.holder.user.uniqueId})</span></div>
                          <div className="text-muted">{isForever(i.holder.expiresAt) ? "Permanent" : `until ${fmtTime(i.holder.expiresAt)}`}{i.holder.isEquipped ? " · wearing" : " · in bag"}</div>
                        </>
                      ) : (
                        <span className="badge bg-success-subtle text-success border border-success-subtle">Free</span>
                      )}
                    </td>
                    {editable && (
                      <td className="text-center text-nowrap">
                        {i.holder ? (
                          <button className="btn btn-sm btn-outline-danger me-1" disabled={busy} onClick={() => revoke(i)}>Take back</button>
                        ) : (
                          <button className="btn btn-sm btn-outline-success me-1" disabled={busy} onClick={() => giveItem(i)}><i className="bi bi-gift" /> Give</button>
                        )}
                        <button className="btn btn-sm btn-outline-primary me-1" onClick={() => setEdit({ item: i, name: i.name, price: String(i.price), durationDays: String(i.durationDays), isFeatured: i.isFeatured, isActive: i.isActive, sort: String(i.sort || 0) })} aria-label={`Edit ${i.name}`}>
                          <i className="bi bi-pencil" />
                        </button>
                        {can("Mall", "Delete") && !i.holder && <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => remove(i)} aria-label={`Delete ${i.name}`}><i className="bi bi-trash" /></button>}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager total={data?.total || 0} page={page} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1); }} />

      <Dialog open={Boolean(edit)} onClose={() => !busy && setEdit(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          Edit special ID
          <IconButton sx={{ ml: "auto" }} onClick={() => setEdit(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {edit && (
          <DialogContent dividers>
            <label className="form-label small fw-semibold mb-1">ID</label>
            <input className="form-control mb-1" maxLength={16} value={edit.name} disabled={Boolean(edit.item.holder)} onChange={(e) => setEdit({ ...edit, name: e.target.value.replace(/[^A-Za-z0-9]/g, "") })} />
            {edit.item.holder && <div className="small text-muted mb-2">Someone holds it, so it cannot be renamed.</div>}
            <label className="form-label small fw-semibold mb-1 mt-1">Price (coins)</label>
            <input className="form-control mb-2" type="number" min={0} value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} />
            <label className="form-label small fw-semibold mb-1">Days per purchase</label>
            <input className="form-control mb-2" type="number" min={1} value={edit.durationDays} onChange={(e) => setEdit({ ...edit, durationDays: e.target.value })} />
            <label className="form-label small fw-semibold mb-1">Order</label>
            <input className="form-control mb-2" type="number" value={edit.sort} onChange={(e) => setEdit({ ...edit, sort: e.target.value })} />
            <label className="form-check mb-1"><input type="checkbox" className="form-check-input" checked={edit.isFeatured} onChange={(e) => setEdit({ ...edit, isFeatured: e.target.checked })} /> <span className="form-check-label">Featured (shown first)</span></label>
            <label className="form-check mb-3"><input type="checkbox" className="form-check-input" checked={edit.isActive} onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} /> <span className="form-check-label">On sale in the Mall</span></label>
            <button className="btn btn-primary w-100" disabled={busy} onClick={saveEdit}>{busy ? "Saving…" : "Save"}</button>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

SpecialIds.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default SpecialIds;
