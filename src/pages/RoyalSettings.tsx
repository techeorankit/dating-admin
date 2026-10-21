import RootLayout from "@/component/layout/Layout";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { useRouter } from "next/router";
import React, { useEffect, useState } from "react";

type Prize = { label: string; coins: number; weight: number };

const NUMBER_FIELDS: { key: string; label: string; help?: string }[] = [
  { key: "giftDiamondPercent", label: "Diamonds for gift receivers (%)", help: "Non-host users receive this % of a voice-room gift's value as diamonds." },
  { key: "coinsPerDiamond", label: "Coins per diamond", help: "Exchange rate when users swap diamonds for coins." },
  { key: "minExchangeDiamonds", label: "Minimum diamonds per exchange" },
  { key: "familyCreateCoins", label: "Cost to create a family (coins)", help: "0 = free" },
  { key: "cpInviteCoins", label: "Cost of a CP invitation (coins)", help: "0 = free" },
  { key: "bdCommissionPercent", label: "BD commission (%)", help: "Shown to BDs as an estimate; payouts are settled manually." },
  { key: "wheelDailySpins", label: "Free lucky-wheel spins per day" },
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
        } else setToast("error", res?.message || "Could not load settings");
      })
      .catch((e: any) => setToast("error", e?.message || "Could not load settings"));
  }, []);

  const totalWeight = prizes.reduce((s, p) => s + (Number(p.weight) || 0), 0);
  const expected = totalWeight > 0 ? prizes.reduce((s, p) => s + (Number(p.coins) || 0) * (Number(p.weight) || 0), 0) / totalWeight : 0;

  const save = async () => {
    setSaving(true);
    try {
      const body: Record<string, any> = { wheelEnabled: Boolean(form.wheelEnabled), wheelPrizes: prizes };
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
