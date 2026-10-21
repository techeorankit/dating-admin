import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { getImageUrl } from "@/utils/getImageUrl";
import { setToast } from "@/utils/toastServices";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

const LIMIT = 20;

const MomentsModeration = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("reported");

  useEffect(() => {
    if (!canSee("Moment")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(async () => {
    try {
      const res = await apiInstanceFetch.get(`api/admin/royal/moment/list?start=${page}&limit=${LIMIT}&status=${status}`);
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

  const toggle = async (m: any) => {
    const res = await apiInstanceFetch.patch(`api/admin/royal/moment/toggleHidden?id=${m._id}`, {});
    setToast(res?.status ? "success" : "error", res?.message || "Done");
    load();
  };

  const remove = async (m: any) => {
    if (!window.confirm("Delete this post permanently?")) return;
    const res = await apiInstanceFetch.delete(`api/admin/royal/moment/delete?id=${m._id}`);
    setToast(res?.status ? "success" : "error", res?.message || "Done");
    load();
  };

  const pages = Math.max(1, Math.ceil(total / LIMIT));

  return (
    <div className="userPage">
      <Title name="Moments" />
      <p className="text-muted small">Posts reported 5 times are hidden automatically until reviewed here.</p>
      <div className="d-flex gap-2 my-3">
        {[
          ["reported", "Reported"],
          ["hidden", "Hidden"],
          ["all", "All"],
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
              <th>Author</th>
              <th>Post</th>
              <th>Likes / comments</th>
              <th>Reports</th>
              <th>Status</th>
              <th>Posted</th>
              {can("Moment", "Edit") && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="text-center text-muted py-4">
                  Nothing to review
                </td>
              </tr>
            )}
            {rows.map((m) => (
              <tr key={m._id}>
                <td>
                  <div>{m.author?.name || "-"}</div>
                  <div className="small text-muted">{m.author?.uniqueId}</div>
                </td>
                <td style={{ maxWidth: 380 }}>
                  <div className="small" style={{ whiteSpace: "pre-wrap" }}>
                    {m.text}
                  </div>
                  <div className="d-flex gap-1 mt-1 flex-wrap">
                    {(m.images || []).map((img: string) => (
                      <a key={img} href={getImageUrl(img)} target="_blank" rel="noreferrer">
                        <img src={getImageUrl(img)} alt="" height={48} style={{ borderRadius: 6 }} />
                      </a>
                    ))}
                  </div>
                </td>
                <td>
                  {m.likeCount} / {m.commentCount}
                </td>
                <td>{m.reportCount > 0 ? <span className="badge bg-warning text-dark">{m.reportCount}</span> : 0}</td>
                <td>{m.isHidden ? <span className="badge bg-danger">Hidden</span> : <span className="badge bg-success">Visible</span>}</td>
                <td className="small">{new Date(m.createdAt).toLocaleString()}</td>
                {can("Moment", "Edit") && (
                  <td className="text-nowrap">
                    <button className="btn btn-sm btn-outline-primary me-1" onClick={() => toggle(m)}>
                      {m.isHidden ? "Restore" : "Hide"}
                    </button>
                    {can("Moment", "Delete") && (
                      <button className="btn btn-sm btn-outline-danger" onClick={() => remove(m)}>
                        Delete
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

MomentsModeration.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default MomentsModeration;
