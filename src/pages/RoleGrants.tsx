import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type RoleDef = { key: string; label: string; priority: number; restricted: boolean; frame: boolean; medal: boolean };
type Grant = {
  _id: string;
  role: string;
  user?: { _id: string; name?: string; uniqueId?: string; image?: string };
  expiresAt: string | null;
  note: string;
  grantedByType: string;
  revokedAt: string | null;
  isActive: boolean;
  createdAt: string;
};
type AuditRow = { _id: string; actorType: string; actorEmail: string; action: string; details: any; createdAt: string };

const LIMIT = 20;

const RoleGrants = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();

  const [tab, setTab] = useState<"grants" | "audit">("grants");
  const [catalogue, setCatalogue] = useState<RoleDef[]>([]);
  const [canGrantRestricted, setCanGrantRestricted] = useState(false);
  const [grants, setGrants] = useState<Grant[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filterUniqueId, setFilterUniqueId] = useState("");
  const [filterRole, setFilterRole] = useState("");
  const [activeOnly, setActiveOnly] = useState(true);
  const [audit, setAudit] = useState<AuditRow[]>([]);

  // grant form
  const [uniqueId, setUniqueId] = useState("");
  const [role, setRole] = useState("");
  const [days, setDays] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!canSee("User Role")) router.push("/not-authorized");
  }, [canSee, router]);

  useEffect(() => {
    apiInstanceFetch
      .get("api/admin/userRole/fetchRoleCatalogue")
      .then((res: any) => {
        if (res?.status) {
          setCatalogue(res.data || []);
          setCanGrantRestricted(Boolean(res.canGrantRestricted));
        }
      })
      .catch(() => {});
  }, []);

  const roleLabel = (key: string) => catalogue.find((r) => r.key === key)?.label || key;

  const loadGrants = useCallback(async () => {
    try {
      const q = new URLSearchParams({ start: String(page), limit: String(LIMIT), activeOnly: String(activeOnly) });
      if (filterUniqueId.trim()) q.set("uniqueId", filterUniqueId.trim());
      if (filterRole) q.set("role", filterRole);
      const res = await apiInstanceFetch.get(`api/admin/userRole/retrieveRoleGrants?${q.toString()}`);
      if (res?.status) {
        setGrants(res.data || []);
        setTotal(res.total || 0);
      } else setToast("error", res?.message || "Could not load roles");
    } catch (e: any) {
      setToast("error", e?.message || "Could not load roles");
    }
  }, [page, activeOnly, filterUniqueId, filterRole]);

  const loadAudit = useCallback(async () => {
    try {
      const res = await apiInstanceFetch.get("api/admin/userRole/retrieveAuditLogs?start=1&limit=50");
      if (res?.status) setAudit(res.data || []);
    } catch (e: any) {
      setToast("error", e?.message || "Could not load audit log");
    }
  }, []);

  useEffect(() => {
    if (tab === "grants") loadGrants();
    else loadAudit();
  }, [tab, loadGrants, loadAudit]);

  const grant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uniqueId.trim() || !role) {
      setToast("error", "User ID and role are required");
      return;
    }
    setSaving(true);
    try {
      const res = await apiInstanceFetch.post("api/admin/userRole/grantUserRole", { uniqueId: uniqueId.trim(), role, days: days.trim() || null, note });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setUniqueId("");
        setDays("");
        setNote("");
        loadGrants();
      }
    } catch (err: any) {
      setToast("error", err?.message || "Grant failed");
    } finally {
      setSaving(false);
    }
  };

  const revoke = async (g: Grant) => {
    if (!window.confirm(`Revoke "${roleLabel(g.role)}" from ${g.user?.name || g.user?.uniqueId}?`)) return;
    try {
      const res = await apiInstanceFetch.patch(`api/admin/userRole/revokeUserRole?grantId=${g._id}`, {});
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      loadGrants();
    } catch (err: any) {
      setToast("error", err?.message || "Revoke failed");
    }
  };

  const pages = Math.max(1, Math.ceil(total / LIMIT));
  const canCreate = can("User Role", "Create");
  const canEdit = can("User Role", "Edit");

  return (
    <div className="userPage">
      <Title name="Roles & Frames" />
      <p className="text-muted small">
        Display roles give a user badges, a role frame and a medal in the app. They do not give any admin-panel access. Global Official, Official, Super Admin, Admin and Manager can only be
        granted by the main admin.
      </p>

      {canCreate && (
        <form className="card p-3 mb-4 shadow-sm" onSubmit={grant}>
          <div className="row g-2 align-items-end">
            <div className="col-12 col-md-3">
              <label className="form-label small">User ID (unique ID)</label>
              <input className="form-control" value={uniqueId} onChange={(e) => setUniqueId(e.target.value)} placeholder="e.g. 1041113" />
            </div>
            <div className="col-12 col-md-3">
              <label className="form-label small">Role</label>
              <select className="form-select" value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="">Select role</option>
                {catalogue.map((r) => (
                  <option key={r.key} value={r.key} disabled={r.restricted && !canGrantRestricted}>
                    {r.label}
                    {r.frame ? " · frame" : ""}
                    {r.medal ? " · medal" : ""}
                    {r.restricted && !canGrantRestricted ? " (main admin only)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-6 col-md-2">
              <label className="form-label small">Days (empty = permanent)</label>
              <input className="form-control" type="number" min={1} max={3650} value={days} onChange={(e) => setDays(e.target.value)} />
            </div>
            <div className="col-6 col-md-2">
              <label className="form-label small">Note</label>
              <input className="form-control" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <div className="col-12 col-md-2">
              <button className="btn btn-primary w-100" disabled={saving} type="submit">
                {saving ? "Saving…" : "Grant role"}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="d-flex gap-2 mb-3">
        <button className={`btn btn-sm ${tab === "grants" ? "btn-primary" : "btn-outline-secondary"}`} onClick={() => setTab("grants")}>
          Role grants
        </button>
        <button className={`btn btn-sm ${tab === "audit" ? "btn-primary" : "btn-outline-secondary"}`} onClick={() => setTab("audit")}>
          Audit log
        </button>
      </div>

      {tab === "grants" ? (
        <>
          <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
            <input
              className="form-control form-control-sm"
              style={{ maxWidth: 200 }}
              placeholder="Filter by user ID"
              value={filterUniqueId}
              onChange={(e) => {
                setFilterUniqueId(e.target.value);
                setPage(1);
              }}
            />
            <select
              className="form-select form-select-sm"
              style={{ maxWidth: 200 }}
              value={filterRole}
              onChange={(e) => {
                setFilterRole(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All roles</option>
              {catalogue.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
            <label className="form-check-label small ms-2">
              <input className="form-check-input me-1" type="checkbox" checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)} />
              Active only
            </label>
          </div>
          <div className="table-responsive">
            <table className="table align-middle">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Expires</th>
                  <th>Status</th>
                  <th>Granted by</th>
                  <th>Note</th>
                  {canEdit && <th>Action</th>}
                </tr>
              </thead>
              <tbody>
                {grants.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center text-muted py-4">
                      No role grants
                    </td>
                  </tr>
                )}
                {grants.map((g) => (
                  <tr key={g._id}>
                    <td>
                      <div className="d-flex align-items-center gap-2">
                        <img src={getImageUrl(g.user?.image || "")} alt="" width={32} height={32} style={{ borderRadius: "50%", objectFit: "cover" }} />
                        <div>
                          <div>{g.user?.name || "-"}</div>
                          <div className="small text-muted">{g.user?.uniqueId}</div>
                        </div>
                      </div>
                    </td>
                    <td className="fw-semibold">{roleLabel(g.role)}</td>
                    <td className="small">{g.expiresAt ? new Date(g.expiresAt).toLocaleString() : "Permanent"}</td>
                    <td>{g.isActive ? <span className="badge bg-success">Active</span> : g.revokedAt ? <span className="badge bg-danger">Revoked</span> : <span className="badge bg-secondary">Expired</span>}</td>
                    <td className="small">{g.grantedByType === "admin" ? "Main admin" : "Staff"}</td>
                    <td className="small">{g.note}</td>
                    {canEdit && (
                      <td>
                        {g.isActive && (
                          <button className="btn btn-sm btn-outline-danger" onClick={() => revoke(g)}>
                            Revoke
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="d-flex justify-content-end align-items-center gap-2 py-3">
            <button className="btn btn-sm btn-outline-secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </button>
            <span className="small">
              Page {page} of {pages}
            </span>
            <button className="btn btn-sm btn-outline-secondary" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
              Next
            </button>
          </div>
        </>
      ) : (
        <div className="table-responsive">
          <table className="table align-middle">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>Action</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {audit.length === 0 && (
                <tr>
                  <td colSpan={4} className="text-center text-muted py-4">
                    No audit entries
                  </td>
                </tr>
              )}
              {audit.map((a) => (
                <tr key={a._id}>
                  <td className="small">{new Date(a.createdAt).toLocaleString()}</td>
                  <td className="small">
                    {a.actorEmail || a.actorType} <span className="text-muted">({a.actorType})</span>
                  </td>
                  <td>
                    <code>{a.action}</code>
                  </td>
                  <td className="small">
                    {a.details?.role ? `${roleLabel(a.details.role)} ` : ""}
                    {a.details?.userUniqueId ? `→ ${a.details.userUniqueId} ` : ""}
                    {a.details?.expiresAt ? `until ${new Date(a.details.expiresAt).toLocaleDateString()}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

RoleGrants.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default RoleGrants;
