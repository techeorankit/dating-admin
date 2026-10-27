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
