import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { fmtTime } from "@/component/guild/GuildUi";
import { useRouter } from "next/router";
import React, { useEffect, useState } from "react";

type Account = { _id: string; name: string; image: string; uniqueId: string; specialId: string; loginType: number; isBlock: boolean; hasPassword: boolean; passwordSetAt: string | null; canLogin: boolean };

const LOGIN: Record<number, string> = { 1: "Apple", 2: "Google", 3: "Quick", 4: "Mobile", 5: "Email", 6: "Facebook" };
const strong = (p: string) => p.length >= 6 && p.length <= 64 && /[A-Za-z]/.test(p) && /[0-9]/.test(p);

/**
 * Users → Account Password: in the app a user can log in with their Dream ID (or special ID) and a password.
 * Find a user, see whether a password is set, set / reset it (e.g. a forgotten password) or remove it.
 */
const AccountPassword = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const editable = can("User", "Edit");
  const [dreamId, setDreamId] = useState("");
  const [account, setAccount] = useState<Account | null>(null);
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!canSee("User")) router.push("/not-authorized");
  }, [canSee, router]);

  const find = async () => {
    if (!dreamId.trim()) return;
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.get(`api/admin/royal/accountPassword?dreamId=${encodeURIComponent(dreamId.trim())}`);
      if (res?.status) setAccount(res.data);
      else {
        setAccount(null);
        setToast("error", res?.message || "Not found");
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const call = async (path: string, body: any) => {
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.patch(path, body);
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setAccount(res.data);
        setPw("");
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const id = account ? account.specialId || account.uniqueId : "";
  const save = () => {
    if (!account) return;
    if (!strong(pw)) return setToast("error", "Use 6 to 64 characters with letters and numbers.");
    call("api/admin/royal/accountPassword", { dreamId: account.uniqueId, newPassword: pw });
  };
  const clear = () => account && window.confirm(`Remove the password of ID ${id}? ID login stops until a new one is set.`) && call("api/admin/royal/accountPassword/clear", { dreamId: account.uniqueId });

  return (
    <div className="userPage">
      <Title name="Account Password" />
      <p className="small text-muted mb-3">
        In the app, users can log in with their <b>Dream ID</b> (or special ID) and a <b>password</b>. New users set it when they sign up; others set it in <i>Me → Account &amp; Password</i>.
        Here you can set or reset a user&apos;s password (for example when they forget it) — tell the user the new password; they can change it in the app.
      </p>

      <div className="card shadow-sm p-3 mb-3" style={{ maxWidth: 640 }}>
        <div className="d-flex gap-2">
          <input className="form-control" placeholder="Dream ID or special ID" value={dreamId} onChange={(e) => setDreamId(e.target.value)} onKeyDown={(e) => e.key === "Enter" && find()} />
          <button className="btn btn-primary" disabled={busy || !dreamId.trim()} onClick={find}>
            Search
          </button>
        </div>
      </div>

      {account && (
        <div className="card shadow-sm p-3 mb-3" style={{ maxWidth: 640 }}>
          <div className="d-flex align-items-center gap-3 mb-3">
            <img src={getImageUrl(account.image) || ""} alt="" width={52} height={52} className="rounded-circle" style={{ objectFit: "cover", background: "#eee" }} />
            <div className="flex-grow-1">
              <div className="fw-bold">{account.name}</div>
              <div className="small text-muted">
                ID: {account.uniqueId}
                {account.specialId ? ` · Special ID: ${account.specialId}` : ""} · signed up with {LOGIN[account.loginType] || "—"}
              </div>
            </div>
            <span className={`badge ${account.hasPassword ? "bg-success" : "bg-secondary"}`}>{account.hasPassword ? "Password set" : "No password"}</span>
          </div>
          {account.hasPassword && account.passwordSetAt && <div className="small text-muted mb-2">Last set: {fmtTime(account.passwordSetAt)}</div>}
          {account.isBlock && <div className="alert alert-warning py-2 small">This user is blocked: login is refused until unblocked.</div>}
          {!account.canLogin ? (
            <div className="alert alert-warning py-2 small mb-0">This account has no linked sign-in, so it cannot use password login.</div>
          ) : (
            editable && (
              <>
                <label className="form-label small fw-semibold mb-1">{account.hasPassword ? "New password (reset)" : "Set a password"}</label>
                <div className="input-group mb-1">
                  <input type={show ? "text" : "password"} className="form-control" autoComplete="new-password" maxLength={64} value={pw} onChange={(e) => setPw(e.target.value)} />
                  <button className="btn btn-outline-secondary" type="button" onClick={() => setShow(!show)}>
                    {show ? "Hide" : "Show"}
                  </button>
                </div>
                <div className={`small mb-3 ${pw && !strong(pw) ? "text-danger" : "text-muted"}`}>6 to 64 characters, with letters and numbers. A reset also lifts a lock after wrong passwords.</div>
                <div className="d-flex gap-2">
                  <button className="btn btn-primary" disabled={busy || !pw} onClick={save}>
                    {account.hasPassword ? "Reset password" : "Set password"}
                  </button>
                  {account.hasPassword && (
                    <button className="btn btn-outline-danger" disabled={busy} onClick={clear}>
                      Remove password
                    </button>
                  )}
                </div>
              </>
            )
          )}
        </div>
      )}
    </div>
  );
};

AccountPassword.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default AccountPassword;
