import Link from "next/link";
import React from "react";

//the Crystal Withdraw pages: crystal requests / records, Seller Withdraw, Seller Withdraw History
const PAGES = [
  { path: "/CrystalWithdraw", label: "Crystal Withdraw", icon: "bi bi-gem" },
  { path: "/SellerWithdraw", label: "Seller Withdraw", icon: "bi bi-shop" },
  { path: "/SellerWithdrawHistory", label: "Seller Withdraw History", icon: "bi bi-clock-history" },
];

const CrystalTabs = ({ active }: { active: string }) => (
  <ul className="nav nav-pills gap-2 mb-3 small">
    {PAGES.map((p) => (
      <li className="nav-item" key={p.path}>
        <Link href={p.path} className={`nav-link py-1 px-3 border ${active === p.path ? "active" : "bg-white text-dark"}`}>
          <i className={`${p.icon} me-1`} />
          {p.label}
        </Link>
      </li>
    ))}
  </ul>
);

export default CrystalTabs;
