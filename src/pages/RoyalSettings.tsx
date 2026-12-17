import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { getImageUrl } from "@/utils/getImageUrl";
import { useRouter } from "next/router";
import React, { useEffect, useMemo, useState } from "react";
import countriesData from "@/api/countries.json";

type Prize = { label: string; coins: number; weight: number };
type CpReward = { rank: number; role: "recipient" | "originator"; items: string[]; days: number; coins: number };
type ItemOption = { _id: string; name: string; image: string; category: string; isActive: boolean };
type StarReward = { list: "giving" | "receiving"; rank: number; items: string[]; days: number; coins: number };
type GiftOption = { _id: string; image: string; coin: number };
type RoomCountry = { key: string; name: string; code: string; flag: string };

const STAR_SLOTS: { list: "giving" | "receiving"; rank: number }[] = (["giving", "receiving"] as const).flatMap((list) => [1, 2, 3].map((rank) => ({ list, rank })));

const CP_SLOTS: { rank: number; role: "recipient" | "originator" }[] = [1, 2, 3].flatMap((rank) => [
  { rank, role: "recipient" as const },
  { rank, role: "originator" as const },
]);

const NUMBER_FIELDS: { key: string; label: string; help?: string }[] = [
  { key: "giftDiamondPercent", label: "Diamonds for gift receivers (%)", help: "Non-host users receive this % of a voice-room gift's value as diamonds." },
  { key: "coinsPerDiamond", label: "Coins per diamond", help: "Exchange rate when users swap diamonds for coins." },
  { key: "minExchangeDiamonds", label: "Minimum diamonds per exchange" },
  { key: "familyCreateCoins", label: "Cost to create a family (coins)", help: "0 = free" },
  { key: "cpInviteCoins", label: "Cost of a CP invitation (coins)", help: "0 = free" },
  { key: "bdCommissionPercent", label: "BD commission (%)", help: "Shown to BDs as an estimate; payouts are settled manually." },
  { key: "bdAgencyCommission", label: "Commission of agencies BDs open in the app (%)" },
  { key: "bdAgencyMinMembers", label: "Member IDs needed to open an agency", help: "BD Center form minimum (default 3)." },
  { key: "wheelDailySpins", label: "Free lucky-wheel spins per day" },
  { key: "referralCoins", label: "Invite reward (coins per new user)", help: "Paid to the inviter when a new account enters their code." },
  { key: "referralWindowDays", label: "Days a new user can enter an invite code" },
];

const TEXT_FIELDS: { key: string; label: string; help?: string }[] = [
  { key: "ownerWhatsapp", label: "Owner WhatsApp (digits with country code)", help: "e.g. 916372495258" },
  { key: "ownerTelegram", label: "Owner Telegram username" },
  { key: "ownerEmail", label: "Owner email" },
  { key: "ownerNote", label: "Owner contact note" },
  { key: "bdApplyNote", label: "Text on the 'Become a BD' screen" },
];

const RoyalSettings = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const [form, setForm] = useState<Record<string, any>>({});
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [cpRewards, setCpRewards] = useState<CpReward[]>([]);
  const [itemOptions, setItemOptions] = useState<ItemOption[]>([]);
  const [starRewards, setStarRewards] = useState<StarReward[]>([]);
  const [giftOptions, setGiftOptions] = useState<GiftOption[]>([]);
  const [starGiftIds, setStarGiftIds] = useState<string[]>([]);
  const [roomCountries, setRoomCountries] = useState<RoomCountry[]>([]);
  const [addCountry, setAddCountry] = useState("");
  //every country of the world, A–Z, for the "add a tab" picker
  const worldCountries = useMemo(
    () =>
      (countriesData as { name?: { common?: string }; cca2?: string; flag?: string }[])
        .map((c) => ({ key: String(c?.name?.common || "").toLowerCase(), name: String(c?.name?.common || ""), code: String(c?.cca2 || ""), flag: String(c?.flag || "") }))
        .filter((c) => c.name)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [],
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!canSee("Royal Settings")) router.push("/not-authorized");
  }, [canSee, router]);

  useEffect(() => {
    apiInstanceFetch
      .get("api/admin/royal/settings")
      .then((res: any) => {
        if (res?.status) {
          setForm(res.data || {});
          setPrizes(res.data?.wheelPrizes || []);
          setItemOptions(res.data?.cpItemOptions || []);
          setGiftOptions(res.data?.giftOptions || []);
          setStarGiftIds((res.data?.starGiftIds || []).map(String));
          setRoomCountries(res.data?.roomCountries || []);
          setStarRewards(
            STAR_SLOTS.map((slot) => {
              const r = (res.data?.starRewards || []).find((x: StarReward) => x.rank === slot.rank && x.list === slot.list);
              return { ...slot, items: (r?.items || []).map(String), days: r?.days || 7, coins: r?.coins || 0 };
            }),
          );
          setCpRewards(
            CP_SLOTS.map((slot) => {
              const r = (res.data?.cpRewards || []).find((x: CpReward) => x.rank === slot.rank && x.role === slot.role);
              return { ...slot, items: (r?.items || []).map(String), days: r?.days || 7, coins: r?.coins || 0 };
            }),
          );
        } else setToast("error", res?.message || "Could not load settings");
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load settings"));
  }, []);

  const totalWeight = prizes.reduce((s, p) => s + (Number(p.weight) || 0), 0);
  const expected = totalWeight > 0 ? prizes.reduce((s, p) => s + (Number(p.coins) || 0) * (Number(p.weight) || 0), 0) / totalWeight : 0;

  const save = async () => {
    setSaving(true);
    try {
      const body: Record<string, any> = { wheelEnabled: Boolean(form.wheelEnabled), wheelPrizes: prizes, cpRewards, cpRules: form.cpRules ?? "", starRewards, starGiftIds, starRules: form.starRules ?? "", roomCountries };
      for (const f of [...NUMBER_FIELDS, ...TEXT_FIELDS]) body[f.key] = form[f.key] ?? "";
      const res = await apiInstanceFetch.patch("api/admin/royal/settings", body);
      setToast(res?.status ? "success" : "error", res?.message || "Done");
    } catch (e: any) {
      setToast("error", e?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const editable = can("Royal Settings", "Edit");

  return (
    <div className="userPage">
      <Title name="Royal Settings" />
      <div className="card p-3 shadow-sm mb-4">
        <h6>Economy, family & CP</h6>
        <div className="row g-3">
          {NUMBER_FIELDS.map((f) => (
            <div className="col-12 col-md-4" key={f.key}>
              <label className="form-label small">{f.label}</label>
              <input className="form-control" type="number" min={0} disabled={!editable} value={form[f.key] ?? ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
              {f.help && <div className="form-text">{f.help}</div>}
            </div>
          ))}
        </div>
      </div>

      <div className="card p-3 shadow-sm mb-4">
        <h6>Owner contact & BD</h6>
        <div className="row g-3">
          {TEXT_FIELDS.map((f) => (
            <div className="col-12 col-md-6" key={f.key}>
              <label className="form-label small">{f.label}</label>
              <input className="form-control" disabled={!editable} value={form[f.key] ?? ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
              {f.help && <div className="form-text">{f.help}</div>}
            </div>
          ))}
        </div>
      </div>

      <div className="card p-3 shadow-sm mb-4">
        <h6>Chatroom country tabs</h6>
        <p className="text-muted small mb-2">
          Tabs of the chatroom list in the app: <strong>Hot</strong>, <strong>New</strong> and <strong>🌐 Global</strong> are always there, then these countries in this order.
          A room shows under its country (the owner&apos;s country when it was made; change it in Voice Room → Room list → Revise).
          Global shows rooms set to Global and rooms of countries without a tab.
        </p>
        <table className="table table-sm align-middle mb-2" style={{ maxWidth: 560 }}>
          <thead>
            <tr>
              <th>Flag</th>
              <th>Country</th>
              <th>Tab label</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr className="table-light">
              <td>🌐</td>
              <td>Global</td>
              <td className="small text-muted">always shown</td>
              <td />
            </tr>
            {roomCountries.map((c, i) => (
              <tr key={c.key}>
                <td style={{ fontSize: 20 }}>{c.flag}</td>
                <td>{c.name}</td>
                <td className="small">{c.flag} {c.code || c.name}</td>
                <td className="text-end text-nowrap">
                  {editable && (
                    <>
                      <button className="btn btn-sm btn-light border me-1" disabled={i === 0} aria-label={`Move ${c.name} up`}
                        onClick={() => setRoomCountries(roomCountries.map((x, j) => (j === i - 1 ? roomCountries[i] : j === i ? roomCountries[i - 1] : x)))}>↑</button>
                      <button className="btn btn-sm btn-light border me-1" disabled={i === roomCountries.length - 1} aria-label={`Move ${c.name} down`}
                        onClick={() => setRoomCountries(roomCountries.map((x, j) => (j === i + 1 ? roomCountries[i] : j === i ? roomCountries[i + 1] : x)))}>↓</button>
                      <button className="btn btn-sm btn-outline-danger" aria-label={`Remove ${c.name}`} onClick={() => setRoomCountries(roomCountries.filter((_, j) => j !== i))}>✕</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {editable && roomCountries.length < 30 && (
          <div className="d-flex gap-2" style={{ maxWidth: 560 }}>
            <select className="form-select form-select-sm" aria-label="Country to add" value={addCountry} onChange={(e) => setAddCountry(e.target.value)}>
              <option value="">Choose a country…</option>
              {worldCountries
                .filter((c) => !roomCountries.some((r) => r.key === c.key))
                .map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.flag} {c.name}
                  </option>
                ))}
            </select>
            <button
              className="btn btn-sm btn-outline-secondary text-nowrap"
              disabled={!addCountry}
              onClick={() => {
                const c = worldCountries.find((x) => x.key === addCountry);
                if (c) setRoomCountries([...roomCountries, c]);
                setAddCountry("");
              }}
            >
              + Add tab
            </button>
          </div>
        )}
        <div className="form-text">Saved with &quot;Save settings&quot; below; the app picks it up the next time the chatroom list opens.</div>
      </div>

      <div className="card p-3 shadow-sm mb-4">
        <div className="d-flex align-items-center gap-3">
          <h6 className="mb-0">Lucky wheel</h6>
          <label className="form-check-label">
            <input className="form-check-input me-1" type="checkbox" disabled={!editable} checked={Boolean(form.wheelEnabled)} onChange={(e) => setForm({ ...form, wheelEnabled: e.target.checked })} />
            Enabled
          </label>
        </div>
        <p className="text-muted small mt-2 mb-2">
          Free daily spins — users never stake coins. Chance of a prize = its weight ÷ total weight. Average payout per spin: <strong>{expected.toFixed(1)} coins</strong>.
        </p>
        <table className="table table-sm align-middle">
          <thead>
            <tr>
              <th>Label on wheel</th>
              <th>Coins</th>
              <th>Weight</th>
              <th>Chance</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {prizes.map((p, i) => (
              <tr key={i}>
                <td>
                  <input className="form-control form-control-sm" disabled={!editable} value={p.label} onChange={(e) => setPrizes(prizes.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                </td>
                <td>
                  <input className="form-control form-control-sm" type="number" min={0} disabled={!editable} value={p.coins} onChange={(e) => setPrizes(prizes.map((x, j) => (j === i ? { ...x, coins: Number(e.target.value) } : x)))} />
                </td>
                <td>
                  <input className="form-control form-control-sm" type="number" min={0} disabled={!editable} value={p.weight} onChange={(e) => setPrizes(prizes.map((x, j) => (j === i ? { ...x, weight: Number(e.target.value) } : x)))} />
                </td>
                <td className="small">{totalWeight > 0 ? `${((100 * (Number(p.weight) || 0)) / totalWeight).toFixed(1)}%` : "—"}</td>
                <td>
                  {editable && prizes.length > 2 && (
                    <button className="btn btn-sm btn-outline-danger" onClick={() => setPrizes(prizes.filter((_, j) => j !== i))}>
                      ✕
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {editable && prizes.length < 12 && (
          <button className="btn btn-sm btn-outline-secondary" onClick={() => setPrizes([...prizes, { label: "10", coins: 10, weight: 1 }])}>
            + Add prize
          </button>
        )}
      </div>

      <div className="card p-3 shadow-sm mb-4">
        <h6>CP weekly rewards</h6>
        <p className="text-muted small mb-2">
          Every Monday the top 3 couples of the past week receive these automatically. Recipient = the partner who accepted the CP, originator = the one who invited.
          Items go to the Bag for the given number of days.
        </p>
        <div className="row g-3">
          {cpRewards.map((r, idx) => (
            <div className="col-12 col-lg-6" key={`${r.rank}-${r.role}`}>
              <div className="border rounded p-2 h-100">
                <div className="fw-semibold mb-2">
                  TOP{r.rank} · {r.role === "recipient" ? "Recipient" : "Originator"}
                </div>
                <div className="d-flex flex-wrap gap-2 mb-2" style={{ maxHeight: 180, overflowY: "auto" }}>
                  {itemOptions.map((o) => {
                    const on = r.items.includes(o._id);
                    return (
                      <button
                        type="button"
                        key={o._id}
                        disabled={!editable}
                        title={`${o.name} (${o.category}${o.isActive ? "" : ", reward only"})`}
                        className={`btn btn-sm ${on ? "btn-primary" : "btn-outline-secondary"} d-flex align-items-center gap-1`}
                        onClick={() => setCpRewards(cpRewards.map((x, j) => (j === idx ? { ...x, items: on ? x.items.filter((i) => i !== o._id) : [...x.items, o._id] } : x)))}
                      >
                        {o.image && <img src={getImageUrl(o.image)} alt="" width={22} height={22} style={{ objectFit: "contain" }} />}
                        <span className="small">{o.name}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="d-flex gap-2">
                  <label className="small">
                    Days
                    <input className="form-control form-control-sm" type="number" min={1} max={365} disabled={!editable} value={r.days}
                      onChange={(e) => setCpRewards(cpRewards.map((x, j) => (j === idx ? { ...x, days: Number(e.target.value) } : x)))} />
                  </label>
                  <label className="small">
                    Coins
                    <input className="form-control form-control-sm" type="number" min={0} disabled={!editable} value={r.coins}
                      onChange={(e) => setCpRewards(cpRewards.map((x, j) => (j === idx ? { ...x, coins: Number(e.target.value) } : x)))} />
                  </label>
                </div>
              </div>
            </div>
          ))}
        </div>
        <label className="form-label small mt-3">CP Rank rules (shown in the app)</label>
        <textarea className="form-control" rows={4} disabled={!editable} value={form.cpRules ?? ""} onChange={(e) => setForm({ ...form, cpRules: e.target.value })} />
      </div>

      <div className="card p-3 shadow-sm mb-4">
        <h6>Weekly Star</h6>
        <p className="text-muted small mb-2">
          Pick the two star gifts of the week (leave empty to rotate one cheap and one premium gift automatically). A change applies to the running week.
          The top 3 senders (Gift giving) and receivers (Gift receiving) get these rewards every Monday.
        </p>
        <div className="d-flex flex-wrap gap-2 mb-3" style={{ maxHeight: 200, overflowY: "auto" }}>
          {giftOptions.map((g) => {
            const on = starGiftIds.includes(g._id);
            return (
              <button
                type="button"
                key={g._id}
                disabled={!editable || (!on && starGiftIds.length >= 2)}
                className={`btn btn-sm ${on ? "btn-primary" : "btn-outline-secondary"} d-flex align-items-center gap-1`}
                onClick={() => setStarGiftIds(on ? starGiftIds.filter((i) => i !== g._id) : [...starGiftIds, g._id])}
              >
                {g.image && <img src={getImageUrl(g.image)} alt="" width={24} height={24} style={{ objectFit: "contain" }} />}
                <span className="small">{g.coin} coins</span>
              </button>
            );
          })}
        </div>
        <div className="row g-3">
          {starRewards.map((r, idx) => (
            <div className="col-12 col-lg-6" key={`${r.list}-${r.rank}`}>
              <div className="border rounded p-2 h-100">
                <div className="fw-semibold mb-2">
                  TOP{r.rank} · {r.list === "giving" ? "Gift giving" : "Gift receiving"}
                </div>
                <div className="d-flex flex-wrap gap-2 mb-2" style={{ maxHeight: 180, overflowY: "auto" }}>
                  {itemOptions.map((o) => {
                    const on = r.items.includes(o._id);
                    return (
                      <button
                        type="button"
                        key={o._id}
                        disabled={!editable}
                        title={`${o.name} (${o.category})`}
                        className={`btn btn-sm ${on ? "btn-primary" : "btn-outline-secondary"} d-flex align-items-center gap-1`}
                        onClick={() => setStarRewards(starRewards.map((x, j) => (j === idx ? { ...x, items: on ? x.items.filter((i) => i !== o._id) : [...x.items, o._id] } : x)))}
                      >
                        {o.image && <img src={getImageUrl(o.image)} alt="" width={22} height={22} style={{ objectFit: "contain" }} />}
                        <span className="small">{o.name}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="d-flex gap-2">
                  <label className="small">
                    Days
                    <input className="form-control form-control-sm" type="number" min={1} max={365} disabled={!editable} value={r.days}
                      onChange={(e) => setStarRewards(starRewards.map((x, j) => (j === idx ? { ...x, days: Number(e.target.value) } : x)))} />
                  </label>
                  <label className="small">
                    Coins
                    <input className="form-control form-control-sm" type="number" min={0} disabled={!editable} value={r.coins}
                      onChange={(e) => setStarRewards(starRewards.map((x, j) => (j === idx ? { ...x, coins: Number(e.target.value) } : x)))} />
                  </label>
                </div>
              </div>
            </div>
          ))}
        </div>
        <label className="form-label small mt-3">Weekly Star rules (shown in the app)</label>
        <textarea className="form-control" rows={4} disabled={!editable} value={form.starRules ?? ""} onChange={(e) => setForm({ ...form, starRules: e.target.value })} />
      </div>

      {editable && (
        <button className="btn btn-primary mb-5" disabled={saving} onClick={save}>
          {saving ? "Saving…" : "Save settings"}
        </button>
      )}
    </div>
  );
};

RoyalSettings.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default RoyalSettings;
