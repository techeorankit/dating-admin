import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { FilterInput, Pager, fmtTime } from "@/component/guild/GuildUi";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useState } from "react";

type Kind = "user" | "room" | "seller";
type Verified = { isVerified: boolean; label: string; by: string; at: string | null } | undefined;
type U = { _id: string; name: string; image?: string; uniqueId: string; specialId?: string; isBlock?: boolean; verified?: Verified } | null;
type Row = {
  _id: string;
  verified?: Verified;
  //user
  name?: string;
  image?: string;
  uniqueId?: string;
  specialId?: string;
  isBlock?: boolean;
  //room
  roomId?: string;
  coverImage?: string;
  isActive?: boolean;
  participantCount?: number;
  owner?: U;
  //seller
  type?: string;
  whatsapp?: string;
  user?: U;
};

const KIND_LABEL: Record<Kind, string> = { user: "Users", room: "Rooms", seller: "Coin sellers" };
const DEFAULT_LABEL: Record<Kind, string> = { user: "Official verified", room: "Official room", seller: "Verified coins seller" };
const ID_HINT: Record<Kind, string> = { user: "Dream ID", room: "Room ID", seller: "Seller's Dream ID" };
const idOf = (u?: U | Row | null) => (u ? u.specialId || u.uniqueId || "" : "");

const Tick = ({ v }: { v: Verified }) =>
  v?.isVerified ? (
    <span className="badge rounded-pill" style={{ background: "#e3f2fd", color: "#0d6efd" }}>
      <i className="bi bi-patch-check-fill me-1" />
      {v.label}
    </span>
  ) : (
    <span className="badge bg-light text-muted border">Not verified</span>
  );

/**
 * Users → Official Verify: the official blue tick shown next to the name in the app — on a user's ID (profile), a party room
 * (room list and room header) and a coin seller (coins seller list and the withdraw screens).
 */
const OfficialVerify = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const editable = can("Official Verify", "Edit");
  const [kind, setKind] = useState<Kind>("user");
  const [counts, setCounts] = useState<Record<Kind, number>>({ user: 0, room: 0, seller: 0 });
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [data, setData] = useState<{ total: number; rows: Row[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [quick, setQuick] = useState({ id: "", label: "" });
  const [labels, setLabels] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!canSee("Official Verify")) router.push("/not-authorized");
  }, [canSee, router]);

  const loadCounts = useCallback(() => {
    apiInstanceFetch.get("api/admin/royal/verify/counts").then((res: any) => res?.status && setCounts(res.data)).catch(() => null);
  }, []);
  const load = useCallback(() => {
    setData(null);
    apiInstanceFetch
      .get(`api/admin/royal/verify/list?${new URLSearchParams({ kind, q: query, show: onlyVerified ? "verified" : "", page: String(page), limit: String(size) })}`)
      .then((res: any) => (res?.status ? setData(res.data) : setToast("error", res?.message || "Could not load")))
      .catch((e: any) => setToast("error", e?.message || "Could not load"));
  }, [kind, query, onlyVerified, page, size]);
  useEffect(() => load(), [load]);
  useEffect(() => loadCounts(), [loadCounts]);

  const set = async (id: string, verified: boolean, label = "") => {
    if (!verified && !window.confirm("Remove the official tick?")) return;
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.patch("api/admin/royal/verify", { kind, id, verified, label });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setQuick({ id: "", label: "" });
        load();
        loadCounts();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  //the ID each kind is saved by
  const keyOf = (r: Row) => (kind === "room" ? r.roomId || r._id : kind === "seller" ? r._id : r._id);

  const who = (r: Row) => {
    if (kind === "room")
      return (
        <div className="d-flex align-items-center gap-2">
          {r.coverImage ? <img src={getImageUrl(r.coverImage) || ""} alt="" width={40} height={40} className="rounded" style={{ objectFit: "cover" }} /> : <div className="rounded bg-light" style={{ width: 40, height: 40 }} />}
          <div>
            <div className="fw-semibold">{r.name || "—"}</div>
            <div className="text-muted">Room ID {r.roomId} · owner {r.owner ? `${r.owner.name} (${idOf(r.owner)})` : "—"}</div>
          </div>
        </div>
      );
    const u = kind === "seller" ? r.user : (r as U);
    return (
      <div className="d-flex align-items-center gap-2">
        <img src={getImageUrl(u?.image || "") || ""} alt="" width={40} height={40} className="rounded-circle border" style={{ objectFit: "cover" }} />
        <div>
          <div className="fw-semibold">
            {kind === "seller" ? r.name || u?.name : u?.name}
            {u?.isBlock && <span className="badge bg-danger ms-1">Blocked</span>}
          </div>
          <div className="text-muted">
            ID {idOf(u)}
            {kind === "seller" && ` · ${u?.name || ""} · ${r.type === "super" ? "Super seller" : "Seller"}${r.whatsapp ? ` · WA ${r.whatsapp}` : ""}`}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="userPage">
      <Title name="Official Verify" />
      <p className="small text-muted mb-3">
        The official blue tick <i className="bi bi-patch-check-fill text-primary" /> next to the name in the app: a <b>user ID</b> (profile), a <b>party room</b> (room list and room
        header) or a <b>coin seller</b> (coins seller list and withdraw screens). Add a short label people see with the tick.
      </p>

      <div className="d-flex flex-wrap gap-2 mb-3">
        {(["user", "room", "seller"] as Kind[]).map((k) => (
          <button key={k} className={`btn btn-sm ${kind === k ? "btn-primary" : "btn-outline-primary"}`} onClick={() => { setKind(k); setPage(1); setQ(""); setQuery(""); }}>
            {KIND_LABEL[k]} <span className="badge bg-light text-dark ms-1">{counts[k]} verified</span>
          </button>
        ))}
      </div>

      {editable && (
        <div className="card shadow-sm p-3 mb-3">
          <h6 className="fw-bold mb-2">Verify by ID</h6>
          <div className="d-flex flex-wrap gap-2">
            <input className="form-control form-control-sm" style={{ width: 200 }} placeholder={ID_HINT[kind]} value={quick.id} onChange={(e) => setQuick({ ...quick, id: e.target.value })} />
            <input className="form-control form-control-sm" style={{ width: 220 }} maxLength={30} placeholder={`Label (default: ${DEFAULT_LABEL[kind]})`} value={quick.label} onChange={(e) => setQuick({ ...quick, label: e.target.value })} />
            <button className="btn btn-sm btn-primary" disabled={busy || !quick.id.trim()} onClick={() => set(quick.id.trim(), true, quick.label)}>
              <i className="bi bi-patch-check-fill me-1" />Give tick
            </button>
          </div>
          {kind === "seller" && <div className="small text-muted mt-1">Only registered coin sellers (Coin Resellers) can be verified.</div>}
        </div>
      )}

      <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
        <FilterInput label="Search" placeholder={kind === "room" ? "Room ID, name, owner ID" : kind === "seller" ? "Seller ID, name, shop" : "Dream ID or name"} width={230} value={q} onChange={setQ} onEnter={() => { setQuery(q.trim()); setPage(1); }} />
        <button className="btn btn-sm btn-primary" onClick={() => { setQuery(q.trim()); setPage(1); }}>Search</button>
        <label className="form-check form-switch small mb-0">
          <input type="checkbox" className="form-check-input" checked={onlyVerified} onChange={(e) => { setOnlyVerified(e.target.checked); setPage(1); }} />
          <span className="form-check-label">Only verified</span>
        </label>
        {kind !== "seller" && !query && <span className="small text-muted">Without a search, the verified ones are listed.</span>}
        <button className="btn btn-sm btn-light border rounded-circle ms-auto" onClick={() => { load(); loadCounts(); }} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>

      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 small">
            <thead className="table-light">
              <tr className="text-nowrap"><th>{KIND_LABEL[kind]}</th><th>Tick</th><th>Given by</th>{editable && <th className="text-center">Action</th>}</tr>
            </thead>
            <tbody>
              {!data ? (
                <tr><td colSpan={4} className="p-4 text-center">Loading…</td></tr>
              ) : !data.rows.length ? (
                <tr><td colSpan={4} className="p-4 text-center text-muted">{query ? "Nothing found." : "No one verified yet. Search or use Verify by ID."}</td></tr>
              ) : (
                data.rows.map((r) => {
                  const v = r.verified;
                  return (
                    <tr key={r._id}>
                      <td>{who(r)}</td>
                      <td><Tick v={v} /></td>
                      <td className="text-muted text-nowrap">{v?.by ? <>{v.by}<div>{fmtTime(v.at)}</div></> : "—"}</td>
                      {editable && (
                        <td className="text-center text-nowrap">
                          {v?.isVerified ? (
                            <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => set(keyOf(r), false)}>Remove tick</button>
                          ) : (
                            <div className="d-flex gap-1 justify-content-center">
                              <input className="form-control form-control-sm" style={{ width: 150 }} maxLength={30} placeholder={DEFAULT_LABEL[kind]} value={labels[r._id] || ""} onChange={(e) => setLabels({ ...labels, [r._id]: e.target.value })} aria-label="Label" />
                              <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => set(keyOf(r), true, labels[r._id] || "")}><i className="bi bi-patch-check-fill me-1" />Verify</button>
                            </div>
                          )}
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
      <Pager total={data?.total || 0} page={page} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1); }} />
    </div>
  );
};

OfficialVerify.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default OfficialVerify;
