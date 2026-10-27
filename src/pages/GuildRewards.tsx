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

type Row = { day: string; userId: string; dreamId: string; name: string; guildId: string; guildName: string; coins: number; gifts: number; status: string; createdAt: string };
type Gift = { _id: string; sender: { name: string; dreamId: string } | null; giftImage: string; giftCount: number; coins: number; createdAt: string };

/**
 * Guild → Guild anchor daily reward record: per guild member and day (India time) the gift coins they received
 * in voice rooms. Gift income is paid when the gift is sent, so every row is already credited.
 */
const GuildRewards = () => {
  const router = useRouter();
  const { canSee } = usePermission();
  const [filters, setFilters] = useState({ dreamId: "", from: "", to: "" });
  const [applied, setApplied] = useState({ dreamId: "", from: "", to: "" });
  const [rows, setRows] = useState<Row[]>([]);
  const [summary, setSummary] = useState({ totalIncome: 0, people: 0 });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<{ row: Row; gifts: Gift[] } | null>(null);

  useEffect(() => {
    if (!canSee("Family")) router.push("/not-authorized");
  }, [canSee, router]);

  const url = useCallback(
    (start: number, limit: number) => {
      const q = new URLSearchParams({ start: String(start), limit: String(limit) });
      Object.entries(applied).forEach(([k, v]) => v.trim() && q.set(k, v.trim()));
      return `api/admin/royal/guild/dailyRewards?${q.toString()}`;
    },
    [applied],
  );

  const load = useCallback(() => {
    setLoading(true);
    apiInstanceFetch
      .get(url(page, size))
      .then((res: any) => {
        if (!res?.status) return setToast("error", res?.message || "Could not load records");
        setRows(res.data?.rows || []);
        setTotal(res.data?.total || 0);
        setSummary(res.data?.summary || { totalIncome: 0, people: 0 });
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load records"))
      .finally(() => setLoading(false));
  }, [url, page, size]);

  useEffect(() => load(), [load]);

  const search = () => {
    setPage(1);
    setApplied({ ...filters });
  };

  const openDetail = async (row: Row) => {
    try {
      const res: any = await apiInstanceFetch.get(`api/admin/royal/guild/dailyRewardDetail?userId=${row.userId}&day=${row.day}`);
      if (!res?.status) return setToast("error", res?.message || "Could not load details");
      setDetail({ row, gifts: res.data || [] });
    } catch (e: any) {
      setToast("error", e?.message || "Could not load details");
    }
  };

  const exportAll = async () => {
    try {
      const res: any = await apiInstanceFetch.get(url(1, 5000));
      const list: Row[] = res?.data?.rows || [];
      downloadCsv("guild-daily-rewards", ["Date", "Dream ID", "Nickname", "Guild ID", "Guild name", "Coins earned", "Gifts", "Status", "Last gift"],
        list.map((r) => [r.day, r.dreamId, r.name, r.guildId, r.guildName, r.coins, r.gifts, "Credited", fmtTime(r.createdAt)]));
    } catch (e: any) {
      setToast("error", e?.message || "Export failed");
    }
  };

  return (
    <div className="userPage">
      <Title name="Guild anchor daily reward record" />
      <div className="d-flex flex-wrap gap-3 mb-2">
        <FilterInput label="Dream ID" value={filters.dreamId} onChange={(v) => setFilters({ ...filters, dreamId: v })} onEnter={search} />
        <div className="d-flex align-items-center gap-2">
          <label className="fw-semibold small text-nowrap">Time</label>
          <input className="form-control form-control-sm" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} aria-label="Start date" />
          <span>–</span>
          <input className="form-control form-control-sm" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} aria-label="End date" />
        </div>
        <button className="btn btn-sm btn-primary px-3" onClick={search}><i className="bi bi-search me-1" />Search</button>
        <button className="btn btn-sm btn-outline-secondary px-3" onClick={() => { const none = { dreamId: "", from: "", to: "" }; setFilters(none); setApplied(none); setPage(1); }}><i className="bi bi-arrow-clockwise me-1" />Reset</button>
      </div>
      <div className="d-flex align-items-center gap-2 mb-2">
        <span className="fw-bold">Total income: {summary.totalIncome.toLocaleString()} · Total people: {summary.people.toLocaleString()}</span>
        <button className="btn btn-sm btn-outline-warning ms-2" onClick={exportAll}><i className="bi bi-download me-1" />Export</button>
        <button className="btn btn-sm btn-light border ms-auto rounded-circle" onClick={load} aria-label="Refresh"><i className="bi bi-arrow-repeat" /></button>
      </div>

      <div className="card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-center small">
            <thead className="table-light">
              <tr>
                <th>Date</th>
                <th>Dream ID</th>
                <th>Nickname</th>
                <th>Guild</th>
                <th title="Gift coins received in voice rooms that day">Coins earned</th>
                <th>Status</th>
                <th>Last gift</th>
                <th>Operate</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="p-4">Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={8} className="p-4 text-muted">No data</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={`${r.day}-${r.userId}`}>
                    <td>{r.day}</td>
                    <td>{r.dreamId}</td>
                    <td className="text-truncate" style={{ maxWidth: 160 }}>{r.name}</td>
                    <td>
                      {r.guildId}
                      {r.guildName && <div className="text-muted text-truncate" style={{ maxWidth: 140 }}>{r.guildName}</div>}
                    </td>
                    <td>{r.coins.toLocaleString()}</td>
                    <td className="text-success">Credited</td>
                    <td className="text-nowrap">{fmtTime(r.createdAt)}</td>
                    <td><button className="btn btn-link btn-sm p-0" onClick={() => openDetail(r)}>Details</button></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager total={total} page={page} size={size} onPage={setPage} onSize={(s) => { setSize(s); setPage(1); }} />

      <Dialog open={Boolean(detail)} onClose={() => setDetail(null)} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center" }}>
          {detail?.row.name} · {detail?.row.day}
          <IconButton sx={{ ml: "auto" }} onClick={() => setDetail(null)} aria-label="Close"><CloseIcon /></IconButton>
        </DialogTitle>
        {detail && (
          <DialogContent dividers>
            <p className="small mb-2">{detail.gifts.length} gifts · {detail.row.coins.toLocaleString()} coins · credited when each gift was sent</p>
            <table className="table table-sm align-middle text-center small mb-0">
              <thead className="table-light"><tr><th>Time</th><th>From</th><th>Gift</th><th>Count</th><th>Coins</th></tr></thead>
              <tbody>
                {detail.gifts.map((g) => (
                  <tr key={g._id}>
                    <td className="text-nowrap">{fmtTime(g.createdAt)}</td>
                    <td>{g.sender ? `${g.sender.name} (${g.sender.dreamId})` : "—"}</td>
                    <td>{g.giftImage ? <img src={getImageUrl(g.giftImage)} alt="" width={28} height={28} style={{ objectFit: "contain" }} /> : "—"}</td>
                    <td>×{g.giftCount || 1}</td>
                    <td>{(g.coins || 0).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

GuildRewards.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default GuildRewards;
