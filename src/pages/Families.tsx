import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { getImageUrl } from "@/utils/getImageUrl";
import { setToast } from "@/utils/toastServices";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

const LIMIT = 20;

const Families = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("active");

  useEffect(() => {
    if (!canSee("Family")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(async () => {
    try {
      const res = await apiInstanceFetch.get(`api/admin/royal/family/list?start=${page}&limit=${LIMIT}&status=${status}`);
      if (res?.status) {
        setRows(res.data || []);
        setTotal(res.total || 0);
      } else setToast("error", res?.message || "Could not load");
    } catch (e: any) {
      setToast("error", e?.message || "Could not load");
    }
  }, [page, status]);

  useEffect(() => {
    load();
  }, [load]);

  const disband = async (f: any) => {
    if (!window.confirm(`Disband "${f.name}"? All ${f.memberCount} members will be removed.`)) return;
    const res = await apiInstanceFetch.patch(`api/admin/royal/family/disband?id=${f._id}`, {});
    setToast(res?.status ? "success" : "error", res?.message || "Done");
    load();
  };

  const pages = Math.max(1, Math.ceil(total / LIMIT));

  return (
    <div className="userPage">
      <Title name="Families" />
      <div className="d-flex gap-2 my-3">
        {[
          ["active", "Active"],
          ["disbanded", "Disbanded"],
        ].map(([v, l]) => (
          <button
            key={v}
            className={`btn btn-sm ${status === v ? "btn-primary" : "btn-outline-secondary"}`}
            onClick={() => {
              setStatus(v);
              setPage(1);
            }}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="table-responsive">
        <table className="table align-middle">
          <thead>
            <tr>
              <th>Family</th>
              <th>Patriarch</th>
              <th>Members</th>
              <th>Contribution</th>
              <th>Created</th>
              {can("Family", "Edit") && status === "active" && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center text-muted py-4">
                  No families
                </td>
              </tr>
            )}
            {rows.map((f) => (
              <tr key={f._id}>
                <td>
                  <div className="d-flex align-items-center gap-2">
                    {f.image && <img src={getImageUrl(f.image)} alt="" width={36} height={36} style={{ borderRadius: 8, objectFit: "cover" }} />}
                    <div>
                      <div className="fw-semibold">{f.name}</div>
                      <div className="small text-muted">ID {f.familyId}</div>
                    </div>
                  </div>
                </td>
                <td>
                  {f.owner?.name || "-"} <span className="small text-muted">{f.owner?.uniqueId}</span>
                </td>
                <td>
                  {f.memberCount}/{f.maxMembers}
                </td>
                <td>{f.contribution}</td>
                <td className="small">{new Date(f.createdAt).toLocaleDateString()}</td>
                {can("Family", "Edit") && status === "active" && (
                  <td>
                    <button className="btn btn-sm btn-outline-danger" onClick={() => disband(f)}>
                      Disband
                    </button>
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

Families.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default Families;
