import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type VoiceRoomRow = {
  _id: string;
  roomId: string;
  name: string;
  owner?: { name?: string; image?: string; uniqueId?: string };
  participantCount: number;
  occupiedSeats: number;
  seatCount: number;
  giftCoins: number;
  isActive: boolean;
  isSuspended: boolean;
  isPasswordProtected: boolean;
  mode?: "audio" | "video";
  country?: string;
  createdAt: string;
};

const STATUSES = [
  { value: "all", label: "All" },
  { value: "live", label: "Live now" },
  { value: "active", label: "Open" },
  { value: "suspended", label: "Suspended" },
];

const LIMIT = 20;

const VoiceRooms = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();

  const [rows, setRows] = useState<VoiceRoomRow[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState({ liveRooms: 0, activeSpeakers: 0 });
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!canSee("Voice Room")) router.push("/not-authorized");
  }, [canSee, router]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ start: String(page), limit: String(LIMIT), status, search }).toString();
      const res = await apiInstanceFetch.get(`api/admin/voiceRoom/retrieveVoiceRooms?${q}`);
      if (res?.status) {
        setRows(res.data || []);
        setTotal(res.total || 0);
        setStats(res.stats || { liveRooms: 0, activeSpeakers: 0 });
      } else {
        setToast("error", res?.message || "Could not load voice rooms");
      }
    } catch (e: any) {
      setToast("error", e?.message || "Could not load voice rooms");
    } finally {
      setLoading(false);
    }
  }, [page, status, search]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 15000); // live monitoring refresh
    return () => clearInterval(timer);
  }, [load]);

  const toggleSuspension = async (room: VoiceRoomRow) => {
    const action = room.isSuspended ? "restore" : "suspend";
    const warning = room.isSuspended ? "" : " Everyone inside will be removed.";
    if (!window.confirm(`Are you sure you want to ${action} "${room.name}" (ID ${room.roomId})?${warning}`)) return;
    try {
      const res = await apiInstanceFetch.patch(`api/admin/voiceRoom/modifyVoiceRoomSuspension?voiceRoomId=${room._id}`, {});
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      load();
    } catch (e: any) {
      setToast("error", e?.message || "Action failed");
    }
  };

  const pages = Math.max(1, Math.ceil(total / LIMIT));
  const canEdit = can("Voice Room", "Edit");

  return (
    <div className="userPage">
      <Title name="Voice Rooms" />

      <div className="row g-3 my-2">
        {[
          { label: "Live rooms", value: stats.liveRooms },
          { label: "People on mic", value: stats.activeSpeakers },
          { label: "Rooms (filtered)", value: total },
        ].map((s) => (
          <div className="col-12 col-md-4" key={s.label}>
            <div className="card p-3 shadow-sm">
              <div className="text-muted small">{s.label}</div>
              <div className="fs-3 fw-bold">{s.value}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="d-flex flex-wrap gap-2 align-items-center my-3">
        {STATUSES.map((s) => (
          <button
            key={s.value}
            className={`btn btn-sm ${status === s.value ? "btn-primary" : "btn-outline-secondary"}`}
            onClick={() => {
              setStatus(s.value);
              setPage(1);
            }}
          >
            {s.label}
          </button>
        ))}
        <input
          className="form-control form-control-sm ms-auto"
          style={{ maxWidth: 260 }}
          placeholder="Search name or room ID"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </div>

      <div className="table-responsive">
        <table className="table align-middle">
          <thead>
            <tr>
              <th>Room</th>
              <th>Owner</th>
              <th>Listeners</th>
              <th>On mic</th>
              <th>Gift coins</th>
              <th>Status</th>
              <th>Created</th>
              {canEdit && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 && (
              <tr>
                <td colSpan={8} className="text-center py-4">
                  Loading…
                </td>
              </tr>
            )}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={8} className="text-center py-4 text-muted">
                  No voice rooms found
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r._id}>
                <td>
                  <div className="fw-semibold">
                    {r.mode === "video" ? <span className="badge bg-danger me-1">LIVE</span> : <span className="badge bg-secondary me-1">Party</span>}
                    {r.name} {r.isPasswordProtected && <i className="bi bi-lock-fill text-warning" title="Password protected" />}
                  </div>
                  <div className="small text-muted">
                    ID {r.roomId}
                    {r.country ? ` · ${r.country}` : ""}
                  </div>
                </td>
                <td>
                  <div className="d-flex align-items-center gap-2">
                    <img src={getImageUrl(r.owner?.image || "")} alt="" width={32} height={32} style={{ borderRadius: "50%", objectFit: "cover" }} />
                    <div>
                      <div>{r.owner?.name || "-"}</div>
                      <div className="small text-muted">{r.owner?.uniqueId}</div>
                    </div>
                  </div>
                </td>
                <td>{r.participantCount}</td>
                <td>
                  {r.occupiedSeats}/{r.seatCount}
                </td>
                <td>{r.giftCoins}</td>
                <td>
                  {r.isSuspended ? (
                    <span className="badge bg-danger">Suspended</span>
                  ) : r.participantCount > 0 ? (
                    <span className="badge bg-success">Live</span>
                  ) : r.isActive ? (
                    <span className="badge bg-secondary">Open</span>
                  ) : (
                    <span className="badge bg-dark">Closed</span>
                  )}
                </td>
                <td className="small">{new Date(r.createdAt).toLocaleString()}</td>
                {canEdit && (
                  <td>
                    <button className={`btn btn-sm ${r.isSuspended ? "btn-outline-success" : "btn-outline-danger"}`} onClick={() => toggleSuspension(r)}>
                      {r.isSuspended ? "Restore" : "Suspend"}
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

VoiceRooms.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default VoiceRooms;
