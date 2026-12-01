import { basePath } from "@/utils/config";
import Navigator from "@/extra/Navigator";
import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { projectName } from "@/utils/config";
import CommonDialog from "@/utils/CommonDialog";
import { toast } from "react-toastify";
import $ from "jquery";
import { getAuthUser, getPermissions } from "@/utils/auth";
import { clearAdminPanelSessionStorage } from "@/utils/sessionIntegrity";
import { clearAuthToken } from "@/utils/authToken";
import { signOut } from "firebase/auth";
import { auth } from "@/component/lib/firebaseConfig";
import { useAppDispatch } from "@/store/store";
import { logoutApi } from "@/store/adminSlice";

import GiftCategory from "@/assets/images/giftCategory";
import Gift from "@/assets/images/gift";
import DailyCheckInReward from "@/assets/images/dailyCheckInReward";
import Plan from "@/assets/images/plan";
import PlanHistory from "@/assets/images/planhistory";
import Vipplan_benefits from "@/assets/images/vipplan_benefits";
import WithdrawRequest from "@/assets/images/withdrawRequest";
import LogOut from "@/assets/images/LogOut";
import UserIcon from "@/assets/images/user";
import RoleIcon from "@/assets/images/role";
import SubAdminIcon from "@/assets/images/subAdmin";
import ReportReasonIcon from "@/assets/images/reportReason";
import ReportIcon from "@/assets/images/report";

const Sidebar = () => {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const pathname = usePathname();
  const [showDialog, setShowDialog] = useState(false);
  const [{ isStaff, allowedModules }, setAuthState] = useState<{
    isStaff: boolean;
    allowedModules: Set<string>;
  }>({ isStaff: false, allowedModules: new Set() });

  useEffect(() => {
    if (typeof window === "undefined") return;

    const { loginType } = getAuthUser();
    const upper = String(loginType || "").toUpperCase();
    const isStaffRole = upper === "STAFF";

    const modulesSet = new Set<string>();
    if (isStaffRole) {
      const perms: any[] = getPermissions() || [];
      perms.forEach((p) => {
        if (p && typeof p.module === "string" && p.module.trim()) {
          const hasListAction = (p.actions || []).some(
            (a: any) => String(a).toLowerCase() === "list"
          );
          if (hasListAction) {
            modulesSet.add(p.module);
          }
        }
      });
    }

    setAuthState({
      isStaff: isStaffRole,
      allowedModules: modulesSet,
    });
  }, []);

  const filterMenu = (items: any[]) => {
    if (!isStaff) return items;
    return items.filter((item) => {
      // Always allow Dashboard and LogOut for staff
      if (item.name === "Dashboard" || item.name === "LogOut") return true;
      // For staff, hide any other item that does not have a module key
      if (!item.module) return false;
      return allowedModules.has(item.module);
    });
  };

  const handleLogout = () => {
    setShowDialog(true);
  };

  const handleOnClick = () => {
    window && localStorage.removeItem("dialog");
    // Mark that navigation was initiated from sidebar so pagination hooks
    // can reset to defaults on the destination route.
    if (typeof window !== "undefined") {
      sessionStorage.setItem("admin:paginationResetBySidebar", "1");
    }
  };

  const confirmLogout = async () => {
    try {
      await signOut(auth);
    } catch {
      // Proceed with local cleanup even if Firebase signOut fails
    }
    clearAuthToken();
    clearAdminPanelSessionStorage();
    dispatch(logoutApi());
    if (typeof window !== "undefined") {
      localStorage.removeItem("persist:admin");
    }
    setTimeout(() => {
      router.push("/");
    }, 1000);
    toast.success("Logout successful");
  };

  const genralMenu = [
    {
      name: "Dashboard",
      path: "/dashboard",
      module: undefined,
      navSVG: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          fill="currentColor"
          className="bi bi-border-all"
          viewBox="0 0 16 16"
        >
          <path d="M0 0h16v16H0zm1 1v6.5h6.5V1zm7.5 0v6.5H15V1zM15 8.5H8.5V15H15zM7.5 15V8.5H1V15z" />
        </svg>
      ),
    },
    {
      name: "User",
      path: "/User/User",
      path4: "/User/UserInfoPage",
      path2: "/User/CoinPlanHistoryPage",
      path3: "/PurchaseCoinPlanHistory",
      module: "User",
      navSVG: <UserIcon />,
      onClick: handleOnClick,
    },
    {
      name: "Ban Management",
      path: "/BanManagement",
      module: "Ban",
      navIcon: "bi bi-lock-fill",
      onClick: handleOnClick,
    },
  ];

  const giftAndRewards = [
    {
      name: "Gift Category",
      path: "/GiftCategory",
      module: "Gift Category",
      navSVG: <GiftCategory />,
      onClick: handleOnClick,
    },

    {
      name: "Gift",
      path: "/GiftPage",
      module: "Gift",
      navSVG: <Gift />,
      onClick: handleOnClick,
    },
    {
      name: "Daily CheckIn",
      path: "/DailyCheckInReward",
      module: "Daily CheckIn",
      navSVG: <DailyCheckInReward />,
      onClick: handleOnClick,
    },
  ];

  const packages = [
    {
      name: "Plan",
      path: "/Plan",
      module: "Plan",
      navSVG: <Plan />,
      onClick: handleOnClick,
    },

    {
      name: "Vip Plan Benefits",
      path: "/VipPlanPrevilage",
      module: "Vip Plan Benefits",
      navSVG: <Vipplan_benefits />,
      onClick: handleOnClick,
    },

    {
      name: "Plan History",
      path: "/PlanHistory",
      path2: "/PlanHistory/coinhistory",
      path3: "/PlanHistory/viphistory",
      module: "Plan History",
      navSVG: <PlanHistory />,
      onClick: handleOnClick,
    }
  ];

  const finance = [
    {
      name: "Withdrawal",
      path: "/WithdrawRequest",
      module: "Withdrawal",
      navSVG: <WithdrawRequest />,
      onClick: handleOnClick,
    },
  ];

  const setting = [
    {
      name: "Setting",
      path: "/Setting",
      module: "Setting",
      navSVG: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="21"
          height="21"
          fill="currentColor"
          className="bi bi-gear"
          viewBox="0 0 16 16"
        >
          <path d="M8 4.754a3.246 3.246 0 1 0 0 6.492 3.246 3.246 0 0 0 0-6.492M5.754 8a2.246 2.246 0 1 1 4.492 0 2.246 2.246 0 0 1-4.492 0" />
          <path d="M9.796 1.343c-.527-1.79-3.065-1.79-3.592 0l-.094.319a.873.873 0 0 1-1.255.52l-.292-.16c-1.64-.892-3.433.902-2.54 2.541l.159.292a.873.873 0 0 1-.52 1.255l-.319.094c-1.79.527-1.79 3.065 0 3.592l.319.094a.873.873 0 0 1 .52 1.255l-.16.292c-.892 1.64.901 3.434 2.541 2.54l.292-.159a.873.873 0 0 1 1.255.52l.094.319c.527 1.79 3.065 1.79 3.592 0l.094-.319a.873.873 0 0 1 1.255-.52l.292.16c1.64.893 3.434-.902 2.54-2.541l-.159-.292a.873.873 0 0 1 .52-1.255l.319-.094c1.79-.527 1.79-3.065 0-3.592l-.319-.094a.873.873 0 0 1-.52-1.255l.16-.292c.893-1.64-.902-3.433-2.541-2.54l-.292.159a.873.873 0 0 1-1.255-.52zm-2.633.283c.246-.835 1.428-.835 1.674 0l.094.319a1.873 1.873 0 0 0 2.693 1.115l.291-.16c.764-.415 1.6.42 1.184 1.185l-.159.292a1.873 1.873 0 0 0 1.116 2.692l.318.094c.835.246.835 1.428 0 1.674l-.319.094a1.873 1.873 0 0 0-1.115 2.693l.16.291c.415.764-.42 1.6-1.185 1.184l-.291-.159a1.873 1.873 0 0 0-2.693 1.116l-.094.318c-.246.835-1.428.835-1.674 0l-.094-.319a1.873 1.873 0 0 0-2.692-1.115l-.292.16c-.764.415-1.6-.42-1.184-1.185l.159-.291A1.873 1.873 0 0 0 1.945 8.93l-.319-.094c-.835-.246-.835-1.428 0-1.674l.319-.094A1.873 1.873 0 0 0 3.06 4.377l-.16-.292c-.415-.764.42-1.6 1.185-1.184l.292.159a1.873 1.873 0 0 0 2.692-1.115z" />
        </svg>
      ),
      onClick: handleOnClick,
    },
    {
      name: "Profile",
      path: "/adminProfile",
      module: undefined,
      navSVG: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="21"
          height="21"
          fill="currentColor"
          className="bi bi-person"
          viewBox="0 0 16 16"
        >
          <path d="M8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6m2-3a2 2 0 1 1-4 0 2 2 0 0 1 4 0m4 8c0 1-1 1-1 1H3s-1 0-1-1 1-4 6-4 6 3 6 4m-1-.004c-.001-.246-.154-.986-.832-1.664C11.516 10.68 10.289 10 8 10s-3.516.68-4.168 1.332c-.678.678-.83 1.418-.832 1.664z" />
        </svg>
      ),
      onClick: handleOnClick,
    },
    {
      name: "LogOut",
      navSVG: <LogOut />,
      module: undefined,
      onClick: handleLogout,
    },
  ];

  const reportsAndIssues = [
    {
      name: "Report Reason",
      path: "/ReportReason",
      module: "Report Reason",
      navSVG: <ReportReasonIcon />,
      onClick: handleOnClick,
    },
    {
      name: "Report",
      path: "/Report",
      module: "Report",
      navSVG: <ReportIcon />,
      onClick: handleOnClick,
    },
    {
      name: "Room list",
      path: "/VoiceRooms",
      module: "Voice Room",
      navIcon: "bi bi-mic-fill",
      onClick: handleOnClick,
    },
    {
      name: "Roles & Frames",
      path: "/RoleGrants",
      module: "User Role",
      navIcon: "bi bi-award-fill",
      onClick: handleOnClick,
    },
    {
      name: "Coin Resellers (Agent)",
      path: "/CoinSellers",
      module: "Coin Seller",
      navIcon: "bi bi-shop",
      onClick: handleOnClick,
    },
    {
      name: "Mall Items",
      path: "/MallItems",
      module: "Mall",
      navIcon: "bi bi-bag-fill",
      onClick: handleOnClick,
    },
    {
      name: "SVIP & Nobility",
      path: "/MembershipPlans",
      module: "SVIP & Nobility",
      navIcon: "bi bi-gem",
      onClick: handleOnClick,
    },
    {
      name: "Medals",
      path: "/Medals",
      module: "Medal",
      navIcon: "bi bi-trophy-fill",
      onClick: handleOnClick,
    },
    {
      name: "Moments",
      path: "/MomentsModeration",
      module: "Moment",
      navIcon: "bi bi-images",
      onClick: handleOnClick,
    },
    {
      name: "App Banners",
      path: "/Banners",
      module: "Banner",
      navIcon: "bi bi-images",
      onClick: handleOnClick,
    },
    {
      name: "Official Notices",
      path: "/Announcements",
      module: "Announcement",
      navIcon: "bi bi-megaphone-fill",
      onClick: handleOnClick,
    },
    {
      name: "BD Management",
      path: "/BdManagement",
      module: "BD",
      navIcon: "bi bi-briefcase-fill",
      onClick: handleOnClick,
    },
    {
      name: "Royal Settings",
      path: "/RoyalSettings",
      module: "Royal Settings",
      navIcon: "bi bi-sliders",
      onClick: handleOnClick,
    },
  ];

  //the app's agencies (guilds): owner + members (anchors)
  const guild = [
    { name: "Guild information", path: "/GuildInfo", module: "Family", navIcon: "bi bi-people-fill", onClick: handleOnClick },
    { name: "Agency Level", path: "/AgencyLevel", module: "Family", navIcon: "bi bi-bar-chart-steps", onClick: handleOnClick },
    { name: "Guild members", path: "/GuildMembers", module: "Family", navIcon: "bi bi-person-lines-fill", onClick: handleOnClick },
    { name: "Anchor operation record", path: "/GuildOperations", module: "Family", navIcon: "bi bi-journal-text", onClick: handleOnClick },
    { name: "Guild Earning", path: "/GuildRewards", module: "Family", navIcon: "bi bi-cash-coin", onClick: handleOnClick },
    { name: "Room Reward", path: "/GuildReward", module: "Family", navIcon: "bi bi-trophy-fill", onClick: handleOnClick },
  ];

  //User Salary: host salary policy, monthly salaries, crystal withdrawals
  const salary = [
    { name: "Salary Policy", path: "/SalaryPolicy", module: "Salary", navIcon: "bi bi-table", onClick: handleOnClick },
    { name: "Host Salary", path: "/HostSalary", module: "Salary", navIcon: "bi bi-cash-stack", onClick: handleOnClick },
    { name: "Salary User", path: "/SalaryUser", module: "Salary", navIcon: "bi bi-wallet2", onClick: handleOnClick },
    { name: "Crystal Withdraw", path: "/CrystalWithdraw", module: "Salary", navIcon: "bi bi-gem", onClick: handleOnClick },
    //under Crystal Withdraw: paying coin sellers for the crystals hosts sent them
    { name: "Seller Withdraw", path: "/SellerWithdraw", module: "Salary", navIcon: "bi bi-shop", onClick: handleOnClick },
    { name: "Seller Withdraw History", path: "/SellerWithdrawHistory", module: "Salary", navIcon: "bi bi-clock-history", onClick: handleOnClick },
  ];

  const staffManagement = [
    {
      name: "Roles",
      path: "/Role/RoleList",
      navSVG: <RoleIcon />,
      onClick: handleOnClick,
      // main admin only: staff never see role or staff management
      module: undefined,
    },
    {
      name: "Sub Admin",
      path: "/subadmin/SubAdminList",
      navSVG: <SubAdminIcon />,
      onClick: handleOnClick,
      module: undefined,
    },
  ];

  const languageManagement = [
    {
      name: "App Languages",
      path: "/appLanguages/AppLanguages",
      path2: "/appLanguages/LanguageTranslations",
      module: "App Languages",
      navSVG: (
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" className="bi bi-translate" viewBox="0 0 16 16">
          <path d="M4.545 6.714 4.11 8H3l1.862-5h1.284L8 8H6.833l-.435-1.286zm1.634-.736L5.5 3.956h-.049l-.679 2.022z" />
          <path d="M0 2a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v3h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-3H2a2 2 0 0 1-2-2zm2-1a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1zm7.138 9.995q.289.451.63.846c-.748.575-1.673 1.001-2.768 1.292.178.217.451.635.555.867 1.125-.359 2.08-.844 2.886-1.494.777.665 1.739 1.165 2.93 1.472.133-.254.414-.673.629-.89-1.125-.253-2.057-.694-2.82-1.284.681-.747 1.222-1.651 1.621-2.757H14V8h-3v1.047h.765c-.318.844-.74 1.546-1.272 2.13a6 6 0 0 1-.415-.492 2 2 0 0 1-.94.31" />
        </svg>
      ),
      onClick: handleOnClick,
    },
  ];

  //Party Rooms: room moderation and the chat emoji / sticker library
  const rooms = [
    { name: "Room list", path: "/VoiceRooms", module: "Voice Room", navIcon: "bi bi-mic-fill", onClick: handleOnClick },
    { name: "Emoji Chatroom", path: "/EmojiChatroom", module: "Voice Room", navIcon: "bi bi-emoji-smile-fill", onClick: handleOnClick },
    { name: "Chatroom Theme", path: "/ChatroomTheme", module: "Voice Room", navIcon: "bi bi-image-fill", onClick: handleOnClick },
  ];

  //every page by its name, so the groups below can reuse the definitions above
  const byName = new Map<string, any>([...genralMenu, ...giftAndRewards, ...packages, ...finance, ...setting, ...reportsAndIssues, ...guild, ...salary, ...staffManagement, ...languageManagement, ...rooms].map((i) => [i.name, i]));
  const pick = (...names: string[]) => names.map((n) => byName.get(n)).filter(Boolean);

  //the sidebar: Dashboard, then one collapsible group per area, then LogOut (Host & Agency pages are hidden)
  const groups: { key: string; title: string; icon: string; items: any[] }[] = [
    { key: "users", title: "Users", icon: "bi bi-people-fill", items: [...pick("User"), { name: "Wealth & Charm Level", path: "/UserLevel", module: "User", navIcon: "bi bi-bar-chart-line-fill", onClick: handleOnClick }, { name: "Official Verify", path: "/OfficialVerify", module: "Official Verify", navIcon: "bi bi-patch-check-fill", onClick: handleOnClick }, { name: "Account Password", path: "/AccountPassword", module: "User", navIcon: "bi bi-key-fill", onClick: handleOnClick }, ...pick("Ban Management", "Roles & Frames")] },
    { key: "guild", title: "Guild (Agency)", icon: "bi bi-buildings-fill", items: [...guild, ...pick("BD Management")] },
    { key: "salary", title: "User Salary", icon: "bi bi-cash-coin", items: salary },
    { key: "rooms", title: "Party Rooms", icon: "bi bi-mic-fill", items: rooms },
    { key: "games", title: "Games", icon: "bi bi-controller", items: [{ name: "Games", path: "/Games", module: "Games", navIcon: "bi bi-dice-5-fill", onClick: handleOnClick }] },
    { key: "store", title: "Gifts & Store", icon: "bi bi-gift-fill", items: [...giftAndRewards, ...pick("Mall Items"), { name: "Special ID", path: "/SpecialIds", module: "Mall", navIcon: "bi bi-123", onClick: handleOnClick }, ...pick("SVIP & Nobility"), { name: "Medal Center", path: "/MedalCenter", path2: "/Medals", module: "Medal", navIcon: "bi bi-award-fill", onClick: handleOnClick }, { name: "Ranking Rewards", path: "/RankRewards", module: "Mall", navIcon: "bi bi-trophy", onClick: handleOnClick }] },
    { key: "plans", title: "Coin & VIP Plans", icon: "bi bi-box-seam-fill", items: packages },
    { key: "finance", title: "Finance", icon: "bi bi-wallet-fill", items: [...finance, ...pick("Coin Resellers (Agent)")] },
    { key: "content", title: "Content", icon: "bi bi-megaphone-fill", items: [...pick("Moments", "App Banners", "Official Notices"), ...languageManagement] },
    { key: "reports", title: "Reports", icon: "bi bi-flag-fill", items: pick("Report Reason", "Report") },
    { key: "staff", title: "Staff", icon: "bi bi-person-badge-fill", items: staffManagement },
    { key: "settings", title: "Settings", icon: "bi bi-gear-fill", items: [{ name: "App Navigation", path: "/AppNavigation", module: "App Navigation", navIcon: "bi bi-menu-button-wide-fill", onClick: handleOnClick }, ...pick("Royal Settings", "Setting", "Profile")] },
  ]
    .map((g) => ({ ...g, items: filterMenu(g.items) }))
    .filter((g) => g.items.length > 0);
  const dashboard = filterMenu(pick("Dashboard"));
  const logout = filterMenu(pick("LogOut"));

  const pathsOf = (i: any) => [i.path, i.path2, i.path3, i.path4].filter(Boolean);
  const activeGroup = groups.find((g) => g.items.some((i) => pathsOf(i).includes(pathname)))?.key;

  //open groups: the one of the current page, plus any the admin opened (kept in this browser)
  const [open, setOpen] = useState<Set<string>>(new Set());
  useEffect(() => {
    let saved: string[] = [];
    try {
      saved = JSON.parse(localStorage.getItem("admin:sidebarGroups") || "[]");
    } catch {
      saved = [];
    }
    setOpen(new Set([...(Array.isArray(saved) ? saved : []), ...(activeGroup ? [activeGroup] : [])]));
  }, [activeGroup]);
  const toggle = (key: string) => {
    const next = new Set(open);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setOpen(next);
    try {
      localStorage.setItem("admin:sidebarGroups", JSON.stringify([...next]));
    } catch {
      //storage blocked: the groups still open and close
    }
  };

  const link = (res: any, indent = false) => (
    <Navigator
      key={res.path || res.name}
      name={res.name}
      path={res.path}
      path2={res.path2}
      path3={res.path3}
      path4={res.path4}
      navIcon={res.navIcon}
      navSVG={res.navSVG}
      indent={indent}
      onClick={res.onClick}
    />
  );

  return (
    <>
      <CommonDialog
        open={showDialog}
        onCancel={() => setShowDialog(false)}
        onConfirm={confirmLogout}
        text={"LogOut"}
      />
      <div className="mainSidebar">
        <SideMenuJS />
        <div className="sideBar" style={{ zIndex: 999 }}>
          <div
            style={{
              paddingLeft: "0px",
              backgroundColor: "white",
              position: "sticky",
              top: "0",
            }}
          >
            <div className="sideBarLogo">
              <div className="logo d-flex " style={{ alignItems: "center" }}>
                <div style={{ width: "50px" }}>
                  <img src={`${basePath}/images/logo.png`} width={40} height={40} alt="" />
                </div>
                <h3
                  className="cursor text-nowrap  "
                  style={{ color: "#535354", fontSize: "1.375rem" }}
                >
                  {projectName}
                </h3>
              </div>
              <i className="ri-close-line closeIcon navToggle"></i>
              <div className="blackBox navToggle"></div>
            </div>
          </div>
          {/* ======= Navigation ======= */}
          <div className="navigation side">
            <nav>
              <ul className={`mainMenu webMenu`}>
                {dashboard.map((res: any) => link(res))}

                {groups.map((g) => {
                  const isOpen = open.has(g.key);
                  const isActive = g.key === activeGroup;
                  return (
                    <React.Fragment key={g.key}>
                      <li>
                        <div
                          role="button"
                          tabIndex={0}
                          aria-expanded={isOpen}
                          onClick={() => toggle(g.key)}
                          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), toggle(g.key))}
                          className="d-flex align-items-center user-select-none"
                          style={{
                            cursor: "pointer",
                            padding: "12px 16px",
                            margin: "2px 0",
                            fontSize: 15,
                            fontWeight: 700,
                            color: isActive ? "#9F5AFF" : "#3e4a59",
                            background: isOpen ? "#f6f1ff" : "transparent",
                            borderLeft: `3px solid ${isActive ? "#9F5AFF" : "transparent"}`,
                          }}
                        >
                          <i className={g.icon} style={{ fontSize: 18, width: 22 }} />
                          <span className="ms-3 flex-grow-1 text-nowrap">{g.title}</span>
                          <span className="badge rounded-pill bg-light text-secondary border me-2" style={{ fontSize: 11 }}>{g.items.length}</span>
                          <i className={`bi bi-chevron-${isOpen ? "up" : "down"}`} style={{ fontSize: 12 }} />
                        </div>
                      </li>
                      {isOpen && g.items.map((res: any) => link(res, true))}
                    </React.Fragment>
                  );
                })}

                {logout.map((res: any) => link(res))}
              </ul>
            </nav>
          </div>
        </div>
      </div>
    </>
  );
};

export default Sidebar;

export const SideMenuJS = () => {
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    $(".subMenu").hide();

    // ============== sidemenu toggle ==================
    const handleNav = (event: any) => {
      const target = event.currentTarget;
      $(".subMenu").not($(target).next(".subMenu")).slideUp();
      $(".mainMenu i").not($(target).children("i")).removeClass("rotate90");
      $(target).next(".subMenu").slideToggle();
      $(target).children("i").toggleClass("rotate90");
    };
    $(".mainMenu.webMenu > li > a").on("click", handleNav);

    // ============== sidebar toggle ==================
    const handleSidebar = () => {
      // Sidemenu Off In Mobile Menu
      $(".subMenu").slideUp();
      $(".mainMenu i").removeClass("rotate90");
      // Mobile Menu Class
      $(".mainAdminGrid").toggleClass("webAdminGrid");
      $(".mainMenu").toggleClass("mobMenu webMenu");
      setMenu(menu ? false : true);
    };
    $(".navToggle").on("click", handleSidebar);

    return () => {
      $(".mainMenu > li > a").off("click", handleNav);
      $(".navToggle").off("click", handleSidebar);
    };
  }, [menu]);
  return null;
};
