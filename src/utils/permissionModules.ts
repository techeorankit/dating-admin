// Central configuration of permission modules used across the app.
// The module names must match MODULES in the backend's checkPermission middleware.
// Dashboard and Profile are open to every staff member, so they are not listed.

export type ModuleSection = {
  id: string;
  title: string;
  modules: { module: string; label: string; description: string }[];
};

// Same groups and order as the sidebar, so the role screen reads like the menu.
export const MODULE_SECTIONS: ModuleSection[] = [
  {
    id: "general",
    title: "GENERAL",
    modules: [
      { module: "User", label: "User", description: "Users, coins, edit profile & country, reset data, history" },
      { module: "Ban", label: "Ban Management", description: "Account, device and IP bans: new, revise, unlock" },
    ],
  },
  {
    id: "host-agency",
    title: "HOST & AGENCY",
    modules: [
      { module: "Agency", label: "Agency", description: "Agencies and their hosts" },
      { module: "Host", label: "Host", description: "Hosts, live history and host messages" },
      { module: "Host Request", label: "Host Request", description: "Approve or decline host applications" },
      { module: "Host Tags", label: "Host Tags", description: "Tags shown on host profiles" },
      { module: "BD", label: "BD Management", description: "BDs, BD applications and agencies opened by BDs" },
    ],
  },
  {
    id: "gift-rewards",
    title: "GIFT & REWARDS",
    modules: [
      { module: "Gift Category", label: "Gift Category", description: "Gift categories" },
      { module: "Gift", label: "Gift", description: "Gifts and their prices" },
      { module: "Daily CheckIn", label: "Daily CheckIn", description: "Daily check-in rewards" },
    ],
  },
  {
    id: "packages",
    title: "PACKAGES",
    modules: [
      { module: "Plan", label: "Plan", description: "Coin plans" },
      { module: "Vip Plan Benefits", label: "Vip Plan Benefits", description: "VIP plan privileges" },
      { module: "Plan History", label: "Plan History", description: "Coin and VIP purchase history" },
    ],
  },
  {
    id: "finance",
    title: "FINANCE",
    modules: [
      { module: "Withdrawal", label: "Withdrawal", description: "Withdrawal requests" },
      { module: "Coin Seller", label: "Coin Resellers (Agent)", description: "Register resellers, balance and trade account" },
      { module: "Salary", label: "User Salary", description: "Salary policy, host salary, crystal withdraw" },
    ],
  },
  {
    id: "royal",
    title: "ROYAL & COMMUNITY",
    modules: [
      { module: "Voice Room", label: "Room list", description: "Rooms: ban, hide, pin, recommend, revise, mics, gifts, chat" },
      { module: "User Role", label: "Roles & Frames", description: "Give users special roles and frames" },
      { module: "Official Verify", label: "Official Verify", description: "Blue tick of users, rooms and coin sellers" },
      { module: "Games", label: "Games", description: "Food Carnival, Fruit Spin, Turbo Race: on/off, timing, chips, odds, rounds and bets" },
      { module: "Mall", label: "Mall Items", description: "Mall items and special IDs" },
      { module: "SVIP & Nobility", label: "SVIP & Nobility", description: "SVIP and nobility tiers" },
      { module: "Medal", label: "Medals", description: "Medals, award and revoke" },
      { module: "Moment", label: "Moments", description: "Hide or delete moments" },
      { module: "Family", label: "Guild (Agency)", description: "Guild info, members, operation record, guild earning" },
      { module: "Banner", label: "App Banners", description: "Party & Message banners: add, dates, change, hide, delete" },
      { module: "App Navigation", label: "App Navigation", description: "Bottom bar and top header bar: items, icons, order, hide, disable, background" },
      { module: "Announcement", label: "Official Notices", description: "Official announcements" },
      { module: "Royal Settings", label: "Royal Settings", description: "Levels, rewards and other app settings" },
    ],
  },
  {
    id: "reports-issues",
    title: "REPORTS & ISSUES",
    modules: [
      { module: "Report Reason", label: "Report Reason", description: "Reasons users can report" },
      { module: "Report", label: "Report", description: "Reports sent by users" },
    ],
  },
  {
    id: "language",
    title: "LANGUAGE MANAGEMENT",
    modules: [{ module: "App Languages", label: "App Languages", description: "Languages and translations" }],
  },
  {
    id: "setting",
    title: "SETTING",
    modules: [{ module: "Setting", label: "Setting", description: "App settings, currency, payment methods, document types" }],
  },
];

// Roles and Sub Admin can only be managed by the main admin (so staff cannot raise their own access).
export const SUPER_ADMIN_ONLY_MODULES = ["Role", "Staff"];

export const APP_MODULES: string[] = MODULE_SECTIONS.flatMap((s) => s.modules.map((m) => m.module));
