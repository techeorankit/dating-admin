import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { BAN_DURATIONS } from "@/component/user/UserManageDialog";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type BanType = "account" | "device" | "ip";
type Row = {
  _id: string;
  banId: number;
  type: BanType;
  typeLabel: string;
  uniqueId: string;
  user: { _id: string; name?: string; uniqueId?: string; specialId?: string } | null;
  deviceId: string;
  ip: string;
  reason: string;
  startAt: string;
  endAt: string | null;
  status: "active" | "ended" | "unlocked";
  unlockedAt: string | null;
  createdBy: string;
  unlockedBy: string;
};

const STATE: Record<Row["status"], { label: string; cls: string }> = {
  active: { label: "Banned", cls: "text-danger fw-semibold" },
  ended: { label: "Ban ended", cls: "text-muted" },
  unlocked: { label: "Unlocked", cls: "text-success" },
};

const fmt = (v: string | null) => (v ? new Date(v).toLocaleString("en-GB", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");

type Filters = { dreamId: string; deviceId: string; ip: string; type: string; status: string };
const NO_FILTERS: Filters = { dreamId: "", deviceId: "", ip: "", type: "", status: "" };

type BanForm = { type: BanType; dreamId: string; deviceId: string; ip: string; days: number; custom: string; reason: string };
const NEW_BAN: BanForm = { type: "account", dreamId: "", deviceId: "", ip: "", days: 7, custom: "", reason: "" };

/**
 * Ban Management → Ban record: account, device and IP bans. New bans a Dream ID, a device number or an IP for a
 * time or for ever; Revise changes the reason / end of an active ban; Unlocked lifts the selected bans.
 */
const BanManagement = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [applied, setApplied] = useState<Filters>(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [goTo, setGoTo] = useState("1");
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [form, setForm] = useState<BanForm | null>(null); // New
  const [revise, setRevise] = useState<{ row: Row; reason: string; days: number; custom: string } | null>(null);
  const [lookup, setLookup] = useState<{ name: string; deviceId: string; ip: string; activeBans: string[] } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!canSee("Ban")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(() => {
    setLoading(true);
    const q = new URLSearchParams({ start: String(page), limit: String(size) });
    Object.entries(applied).forEach(([k, v]) => v.trim() && q.set(k, v.trim()));
    apiInstanceFetch
      .get(`api/admin/ban/list?${q.toString()}`)
      .then((res: any) => {
        if (!res?.status) return setToast("error", res?.message || "Could not load bans");
        setRows(res.data?.rows || []);
        setTotal(res.data?.total || 0);
        setSelected([]);
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load bans"))
      .finally(() => setLoading(false));
  }, [page, size, applied]);

  useEffect(() => load(), [load]);
  useEffect(() => setGoTo(String(page)), [page]);

  const pages = Math.max(1, Math.ceil(total / size));
  const creatable = can("Ban", "Create");
  const editable = can("Ban", "Edit");
  const selectedRows = rows.filter((r) => selected.includes(r._id));
  const activeSelected = selectedRows.filter((r) => r.status === "active");

  const search = () => {
    setPage(1);
    setApplied({ ...filters });
  };
  const reset = () => {
    setFilters(NO_FILTERS);
    setPage(1);
    setApplied(NO_FILTERS);
  };

  const send = async (call: () => Promise<any>, after: () => void) => {
    setBusy(true);
    try {
      const res: any = await call();
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        after();
        load();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  // the device and IP on record for the Dream ID, so the admin can see what a device / IP ban will hit
  const findUser = async (dreamId: string) => {
    setLookup(null);
    if (!dreamId.trim()) return;
    try {
      const res: any = await apiInstanceFetch.get(`api/admin/ban/lookup?dreamId=${encodeURIComponent(dreamId.trim())}`);
      if (res?.status) setLookup(res.data);
      else setToast("error", res?.message || "User not found");
    } catch {
      /* the save shows the error */
    }
  };

  const endOf = (days: number, custom: string) => (days === -1 ? { endAt: custom ? new Date(custom).toISOString() : "" } : { days });

  const createBan = () => {
    if (!form) return;
    if (form.days === -1 && !form.custom) return setToast("error", "Choose the end time");
    send(
      () =>
        apiInstanceFetch.post("api/admin/ban/create", {
          type: form.type,
          dreamId: form.dreamId,
          deviceId: form.deviceId,
          ip: form.ip,
          reason: form.reason,
          ...endOf(form.days, form.custom),
        }),
      () => setForm(null),
    );
  };

  const saveRevise = () => {
    if (!revise) return;
    if (revise.days === -1 && !revise.custom) return setToast("error", "Choose the end time");
    send(() => apiInstanceFetch.patch(`api/admin/ban/revise?id=${revise.row._id}`, { reason: revise.reason, ...endOf(revise.days, revise.custom) }), () => setRevise(null));
  };

  const unlock = () => {
    if (!activeSelected.length) return setToast("error", "Select active bans to unlock");
    if (!window.confirm(`Unlock ${activeSelected.length} ban(s)?`)) return;
    send(() => apiInstanceFetch.patch("api/admin/ban/unlock", { ids: activeSelected.map((r) => r._id) }), () => setSelected([]));
  };

  const durationSelect = (days: number, custom: string, onChange: (days: number, custom: string) => void) => (
    <div className="row g-2 mb-2">
      <div className={days === -1 ? "col-6" : "col-12"}>
        <label className="form-label small fw-semibold mb-1">Ban duration</label>
        <select className="form-select" value={days} onChange={(e) => onChange(Number(e.target.value), custom)}>
          {BAN_DURATIONS.map((d) => (
            <option key={d.days} value={d.days}>{d.label}</option>
          ))}
          <option value={-1}>Until a date…</option>
        </select>
      </div>
      {days === -1 && (
        <div className="col-6">
          <label className="form-label small fw-semibold mb-1">Ban end time</label>
          <input className="form-control" type="datetime-local" value={custom} onChange={(e) => onChange(days, e.target.value)} />
        </div>
      )}
    </div>
  );

  const filterInput = (label: string, key: keyof Filters, placeholder: string) => (
    <div className="d-flex align-items-center gap-2">
      <label className="fw-semibold text-nowrap">{label}</label>
      <input className="form-control" style={{ width: 200 }} placeholder={placeholder} value={filters[key]}
        onChange={(e) => setFilters({ ...filters, [key]: e.target.value })} onKeyDown={(e) => e.key === "Enter" && search()} />
    </div>
  );

  return (
    <div className="userPage">
      <Title name="Ban record" />

      <div className="d-flex flex-wrap align-items-center gap-4 mb-3">
        {filterInput("Dream", "dreamId", "Please enter your Dream ID")}
        {filterInput("Device number", "deviceId", "Please enter the device ID")}
        {filterInput("IP", "ip", "Please enter your IP address")}
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold">Type</label>
          <select className="form-select" style={{ width: 150 }} value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })}>
            <option value="">All</option>
            <option value="account">Account ban</option>
            <option value="device">Device ban</option>
            <option value="ip">IP ban</option>
          </select>
        </div>
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold">State</label>
          <select className="form-select" style={{ width: 140 }} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
            <option value="">All</option>
            <option value="active">Banned</option>
            <option value="ended">Ban ended</option>
            <option value="unlocked">Unlocked</option>
          </select>
        </div>
      </div>
      <div className="d-flex gap-2 mb-3">
        <button className="btn btn-primary btn-sm px-3" onClick={search}>
          <i className="bi bi-search me-1" />search
        </button>
        <button className="btn btn-outline-secondary btn-sm px-3" onClick={reset}>
          <i className="bi bi-arrow-clockwise me-1" />Reset
        </button>
      </div>

      <div className="d-flex align-items-center gap-2 mb-2">
        {creatable && (
          <button className="btn btn-sm btn-outline-primary" onClick={() => { setLookup(null); setForm({ ...NEW_BAN }); }}>
            <i className="bi bi-plus-lg me-1" />New
          </button>
        )}
        {editable && (
          <>
            <button className="btn btn-sm btn-outline-success" disabled={activeSelected.length !== 1 || selectedRows.length !== 1}
              title="Select one active ban" onClick={() => setRevise({ row: activeSelected[0], reason: activeSelected[0].reason, days: 7, custom: "" })}>
              <i className="bi bi-pencil me-1" />Revise
            </button>
            <button className="btn btn-sm btn-outline-danger" disabled={!activeSelected.length || busy} onClick={unlock}>
              <i className="bi bi-unlock me-1" />Unlocked
            </button>
          </>
        )}
        <button className="btn btn-sm btn-light border ms-auto rounded-circle" title="Refresh" aria-label="Refresh" onClick={load}>
          <i className="bi bi-arrow-repeat" />
        </button>
      </div>

      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-center">
            <thead className="table-light">
              <tr>
                <th style={{ width: 40 }}>
                  <input type="checkbox" className="form-check-input" aria-label="Select all" checked={rows.length > 0 && selected.length === rows.length}
                    onChange={(e) => setSelected(e.target.checked ? rows.map((r) => r._id) : [])} />
                </th>
                <th>ID</th>
                <th>Ban Type</th>
                <th>Dream</th>
                <th>Device number</th>
                <th>IP</th>
                <th>state</th>
                <th>Ban start time</th>
                <th>Ban end time</th>
                <th>Reason</th>
                <th>Operator</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={11} className="p-4">Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={11} className="p-4 text-muted">No ban records.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r._id} className={selected.includes(r._id) ? "table-active" : ""}>
                    <td>
                      <input type="checkbox" className="form-check-input" aria-label={`Select ban ${r.banId}`} checked={selected.includes(r._id)}
                        onChange={(e) => setSelected(e.target.checked ? [...selected, r._id] : selected.filter((x) => x !== r._id))} />
                    </td>
                    <td>{r.banId}</td>
                    <td className="text-nowrap">{r.typeLabel}</td>
                    <td>
                      <div>{r.user?.specialId || r.user?.uniqueId || r.uniqueId || "—"}</div>
                      {r.user?.name && <div className="small text-muted">{r.user.name}</div>}
                    </td>
                    <td className="small" style={{ maxWidth: 180, wordBreak: "break-all" }}>{r.deviceId || ""}</td>
                    <td className="small">{r.ip || ""}</td>
                    <td className={STATE[r.status].cls}>{STATE[r.status].label}</td>
                    <td className="small text-nowrap">{fmt(r.startAt)}</td>
                    <td className="small text-nowrap">{r.endAt ? fmt(r.endAt) : <span className="badge bg-dark">Permanent</span>}</td>
                    <td className="small" style={{ maxWidth: 220 }}>{r.reason}</td>
                    <td className="small">
                      <div>{r.createdBy}</div>
                      {r.status === "unlocked" && <div className="text-success">Unlocked {r.unlockedBy ? `by ${r.unlockedBy}` : ""} {fmt(r.unlockedAt)}</div>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="d-flex flex-wrap align-items-center justify-content-end gap-3 mt-3">
        <span>{total} items in total</span>
        <select className="form-select form-select-sm" style={{ width: 110 }} value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(1); }}>
          {[10, 20, 50, 100].map((n) => (
            <option key={n} value={n}>{n} / page</option>
          ))}
        </select>
        <div className="btn-group">
          <button className="btn btn-sm btn-light border" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">‹</button>
          <button className="btn btn-sm btn-primary" disabled>{page}</button>
          <button className="btn btn-sm btn-light border" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">›</button>
        </div>
        <span className="d-flex align-items-center gap-2">
          Go to
          <input className="form-control form-control-sm text-center" style={{ width: 60 }} value={goTo} onChange={(e) => setGoTo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              const n = Math.min(pages, Math.max(1, parseInt(goTo, 10) || 1));
              setPage(n);
              setGoTo(String(n));
            }} />
          Page
        </span>
      </div>

      {/* New ban */}
      <Dialog open={Boolean(form)} onClose={() => !busy && setForm(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          New ban
          <IconButton sx={{ ml: "auto" }} onClick={() => setForm(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {form && (
          <DialogContent dividers>
            <label className="form-label small fw-semibold mb-1">Ban Type</label>
            <div className="btn-group w-100 mb-2" role="group">
              {(["account", "device", "ip"] as const).map((t) => (
                <button key={t} type="button" className={`btn btn-sm ${form.type === t ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setForm({ ...form, type: t })}>
                  {t === "account" ? "Account ban" : t === "device" ? "Device ban" : "IP ban"}
                </button>
              ))}
            </div>
            <p className="small text-muted mb-2">
              {form.type === "account"
                ? "The account is logged out and cannot use the app."
                : form.type === "device"
                  ? "Nobody can log in or sign up from this phone. Enter the device number, or a Dream ID to use that user's phone."
                  : "Nobody can use the app from this network. Enter the IP, or a Dream ID to use that user's last IP."}
            </p>
            <label className="form-label small fw-semibold mb-1">Dream ID{form.type === "account" ? "" : " (optional)"}</label>
            <input className="form-control mb-1" value={form.dreamId} placeholder="e.g. 1057475" onChange={(e) => setForm({ ...form, dreamId: e.target.value })}
              onBlur={() => findUser(form.dreamId)} />
            {lookup && (
              <div className="small mb-2 p-2 rounded" style={{ background: "#f5f6fa" }}>
                <strong>{lookup.name}</strong> · device {lookup.deviceId || "—"} · IP {lookup.ip || "—"}
                {lookup.activeBans.length > 0 && <span className="text-danger"> · already: {lookup.activeBans.join(", ")} ban</span>}
              </div>
            )}
            {form.type === "device" && (
              <>
                <label className="form-label small fw-semibold mb-1">Device number</label>
                <input className="form-control mb-2" value={form.deviceId} placeholder={lookup?.deviceId || "Device ID"} onChange={(e) => setForm({ ...form, deviceId: e.target.value })} />
              </>
            )}
            {form.type === "ip" && (
              <>
                <label className="form-label small fw-semibold mb-1">IP</label>
                <input className="form-control mb-2" value={form.ip} placeholder={lookup?.ip || "e.g. 103.25.10.4"} onChange={(e) => setForm({ ...form, ip: e.target.value })} />
              </>
            )}
            {durationSelect(form.days, form.custom, (days, custom) => setForm({ ...form, days, custom }))}
            <label className="form-label small fw-semibold mb-1">Reason</label>
            <textarea className="form-control" rows={2} maxLength={300} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
            <button className="btn btn-danger w-100 mt-3" disabled={busy} onClick={createBan}>{busy ? "Saving…" : "Ban"}</button>
          </DialogContent>
        )}
      </Dialog>

      {/* Revise */}
      <Dialog open={Boolean(revise)} onClose={() => !busy && setRevise(null)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700 }}>Revise ban · ID {revise?.row.banId}</DialogTitle>
        {revise && (
          <DialogContent dividers>
            <p className="small text-muted mb-2">
              {revise.row.typeLabel} · {revise.row.uniqueId || revise.row.deviceId || revise.row.ip} · now ends {revise.row.endAt ? fmt(revise.row.endAt) : "never"}. The new duration counts from now.
            </p>
            {durationSelect(revise.days, revise.custom, (days, custom) => setRevise({ ...revise, days, custom }))}
            <label className="form-label small fw-semibold mb-1">Reason</label>
            <textarea className="form-control" rows={2} maxLength={300} value={revise.reason} onChange={(e) => setRevise({ ...revise, reason: e.target.value })} />
            <button className="btn btn-success w-100 mt-3" disabled={busy} onClick={saveRevise}>{busy ? "Saving…" : "Save"}</button>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

BanManagement.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default BanManagement;
