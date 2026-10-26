import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import React, { useEffect, useMemo, useState } from "react";

// ISO 3166 country codes; names come from the browser (Intl.DisplayNames)
const COUNTRY_CODES =
  "AF AX AL DZ AS AD AO AI AQ AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BQ BA BW BR IO BN BG BF BI CV KH CM CA KY CF TD CL CN CX CC CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT VA HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU NF MK MP NO OM PK PW PS PA PG PY PE PH PN PL PT PR QA RE RO RU RW BL SH KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA GS SS ES LK SD SR SJ SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA AE GB US UM UY UZ VU VE VN VG VI WF EH YE ZM ZW XK".split(" ");

const flagOf = (cc: string) => String.fromCodePoint(...cc.split("").map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));

export const RESET_PARTS: { key: string; label: string; hint: string }[] = [
  { key: "coins", label: "Wallet coins", hint: "Coin balance to 0 (logged in coin history)" },
  { key: "diamonds", label: "Diamonds", hint: "Gift income diamonds to 0" },
  { key: "levels", label: "Wealth & charm levels", hint: "Wealth, charm, spent and recharged totals to 0" },
  { key: "profile", label: "Profile", hint: "Name to Dream<ID>, photo, bio and intro cleared" },
  { key: "password", label: "Account password", hint: "ID + password login removed until the user sets a new one" },
];

export const BAN_DURATIONS: { days: number; label: string }[] = [
  { days: 1, label: "1 day" },
  { days: 3, label: "3 days" },
  { days: 7, label: "7 days" },
  { days: 15, label: "15 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "1 year" },
  { days: 0, label: "Permanent" },
];

type Tab = "edit" | "coins" | "reset" | "ban";

type Props = {
  user: any | null; // row of the user list
  canEdit: boolean;
  canBan: boolean;
  onClose: () => void;
  onChanged: () => void; // reload the list
};

const input = { borderRadius: 22 } as const;

/** Everything an admin does to one user: profile and country, coins, data reset and bans. */
const UserManageDialog: React.FC<Props> = ({ user, canEdit, canBan, onClose, onChanged }) => {
  const [tab, setTab] = useState<Tab>("edit");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: "", gender: "", age: "", bio: "", countryCode: "" });
  const [coins, setCoins] = useState({ amount: "", action: "add" as "add" | "deduct" });
  const [parts, setParts] = useState<string[]>([]);
  const [resetNote, setResetNote] = useState("");
  const [banForm, setBanForm] = useState({ type: "account", days: 7, reason: "" });

  const countries = useMemo(() => {
    let names: Intl.DisplayNames | null = null;
    try {
      names = new Intl.DisplayNames(["en"], { type: "region" });
    } catch {
      names = null;
    }
    return COUNTRY_CODES.map((cc) => ({ cc, name: names?.of(cc) || cc })).sort((a, b) => a.name.localeCompare(b.name));
  }, []);

  useEffect(() => {
    if (!user) return;
    setTab(canEdit ? "edit" : "ban");
    const byName = countries.find((c) => c.name.toLowerCase() === String(user.country || "").toLowerCase());
    setForm({
      name: user.name || "",
      gender: String(user.gender || "").toLowerCase(),
      age: user.age ? String(user.age) : "",
      bio: user.bio || "",
      countryCode: String(user.countryCode || "").length === 2 ? String(user.countryCode).toUpperCase() : byName?.cc || "",
    });
    setCoins({ amount: "", action: "add" });
    setParts([]);
    setResetNote("");
    setBanForm({ type: "account", days: 7, reason: "" });
    // only when another user is opened; a refreshed row of the same user keeps the open tab and inputs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?._id]);

  const run = async (call: () => Promise<any>, after?: () => void) => {
    setBusy(true);
    try {
      const res: any = await call();
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        onChanged();
        after?.();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = () => {
    const body: Record<string, unknown> = { name: form.name, bio: form.bio };
    if (form.gender) body.gender = form.gender;
    if (form.age) body.age = Number(form.age);
    if (form.countryCode) body.countryCode = form.countryCode;
    run(() => apiInstanceFetch.patch(`api/admin/user/editUserProfile?userId=${user._id}`, body));
  };

  const saveCoins = () => {
    const amount = Math.round(Number(coins.amount));
    if (!amount || amount <= 0) return setToast("error", "Enter a positive amount");
    run(() => apiInstanceFetch.patch("api/admin/user/updateUserCoin", { userId: user._id, coin: amount, action: coins.action }), () => setCoins({ ...coins, amount: "" }));
  };

  const resetData = () => {
    if (!parts.length) return setToast("error", "Choose what to reset");
    if (!window.confirm(`Reset ${parts.length} item(s) of ${user.name || "this user"}? This cannot be undone.`)) return;
    run(() => apiInstanceFetch.patch("api/admin/user/resetUserData", { userId: user._id, parts, note: resetNote }), () => setParts([]));
  };

  const banUser = () =>
    run(() => apiInstanceFetch.post("api/admin/ban/create", { type: banForm.type, dreamId: user.uniqueId, days: banForm.days, reason: banForm.reason }), onClose);

  const tabs: { key: Tab; label: string; show: boolean }[] = [
    { key: "edit", label: "Edit profile", show: canEdit },
    { key: "coins", label: "Coins", show: canEdit },
    { key: "reset", label: "Reset data", show: canEdit },
    { key: "ban", label: "Ban", show: canBan },
  ];

  return (
    <Dialog open={Boolean(user)} onClose={() => !busy && onClose()} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: 4 } }}>
      <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 1.5 }}>
        {user?.image ? <img src={getImageUrl(user.image)} alt="" width={36} height={36} style={{ borderRadius: "50%", objectFit: "cover" }} /> : null}
        <span>
          {user?.name || "User"}
          <span className="d-block small text-muted fw-normal">
            ID {user?.uniqueId} · {Number(user?.coin || 0).toLocaleString()} coins{user?.isBlock ? " · Blocked" : ""}
          </span>
        </span>
        <IconButton sx={{ ml: "auto" }} onClick={onClose} aria-label="Close">
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      {user && (
        <DialogContent dividers>
          <div className="btn-group w-100 mb-3" role="tablist">
            {tabs
              .filter((t) => t.show)
              .map((t) => (
                <button key={t.key} type="button" role="tab" aria-selected={tab === t.key}
                  className={`btn btn-sm ${tab === t.key ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setTab(t.key)}>
                  {t.label}
                </button>
              ))}
          </div>

          {tab === "edit" && (
            <>
              <div className="row g-2">
                <div className="col-8">
                  <label className="form-label small fw-semibold mb-1">Name</label>
                  <input className="form-control" style={input} value={form.name} maxLength={30} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div className="col-4">
                  <label className="form-label small fw-semibold mb-1">Age</label>
                  <input className="form-control" style={input} type="number" min={13} max={100} value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} />
                </div>
              </div>
              <div className="row g-2 mt-1">
                <div className="col-4">
                  <label className="form-label small fw-semibold mb-1">Gender</label>
                  <select className="form-select" style={input} value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                    <option value="">—</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="col-8">
                  <label className="form-label small fw-semibold mb-1">Country</label>
                  <select className="form-select" style={input} value={form.countryCode} onChange={(e) => setForm({ ...form, countryCode: e.target.value })}>
                    <option value="">— keep current ({user.country || "none"}) —</option>
                    {countries.map((c) => (
                      <option key={c.cc} value={c.cc}>
                        {flagOf(c.cc)} {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="form-label small fw-semibold mb-1 mt-2">Bio</label>
              <textarea className="form-control" rows={2} maxLength={200} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
              <button className="btn btn-primary w-100 mt-3" style={input} disabled={busy} onClick={saveProfile}>
                {busy ? "Saving…" : "Save profile"}
              </button>
            </>
          )}

          {tab === "coins" && (
            <>
              <p className="small text-muted mb-2">
                Current wallet: <strong>{Number(user.coin || 0).toLocaleString()}</strong> coins. Every change is saved in the user&apos;s coin history.
              </p>
              <div className="btn-group w-100 mb-2" role="group">
                {(["add", "deduct"] as const).map((a) => (
                  <button key={a} type="button" className={`btn btn-sm ${coins.action === a ? (a === "add" ? "btn-success" : "btn-danger") : "btn-outline-secondary"}`}
                    onClick={() => setCoins({ ...coins, action: a })}>
                    {a === "add" ? "Add coins" : "Deduct coins"}
                  </button>
                ))}
              </div>
              <input className="form-control" style={input} type="number" min={1} placeholder="Coins" value={coins.amount} onChange={(e) => setCoins({ ...coins, amount: e.target.value })} />
              <button className={`btn w-100 mt-3 ${coins.action === "add" ? "btn-success" : "btn-danger"}`} style={input} disabled={busy} onClick={saveCoins}>
                {busy ? "Saving…" : coins.action === "add" ? "Add coins" : "Deduct coins"}
              </button>
            </>
          )}

          {tab === "reset" && (
            <>
              <p className="small text-muted mb-2">Choose what to reset for this user. It cannot be undone.</p>
              {RESET_PARTS.map((p) => (
                <div className="form-check mb-2" key={p.key}>
                  <input className="form-check-input" type="checkbox" id={`reset-${p.key}`} checked={parts.includes(p.key)}
                    onChange={(e) => setParts(e.target.checked ? [...parts, p.key] : parts.filter((x) => x !== p.key))} />
                  <label className="form-check-label" htmlFor={`reset-${p.key}`}>
                    <span className="fw-semibold">{p.label}</span>
                    <span className="d-block small text-muted">{p.hint}</span>
                  </label>
                </div>
              ))}
              <div className="form-check mb-2">
                <input className="form-check-input" type="checkbox" id="reset-all" checked={parts.length === RESET_PARTS.length}
                  onChange={(e) => setParts(e.target.checked ? RESET_PARTS.map((p) => p.key) : [])} />
                <label className="form-check-label fw-semibold" htmlFor="reset-all">Select all</label>
              </div>
              <input className="form-control" style={input} maxLength={200} placeholder="Reason (optional)" value={resetNote} onChange={(e) => setResetNote(e.target.value)} />
              <button className="btn btn-danger w-100 mt-3" style={input} disabled={busy || !parts.length} onClick={resetData}>
                {busy ? "Resetting…" : "Reset selected data"}
              </button>
            </>
          )}

          {tab === "ban" && (
            <>
              <div className="btn-group w-100 mb-2" role="group">
                {[
                  { key: "account", label: "Account" },
                  { key: "device", label: "Device" },
                  { key: "ip", label: "IP" },
                ].map((t) => (
                  <button key={t.key} type="button" className={`btn btn-sm ${banForm.type === t.key ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setBanForm({ ...banForm, type: t.key })}>
                    {t.label} ban
                  </button>
                ))}
              </div>
              <p className="small text-muted mb-2">
                {banForm.type === "account"
                  ? "The user is logged out and cannot use the app."
                  : banForm.type === "device"
                    ? "Nobody can log in or sign up from this user's phone."
                    : "Nobody can use the app from this user's last network (IP)."}
              </p>
              <label className="form-label small fw-semibold mb-1">Duration</label>
              <select className="form-select mb-2" style={input} value={banForm.days} onChange={(e) => setBanForm({ ...banForm, days: Number(e.target.value) })}>
                {BAN_DURATIONS.map((d) => (
                  <option key={d.days} value={d.days}>{d.label}</option>
                ))}
              </select>
              <input className="form-control" style={input} maxLength={300} placeholder="Reason" value={banForm.reason} onChange={(e) => setBanForm({ ...banForm, reason: e.target.value })} />
              <button className="btn btn-danger w-100 mt-3" style={input} disabled={busy} onClick={banUser}>
                {busy ? "Banning…" : "Ban"}
              </button>
              <p className="small text-muted mt-2 mb-0">All bans are listed in Ban Management, where they can be revised or unlocked.</p>
            </>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
};

export default UserManageDialog;
