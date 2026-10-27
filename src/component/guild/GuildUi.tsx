import React, { useEffect, useState } from "react";

// shared bits of the Guild pages: pager like the reference panel, CSV export and dates

export const fmtTime = (v?: string | null) =>
  v ? new Date(v).toLocaleString("en-GB", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";

export const compact = (n: number) => (Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(2).replace(/\.?0+$/, "")}k` : String(n));

const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

/** downloads rows as a CSV file (Excel opens it); head and row values in the same order */
export const downloadCsv = (name: string, head: string[], rows: unknown[][]) => {
  const blob = new Blob(["﻿" + [head.map(cell).join(","), ...rows.map((r) => r.map(cell).join(","))].join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
};

export const Pager = ({ total, page, size, onPage, onSize }: { total: number; page: number; size: number; onPage: (p: number) => void; onSize: (s: number) => void }) => {
  const pages = Math.max(1, Math.ceil(total / size));
  const [goTo, setGoTo] = useState(String(page));
  useEffect(() => setGoTo(String(page)), [page]);
  const near = Array.from({ length: pages }, (_, i) => i + 1).filter((p) => p === 1 || p === pages || Math.abs(p - page) <= 2);
  return (
    <div className="d-flex flex-wrap align-items-center justify-content-end gap-2 mt-3 small">
      <span>{total} items in total</span>
      <select className="form-select form-select-sm" style={{ width: 110 }} value={size} onChange={(e) => onSize(Number(e.target.value))} aria-label="Rows per page">
        {[10, 20, 50, 100].map((n) => (
          <option key={n} value={n}>{n} / page</option>
        ))}
      </select>
      <button className="btn btn-sm btn-light border" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">‹</button>
      {near.map((p, i) => (
        <React.Fragment key={p}>
          {i > 0 && p - near[i - 1] > 1 && <span className="px-1">…</span>}
          <button className={`btn btn-sm ${p === page ? "btn-primary" : "btn-light border"}`} onClick={() => onPage(p)}>{p}</button>
        </React.Fragment>
      ))}
      <button className="btn btn-sm btn-light border" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">›</button>
      <span className="d-flex align-items-center gap-1 ms-2">
        Go to
        <input className="form-control form-control-sm text-center" style={{ width: 56 }} value={goTo} onChange={(e) => setGoTo(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onPage(Math.min(pages, Math.max(1, parseInt(goTo, 10) || 1)))} aria-label="Go to page" />
        page
      </span>
    </div>
  );
};

export const FilterInput = ({ label, value, onChange, onEnter, placeholder = "Please enter", width = 200 }: { label: string; value: string; onChange: (v: string) => void; onEnter: () => void; placeholder?: string; width?: number }) => (
  <div className="d-flex align-items-center gap-2">
    <label className="fw-semibold small text-nowrap">{label}</label>
    <input className="form-control form-control-sm" style={{ width }} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onEnter()} />
  </div>
);

export type GuildPick = {
  _id: string;
  kind: "agency" | "guild";
  familyId: string;
  agencyCode: string;
  hasGuild: boolean;
  name: string;
  image: string;
  memberCount: number;
  isBlock: boolean;
  ownerDream: string;
  owner: { name?: string } | null;
};

/**
 * Searchable list of every agency / guild (name, guild ID, agency code or owner Dream ID). Opens with the latest
 * ones; disabled agencies are shown but cannot be picked.
 */
export const GuildPicker = ({ value, onChange, imageUrl, load }: { value: GuildPick | null; onChange: (g: GuildPick | null) => void; imageUrl: (p: string) => string; load: (term: string) => Promise<GuildPick[]> }) => {
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<GuildPick[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setBusy(true);
    const t = setTimeout(() => {
      load(term.trim())
        .then((rows) => live && setList(rows))
        .catch(() => live && setList([]))
        .finally(() => live && setBusy(false));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [term, open, load]);

  if (value) {
    return (
      <div className="d-flex align-items-center gap-2 border rounded p-2 mb-1">
        <Avatar src={imageUrl(value.image)} name={value.name} />
        <div className="flex-grow-1 small" style={{ minWidth: 0 }}>
          <div className="fw-semibold text-truncate">{value.name}</div>
          <div className="text-muted text-truncate">
            {value.hasGuild || value.kind === "guild" ? `Guild ${value.familyId}` : "No guild page yet"}
            {value.agencyCode && ` · ${value.agencyCode}`} · {value.memberCount} members
          </div>
        </div>
        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => { onChange(null); setOpen(true); }}>Change</button>
      </div>
    );
  }

  return (
    <div className="position-relative mb-1">
      <input
        className="form-control"
        value={term}
        autoFocus
        placeholder="Search agency name, guild ID, agency code or owner ID"
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => { setTerm(e.target.value); setOpen(true); }}
        role="combobox"
        aria-expanded={open}
      />
      {open && (
        <div className="position-absolute w-100 bg-white border rounded shadow-sm mt-1" style={{ zIndex: 1400, maxHeight: 280, overflowY: "auto" }} role="listbox">
          {busy && list.length === 0 ? (
            <div className="p-2 small text-muted">Searching…</div>
          ) : list.length === 0 ? (
            <div className="p-2 small text-muted">No agency found.</div>
          ) : (
            list.map((g) => (
              <button
                key={`${g.kind}-${g._id}`}
                type="button"
                role="option"
                aria-selected={false}
                disabled={g.isBlock}
                className="d-flex align-items-center gap-2 w-100 text-start border-0 border-bottom bg-white p-2"
                style={{ opacity: g.isBlock ? 0.5 : 1, cursor: g.isBlock ? "not-allowed" : "pointer" }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onChange(g); setTerm(""); setOpen(false); }}
              >
                <Avatar src={imageUrl(g.image)} name={g.name} />
                <span className="flex-grow-1 small" style={{ minWidth: 0 }}>
                  <span className="d-block fw-semibold text-truncate">{g.name}</span>
                  <span className="d-block text-muted text-truncate">
                    {g.hasGuild || g.kind === "guild" ? `Guild ${g.familyId}` : "No guild page"}
                    {g.agencyCode && ` · ${g.agencyCode}`}
                    {g.ownerDream && ` · owner ${g.ownerDream}`} · {g.memberCount} members
                  </span>
                </span>
                {g.isBlock && <span className="badge bg-danger-subtle text-danger">Disabled</span>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};

const Avatar = ({ src, name }: { src: string; name: string }) =>
  src ? (
    <img src={src} alt="" width={36} height={36} style={{ objectFit: "cover", borderRadius: "50%", flexShrink: 0 }} />
  ) : (
    <span className="d-inline-flex align-items-center justify-content-center text-white fw-bold rounded-circle" style={{ width: 36, height: 36, background: "#3b4a5a", flexShrink: 0 }}>
      {(name || "?").slice(0, 1).toUpperCase()}
    </span>
  );
