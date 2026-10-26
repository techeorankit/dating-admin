import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

/** Requests to open an agency, sent from the app (BD Centre → Apply for agency). */
const AgencyApplications = ({ editable }: { editable: boolean }) => {
  const [status, setStatus] = useState("pending");
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiInstanceFetch.get(`api/admin/royal/bd/agencyApplications?status=${status}&start=1&limit=100`);
      if (res?.status) setRows(res.data || []);
      else setToast("error", res?.message || "Could not load");
    } catch (e: any) {
      setToast("error", e?.message || "Could not load");
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (a: any, approve: boolean) => {
    const note = approve ? "" : window.prompt(`Reject ${a.agencyName}? Optional reason for the applicant:`, "");
    if (!approve && note === null) return;
    if (approve && !window.confirm(`Approve ${a.agencyName}? Then create the agency login in Agency → Add.`)) return;
    const res = await apiInstanceFetch.patch(`api/admin/royal/bd/agencyDecide?id=${a._id}`, { approve, note: note || "" });
    setToast(res?.status ? "success" : "error", res?.message || "Done");
    load();
  };

  return (
    <>
      <div className="d-flex gap-2 mb-2">
        {["pending", "approved", "rejected"].map((s) => (
          <button key={s} className={`btn btn-sm ${status === s ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setStatus(s)}>
            {s}
          </button>
        ))}
      </div>
      <div className="table-responsive">
        <table className="table align-middle">
          <thead>
            <tr>
              <th>Agency</th>
              <th>Applicant</th>
              <th>Owner &amp; contact</th>
              <th>Location</th>
              <th>Hosts</th>
              <th>Experience / message</th>
              <th>Applied</th>
              {editable && status === "pending" && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="text-center py-4">Loading…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={8} className="text-center text-muted py-4">No agency applications</td></tr>
            ) : (
              rows.map((a) => (
                <tr key={a._id}>
                  <td>
                    <div className="d-flex align-items-center gap-2">
                      {a.logo ? <img src={getImageUrl(a.logo)} alt="" width={36} height={36} style={{ borderRadius: 6, objectFit: "cover" }} /> : null}
                      <div className="fw-semibold">{a.agencyName}</div>
                    </div>
                    {a.bdUniqueId && <div className="small text-muted">BD ID: {a.bdUniqueId}</div>}
                  </td>
                  <td>
                    {a.user?.name || "-"} <div className="small text-muted">ID {a.user?.specialId || a.user?.uniqueId}</div>
                  </td>
                  <td className="small">
                    <div>{a.ownerName}</div>
                    <div>
                      <a href={`https://wa.me/${String(a.whatsapp || "").replace(/[^0-9]/g, "")}`} target="_blank" rel="noreferrer">{a.whatsapp}</a>
                    </div>
                    {a.email && <div>{a.email}</div>}
                  </td>
                  <td className="small">{[a.city, a.country].filter(Boolean).join(", ")}</td>
                  <td>{a.expectedHosts}</td>
                  <td className="small" style={{ maxWidth: 280 }}>
                    {a.experience && <div><b>Experience:</b> {a.experience}</div>}
                    {a.message && <div>{a.message}</div>}
                    {a.adminNote && <div className="text-danger">Note: {a.adminNote}</div>}
                  </td>
                  <td className="small">{new Date(a.createdAt).toLocaleString()}</td>
                  {editable && status === "pending" && (
                    <td className="text-nowrap">
                      <button className="btn btn-sm btn-success me-1" onClick={() => decide(a, true)}>Approve</button>
                      <button className="btn btn-sm btn-outline-danger" onClick={() => decide(a, false)}>Reject</button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
};

/** BDs and BD leaders: add one by Dream ID, see their agencies, remove the role. */
const BdList = ({ editable }: { editable: boolean }) => {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ uniqueId: "", role: "bd", days: "", note: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (q = "") => {
    setLoading(true);
    try {
      const res = await apiInstanceFetch.get(`api/admin/royal/bd/list${q ? `?search=${encodeURIComponent(q)}` : ""}`);
      if (res?.status) setRows(res.data || []);
      else setToast("error", res?.message || "Could not load");
    } catch (e: any) {
      setToast("error", e?.message || "Could not load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const add = async () => {
    if (!form.uniqueId.trim()) return setToast("error", "Enter the user's Dream ID");
    setBusy(true);
    try {
      const res = await apiInstanceFetch.post("api/admin/royal/bd/add", {
        uniqueId: form.uniqueId.trim(),
        role: form.role,
        days: form.days.trim() === "" ? undefined : Number(form.days),
        note: form.note.trim(),
      });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setForm({ uniqueId: "", role: "bd", days: "", note: "" });
        load(search.trim());
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (r: any) => {
    if (!window.confirm(`Remove ${r.user?.name || r.user?.uniqueId} as ${r.role === "bd_leader" ? "BD Leader" : "BD"}? Their agencies stay as they are.`)) return;
    const res = await apiInstanceFetch.patch("api/admin/royal/bd/remove", { userId: r.user?._id });
    setToast(res?.status ? "success" : "error", res?.message || "Done");
    load(search.trim());
  };

  return (
    <>
      {editable && (
        <div className="card p-3 shadow-sm mb-3">
          <h6 className="mb-2">Add BD</h6>
          <div className="row g-2 align-items-end">
            <div className="col-12 col-md-3">
              <label className="form-label small mb-1">User Dream ID</label>
              <input className="form-control" placeholder="e.g. 1022259" value={form.uniqueId} onChange={(e) => setForm({ ...form, uniqueId: e.target.value })} />
            </div>
            <div className="col-6 col-md-2">
              <label className="form-label small mb-1">Role</label>
              <select className="form-select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="bd">BD</option>
                <option value="bd_leader">BD Leader</option>
              </select>
            </div>
            <div className="col-6 col-md-2">
              <label className="form-label small mb-1">Days (empty = permanent)</label>
              <input className="form-control" type="number" min={1} max={3650} value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} />
            </div>
            <div className="col-12 col-md-3">
              <label className="form-label small mb-1">Note</label>
              <input className="form-control" maxLength={200} placeholder="Optional" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            </div>
            <div className="col-12 col-md-2">
              <button className="btn btn-primary w-100" disabled={busy} onClick={add}>
                {busy ? "Adding…" : "Add BD"}
              </button>
            </div>
          </div>
          <div className="form-text">The user sees BD Record in BD Centre and can open agencies from the app. Choosing the other role switches it.</div>
        </div>
      )}

      <div className="d-flex gap-2 mb-2">
        <input className="form-control form-control-sm" style={{ maxWidth: 220 }} placeholder="Search Dream ID" value={search} onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && load(search.trim())} />
        <button className="btn btn-sm btn-outline-secondary" onClick={() => load(search.trim())}>Search</button>
        <button className="btn btn-sm btn-outline-secondary" onClick={() => { setSearch(""); load(); }}>Reset</button>
      </div>
      <div className="table-responsive">
        <table className="table align-middle">
          <thead>
            <tr>
              <th>BD</th>
              <th>Role</th>
              <th>Agencies</th>
              <th>Hosts</th>
              <th>Host coins (this month)</th>
              {editable && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="text-center py-4">Loading…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={6} className="text-center text-muted py-4">No BDs yet</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.user?._id}>
                  <td>
                    <div className="fw-semibold">{r.user?.name || "-"} {r.isBlock && <span className="badge bg-danger ms-1">Blocked</span>}</div>
                    <div className="small text-muted">ID {r.user?.specialId || r.user?.uniqueId}</div>
                  </td>
                  <td>{r.role === "bd_leader" ? <span className="badge bg-warning text-dark">BD Leader</span> : <span className="badge bg-primary">BD</span>}</td>
                  <td>{r.agencies}</td>
                  <td>{r.hosts}</td>
                  <td>{(r.monthHostCoins || 0).toLocaleString()}</td>
                  {editable && (
                    <td>
                      <button className="btn btn-sm btn-outline-danger" onClick={() => remove(r)}>Remove</button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
};

const BdManagement = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const [tab, setTab] = useState<"bds" | "applications" | "agencies" | "agencyApps">("bds");
  const [status, setStatus] = useState("pending");
  const [apps, setApps] = useState<any[]>([]);
  const [agencies, setAgencies] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [assign, setAssign] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!canSee("BD")) router.push("/not-authorized");
  }, [canSee, router]);

  const loadApps = useCallback(async () => {
    try {
      const res = await apiInstanceFetch.get(`api/admin/royal/bd/applications?status=${status}&start=1&limit=50`);
      if (res?.status) setApps(res.data || []);
      else setToast("error", res?.message || "Could not load");
    } catch (e: any) {
      setToast("error", e?.message || "Could not load");
    }
  }, [status]);

  const loadAgencies = useCallback(async () => {
    try {
      const res = await apiInstanceFetch.get(`api/admin/royal/bd/agencies?start=1&limit=50&search=${encodeURIComponent(search)}`);
      if (res?.status) setAgencies(res.data || []);
      else setToast("error", res?.message || "Could not load");
    } catch (e: any) {
      setToast("error", e?.message || "Could not load");
    }
  }, [search]);

  useEffect(() => {
    if (tab === "applications") loadApps();
    else if (tab === "agencies") loadAgencies();
  }, [tab, loadApps, loadAgencies]);

  const decide = async (a: any, approve: boolean) => {
    if (!window.confirm(`${approve ? "Approve" : "Reject"} ${a.user?.name || a.user?.uniqueId}?`)) return;
    const res = await apiInstanceFetch.patch(`api/admin/royal/bd/decide?id=${a._id}`, { approve });
    setToast(res?.status ? "success" : "error", res?.message || "Done");
    loadApps();
  };

  const saveAssign = async (agency: any, remove = false) => {
    const res = await apiInstanceFetch.patch("api/admin/royal/bd/assign", { agencyId: agency._id, bdUniqueId: remove ? "" : assign[agency._id] || "" });
    setToast(res?.status ? "success" : "error", res?.message || "Done");
    loadAgencies();
  };

  const editable = can("BD", "Edit");

  return (
    <div className="userPage">
      <Title name="BD Management" />
      <div className="d-flex gap-2 my-3 flex-wrap">
        <button className={`btn btn-sm ${tab === "bds" ? "btn-primary" : "btn-outline-secondary"}`} onClick={() => setTab("bds")}>
          BDs
        </button>
        <button className={`btn btn-sm ${tab === "applications" ? "btn-primary" : "btn-outline-secondary"}`} onClick={() => setTab("applications")}>
          BD applications
        </button>
        <button className={`btn btn-sm ${tab === "agencies" ? "btn-primary" : "btn-outline-secondary"}`} onClick={() => setTab("agencies")}>
          Agencies → BD
        </button>
        <button className={`btn btn-sm ${tab === "agencyApps" ? "btn-primary" : "btn-outline-secondary"}`} onClick={() => setTab("agencyApps")}>
          Agency applications
        </button>
      </div>

      {tab === "bds" ? (
        <BdList editable={editable} />
      ) : tab === "agencyApps" ? (
        <AgencyApplications editable={editable} />
      ) : tab === "applications" ? (
        <>
          <div className="d-flex gap-2 mb-2">
            {["pending", "approved", "rejected"].map((s) => (
              <button key={s} className={`btn btn-sm ${status === s ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setStatus(s)}>
                {s}
              </button>
            ))}
          </div>
          <div className="table-responsive">
            <table className="table align-middle">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Contact</th>
                  <th>Message</th>
                  <th>Applied</th>
                  {editable && status === "pending" && <th>Action</th>}
                </tr>
              </thead>
              <tbody>
                {apps.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center text-muted py-4">
                      No applications
                    </td>
                  </tr>
                )}
                {apps.map((a) => (
                  <tr key={a._id}>
                    <td>
                      {a.user?.name || "-"} <span className="small text-muted">{a.user?.uniqueId}</span>
                    </td>
                    <td>{a.contact}</td>
                    <td className="small" style={{ maxWidth: 320 }}>
                      {a.message}
                    </td>
                    <td className="small">{new Date(a.createdAt).toLocaleString()}</td>
                    {editable && status === "pending" && (
                      <td className="text-nowrap">
                        <button className="btn btn-sm btn-success me-1" onClick={() => decide(a, true)}>
                          Approve
                        </button>
                        <button className="btn btn-sm btn-outline-danger" onClick={() => decide(a, false)}>
                          Reject
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <input className="form-control form-control-sm mb-2" style={{ maxWidth: 260 }} placeholder="Search agency name or code" value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="table-responsive">
            <table className="table align-middle">
              <thead>
                <tr>
                  <th>Agency</th>
                  <th>Current BD</th>
                  {editable && <th>Assign BD (user ID)</th>}
                </tr>
              </thead>
              <tbody>
                {agencies.map((a) => (
                  <tr key={a._id}>
                    <td>
                      <div className="fw-semibold">{a.name}</div>
                      <div className="small text-muted">{a.agencyCode}</div>
                    </td>
                    <td>{a.bd ? `${a.bd.name} (${a.bd.uniqueId})` : "—"}</td>
                    {editable && (
                      <td className="d-flex gap-2">
                        <input className="form-control form-control-sm" style={{ maxWidth: 160 }} placeholder="BD user ID" value={assign[a._id] || ""} onChange={(e) => setAssign({ ...assign, [a._id]: e.target.value })} />
                        <button className="btn btn-sm btn-primary" onClick={() => saveAssign(a)}>
                          Assign
                        </button>
                        {a.bd && (
                          <button className="btn btn-sm btn-outline-danger" onClick={() => saveAssign(a, true)}>
                            Remove
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

BdManagement.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default BdManagement;
