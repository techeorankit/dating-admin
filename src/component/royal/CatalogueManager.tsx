import { apiInstanceFetch } from "@/utils/ApiInstance";
import { getImageUrl } from "@/utils/getImageUrl";
import { setToast } from "@/utils/toastServices";
import React, { useCallback, useEffect, useState } from "react";

export type FieldDef = {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "checkbox" | "file" | "list";
  options?: string[];
  required?: boolean;
  accept?: string;
  help?: string;
  defaultValue?: any;
};

type Props = {
  endpoint: string; // e.g. "api/admin/royal/storeItem"
  fields: FieldDef[];
  columns: { label: string; render: (row: any) => React.ReactNode }[];
  filter?: { key: string; label: string; options: string[] };
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  entityName: string;
};

const LIMIT = 20;

/** Generic list + create/edit form for admin-managed catalogues (Mall items, plans, medals). */
const CatalogueManager = ({ endpoint, fields, columns, filter, canCreate, canEdit, canDelete, entityName }: Props) => {
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filterValue, setFilterValue] = useState("");
  const [editing, setEditing] = useState<any | null>(null); // null = closed, {} = new
  const [form, setForm] = useState<Record<string, any>>({});
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const q = new URLSearchParams({ start: String(page), limit: String(LIMIT) });
      if (filter && filterValue) q.set(filter.key, filterValue);
      const res = await apiInstanceFetch.get(`${endpoint}/list?${q.toString()}`);
      if (res?.status) {
        setRows(res.data || []);
        setTotal(res.total || 0);
      } else setToast("error", res?.message || "Could not load");
    } catch (e: any) {
      setToast("error", e?.message || "Could not load");
    }
  }, [endpoint, page, filter, filterValue]);

  useEffect(() => {
    load();
  }, [load]);

  const open = (row: any | null) => {
    const initial: Record<string, any> = {};
    for (const f of fields) {
      if (f.type === "file") continue;
      const v = row ? row[f.key] : f.defaultValue;
      initial[f.key] = f.type === "list" ? (Array.isArray(v) ? v.join(", ") : v || "") : v ?? (f.type === "checkbox" ? false : "");
    }
    setForm(initial);
    setFiles({});
    setEditing(row || {});
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const f of fields) {
      if (f.required && f.type !== "file" && String(form[f.key] ?? "").trim() === "") {
        setToast("error", `${f.label} is required`);
        return;
      }
    }
    const data = new FormData();
    for (const f of fields) {
      if (f.type === "file") {
        if (files[f.key]) data.append(f.key, files[f.key] as File);
      } else {
        data.append(f.key, String(form[f.key] ?? ""));
      }
    }
    setSaving(true);
    try {
      const isNew = !editing?._id;
      const res = isNew ? await apiInstanceFetch.post(`${endpoint}/create`, data) : await apiInstanceFetch.patch(`${endpoint}/update?id=${editing._id}`, data);
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setEditing(null);
        load();
      }
    } catch (err: any) {
      setToast("error", err?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async (row: any) => {
    if (!window.confirm(`Deactivate "${row.name ?? row.title}"? Users who already own it keep it until it expires.`)) return;
    try {
      const res = await apiInstanceFetch.delete(`${endpoint}/delete?id=${row._id}`);
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      load();
    } catch (err: any) {
      setToast("error", err?.message || "Failed");
    }
  };

  const pages = Math.max(1, Math.ceil(total / LIMIT));

  return (
    <div>
      <div className="d-flex flex-wrap gap-2 align-items-center my-3">
        {filter && (
          <select
            className="form-select form-select-sm"
            style={{ maxWidth: 220 }}
            value={filterValue}
            onChange={(e) => {
              setFilterValue(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All {filter.label.toLowerCase()}s</option>
            {filter.options.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        )}
        {canCreate && (
          <button className="btn btn-primary btn-sm ms-auto" onClick={() => open(null)}>
            + Add {entityName}
          </button>
        )}
      </div>

      {editing && (
        <form className="card p-3 mb-4 shadow-sm" onSubmit={save}>
          <h6 className="mb-3">{editing._id ? `Edit ${entityName}` : `New ${entityName}`}</h6>
          <div className="row g-3">
            {fields.map((f) => (
              <div className={f.type === "list" ? "col-12" : "col-12 col-md-4"} key={f.key}>
                {f.type === "checkbox" ? (
                  <label className="form-check-label mt-4">
                    <input className="form-check-input me-2" type="checkbox" checked={Boolean(form[f.key])} onChange={(e) => setForm({ ...form, [f.key]: e.target.checked })} />
                    {f.label}
                  </label>
                ) : (
                  <>
                    <label className="form-label small">
                      {f.label}
                      {f.required ? " *" : ""}
                    </label>
                    {f.type === "select" ? (
                      <select className="form-select" value={form[f.key] ?? ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}>
                        <option value="">Select</option>
                        {f.options?.map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                    ) : f.type === "file" ? (
                      <>
                        <input className="form-control" type="file" accept={f.accept} onChange={(e) => setFiles({ ...files, [f.key]: e.target.files?.[0] || null })} />
                        {editing?.[f.key] && <img src={getImageUrl(editing[f.key])} alt="" height={40} className="mt-1" />}
                      </>
                    ) : (
                      <input
                        className="form-control"
                        type={f.type === "number" ? "number" : "text"}
                        min={f.type === "number" ? 0 : undefined}
                        value={form[f.key] ?? ""}
                        onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      />
                    )}
                  </>
                )}
                {f.help && <div className="form-text">{f.help}</div>}
              </div>
            ))}
          </div>
          <div className="d-flex gap-2 mt-3">
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </button>
            <button className="btn btn-outline-secondary" type="button" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="table-responsive">
        <table className="table align-middle">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.label}>{c.label}</th>
              ))}
              <th>Status</th>
              {(canEdit || canDelete) && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={columns.length + 2} className="text-center text-muted py-4">
                  Nothing yet
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r._id}>
                {columns.map((c) => (
                  <td key={c.label}>{c.render(r)}</td>
                ))}
                <td>{r.isActive === false ? <span className="badge bg-secondary">Inactive</span> : <span className="badge bg-success">Active</span>}</td>
                {(canEdit || canDelete) && (
                  <td className="text-nowrap">
                    {canEdit && (
                      <button className="btn btn-sm btn-outline-primary me-1" onClick={() => open(r)}>
                        Edit
                      </button>
                    )}
                    {canDelete && r.isActive !== false && (
                      <button className="btn btn-sm btn-outline-danger" onClick={() => deactivate(r)}>
                        Deactivate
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
    </div>
  );
};

export default CatalogueManager;
