import { basePath } from "@/utils/config";
import Navigator from "@/extra/Navigator";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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

import Agency from "@/assets/images/Agency";
import Host from "@/assets/images/host";
import HostRequest from "@/assets/images/hostRequest";
import Impression from "@/assets/images/impression";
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

  const hostAndAgency = [
    {
      name: "Agency",
      path: "/Agency",
      path2: "/Host/AgencyWiseHost",
      module: "Agency",
      navSVG: <Agency />,
      onClick: handleOnClick,
    },
    {
      name: "Host",
      path: "/Host",
      path2: "/Host/HostInfoPage",
      path3: "/Host/HostHistoryPage",
      module: "Host",
      navSVG: <Host />,
      onClick: handleOnClick,
    },
    {
      name: "Host Request",
      path: "/HostRequest",
      path2: "/HostProfile",
      module: "Host Request",
      navSVG: <HostRequest />,
    },
    {
      name: "Host Tags",
      path: "/Impression",
      module: "Host Tags",
      navSVG: <Impression />,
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

  // const screen = typeof window !== "undefined" && window;

  // const webSize = $(screen).width();

  const visibleGeneral = filterMenu(genralMenu);
  const visibleHostAndAgency = filterMenu(hostAndAgency);
  const visibleGuild = filterMenu(guild);
  const visibleSalary = filterMenu(salary);
  const visibleStaffManagement = filterMenu(staffManagement);
  const visibleLanguageManagement = filterMenu(languageManagement);
  const visibleGiftAndRewards = filterMenu(giftAndRewards);
  const visiblePackages = filterMenu(packages);
  const visibleFinance = filterMenu(finance);
  const visibleSetting = filterMenu(setting);
  const visibleReportsAndIssues = filterMenu(reportsAndIssues);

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
              // borderRight : "1px solid #e7e7e7"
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
            <nav
            // style={{ marginBottom: "30px" }}
            >
              {/* About */}
              <ul
                className={`mainMenu webMenu`}
              >
                {visibleGeneral.length > 0 && (
                  <p className="navTitle">General</p>
                )}

                {visibleGeneral.map((res: any, i: any) => {
                  return (
                    <>
                      <Navigator
                        name={res?.name}
                        path={res?.path}
                        path2={res?.path2}
                        path3={res?.path3}
                        path4={res?.path4}
                        navIcon={res?.navIcon}
                        navSVG={res?.navSVG}
                        onClick={res?.onClick && res?.onClick}
                      >
                        {res?.subMenu && (
                          <ul className={`subMenu`}>
                            <span className="subhead">{res?.name}</span>
                            {res?.subMenu?.map((subMenu: any) => {
                              return (
                                <Navigator
                                  name={subMenu.subName}
                                  path={subMenu.subPath}
                                  onClick={subMenu.onClick}
                                  key={subMenu.subPath}
                                />
                              );
                            })}
                          </ul>
                        )}
                      </Navigator>
                    </>
                  );
                })}

                {visibleHostAndAgency.length > 0 && (
                  <p className="navTitle">Host & Agency</p>
                )}

                {visibleHostAndAgency.map((res: any, i: any) => {
                  return (
                    <>
                      <Navigator
                        name={res?.name}
                        path={res?.path}
                        path2={res?.path2}
                        path3={res?.path3}
                        path4={res?.path4}
                        navIcon={res?.navIcon}
                        navSVG={res?.navSVG}
                        onClick={res?.onClick && res?.onClick}
                      >
                        {res?.subMenu && (
                          <ul className={`subMenu`}>
                            <span className="subhead">{res?.name}</span>
                            {res?.subMenu?.map((subMenu: any) => {
                              return (
                                <Navigator
                                  name={subMenu.subName}
                                  path={subMenu.subPath}
                                  onClick={subMenu.onClick}
                                  key={subMenu.subPath}
                                />
                              );
                            })}
                          </ul>
                        )}
                      </Navigator>
                    </>
                  );
                })}

                {visibleGuild.length > 0 && <p className="navTitle">Guild (Agency)</p>}

                {visibleGuild.map((res: any) => (
                  <Navigator key={res.path} name={res.name} path={res.path} navIcon={res.navIcon} onClick={res.onClick} />
                ))}

                {visibleSalary.length > 0 && <p className="navTitle">User Salary</p>}

                {visibleSalary.map((res: any) => (
                  <Navigator key={res.path} name={res.name} path={res.path} navIcon={res.navIcon} onClick={res.onClick} />
                ))}

                {visibleStaffManagement.length > 0 && (
                  <p className="navTitle">STAFF MANAGEMENT</p>
                )}

                {visibleStaffManagement.map((res: any, i: any) => {
                  return (
                    <>
                      <Navigator
                        name={res?.name}
                        path={res?.path}
                        path2={res?.path2}
                        path3={res?.path3}
                        path4={res?.path4}
                        navIcon={res?.navIcon}
                        navSVG={res?.navSVG}
                        onClick={res?.onClick && res?.onClick}
                      >
                        {res?.subMenu && (
                          <ul className={`subMenu`}>
                            <span className="subhead">{res?.name}</span>
                            {res?.subMenu?.map((subMenu: any) => {
                              return (
                                <Navigator
                                  name={subMenu.subName}
                                  path={subMenu.subPath}
                                  onClick={subMenu.onClick}
                                  key={subMenu.subPath}
                                />
                              );
                            })}
                          </ul>
                        )}
                      </Navigator>
                    </>
                  );
                })}

                {visibleLanguageManagement.length > 0 && (
                  <p className="navTitle">Language Management</p>
                )}

                {visibleLanguageManagement.map((res: any, i: any) => {
                  return (
                    <>
                      <Navigator
                        name={res?.name}
                        path={res?.path}
                        path2={res?.path2}
                        path3={res?.path3}
                        path4={res?.path4}
                        navIcon={res?.navIcon}
                        navSVG={res?.navSVG}
                        onClick={res?.onClick && res?.onClick}
                      >
                        {res?.subMenu && (
                          <ul className={`subMenu`}>
                            <span className="subhead">{res?.name}</span>
                            {res?.subMenu?.map((subMenu: any) => {
                              return (
                                <Navigator
                                  name={subMenu.subName}
                                  path={subMenu.subPath}
                                  onClick={subMenu.onClick}
                                  key={subMenu.subPath}
                                />
                              );
                            })}
                          </ul>
                        )}
                      </Navigator>
                    </>
                  );
                })}

                {visibleGiftAndRewards.length > 0 && (
                  <p className="navTitle">Gift & Rewards</p>
                )}

                {visibleGiftAndRewards.map((res: any, i: any) => {
                  return (
                    <>
                      <Navigator
                        name={res?.name}
                        path={res?.path}
                        path2={res?.path2}
                        path3={res?.path3}
                        path4={res?.path4}
                        navIcon={res?.navIcon}
                        navSVG={res?.navSVG}
                        onClick={res?.onClick && res?.onClick}
                      >
                        {res?.subMenu && (
                          <ul className={`subMenu`}>
                            <span className="subhead">{res?.name}</span>
                            {res?.subMenu?.map((subMenu: any) => {
                              return (
                                <Navigator
                                  name={subMenu.subName}
                                  path={subMenu.subPath}
                                  onClick={subMenu.onClick}
                                  key={subMenu.subPath}
                                />
                              );
                            })}
                          </ul>
                        )}
                      </Navigator>
                    </>
                  );
                })}

                {visiblePackages.length > 0 && (
                  <p className="navTitle">Packages</p>
                )}

                {visiblePackages.map((res: any, i: any) => {
                  return (
                    <>
                      <Navigator
                        name={res?.name}
                        path={res?.path}
                        path2={res?.path2}
                        path3={res?.path3}
                        path4={res?.path4}
                        navIcon={res?.navIcon}
                        navSVG={res?.navSVG}
                        onClick={res?.onClick && res?.onClick}
                      >
                        {res?.subMenu && (
                          <ul className={`subMenu`}>
                            <span className="subhead">{res?.name}</span>
                            {res?.subMenu?.map((subMenu: any) => {
                              return (
                                <Navigator
                                  name={subMenu.subName}
                                  path={subMenu.subPath}
                                  onClick={subMenu.onClick}
                                  key={subMenu.subPath}
                                />
                              );
                            })}
                          </ul>
                        )}
                      </Navigator>
                    </>
                  );
                })}

                {visibleFinance.length > 0 && (
                  <p className="navTitle">Finance</p>
                )}

                {visibleFinance.map((res: any, i: any) => {
                  return (
                    <>
                      <Navigator
                        name={res?.name}
                        path={res?.path}
                        path2={res?.path2}
                        path3={res?.path3}
                        path4={res?.path4}
                        navIcon={res?.navIcon}
                        navSVG={res?.navSVG}
                        onClick={res?.onClick && res?.onClick}
                      >
                        {res?.subMenu && (
                          <ul className={`subMenu`}>
                            <span className="subhead">{res?.name}</span>
                            {res?.subMenu?.map((subMenu: any) => {
                              return (
                                <Navigator
                                  name={subMenu.subName}
                                  path={subMenu.subPath}
                                  onClick={subMenu.onClick}
                                  key={subMenu.subPath}
                                />
                              );
                            })}
                          </ul>
                        )}
                      </Navigator>
                    </>
                  );
                })}
                {visibleReportsAndIssues.length > 0 && (
                  <p className="navTitle">Reports &amp; Issues</p>
                )}

                {visibleReportsAndIssues.map((res: any, i: any) => {
                  return (
                    <>
                      <Navigator
                        name={res?.name}
                        path={res?.path}
                        navIcon={res?.navIcon}
                        navSVG={res?.navSVG}
                        onClick={res?.onClick && res?.onClick}
                      >
                        {res?.subMenu && (
                          <ul className={`subMenu`}>
                            <span className="subhead">{res?.name}</span>
                            {res?.subMenu?.map((subMenu: any) => {
                              return (
                                <Navigator
                                  name={subMenu.subName}
                                  path={subMenu.subPath}
                                  onClick={subMenu.onClick}
                                  key={subMenu.subPath}
                                />
                              );
                            })}
                          </ul>
                        )}
                      </Navigator>
                    </>
                  );
                })}

                {visibleSetting.length > 0 && (
                  <p className="navTitle">Setting</p>
                )}

                {visibleSetting.map((res: any, i: any) => {
                  return (
                    <>
                      <Navigator
                        name={res?.name}
                        path={res?.path}
                        navIcon={res?.navIcon}
                        navSVG={res?.navSVG}
                        onClick={res?.onClick && res?.onClick}
                      >
                        {res?.subMenu && (
                          <ul className={`subMenu`}>
                            <span className="subhead">{res?.name}</span>
                            {res?.subMenu?.map((subMenu: any) => {
                              return (
                                <Navigator
                                  name={subMenu.subName}
                                  path={subMenu.subPath}
                                  onClick={subMenu.onClick}
                                  key={subMenu.subPath}
                                />
                              );
                            })}
                          </ul>
                        )}
                      </Navigator>
                    </>
                  );
                })}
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
