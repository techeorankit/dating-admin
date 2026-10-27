import { getImageUrl } from "@/utils/getImageUrl";
import React from "react";

// rewards shared by Room Reward levels and the Room owner / Room host tiers

export type RewardType = "coins" | "giftbox" | "medal" | "frame" | "entry" | "vehicle" | "bubble" | "headwear" | "special_id";
export type Reward = { type: RewardType; coins?: number; minCoins?: number; maxCoins?: number; itemId?: string; medalId?: string; days?: number; name?: string; image?: string; missing?: boolean };
export type RewardForm = { type: RewardType; coins: string; minCoins: string; maxCoins: string; itemId: string; medalId: string; days: string };
export type Option = { _id: string; name: string; image?: string; isActive?: boolean };
export type Options = { items: Partial<Record<RewardType, Option[]>>; medals: Option[] };

export const ITEM_TYPES: RewardType[] = ["frame", "entry", "vehicle", "bubble", "headwear", "special_id"];
export const TYPE_LABEL: Record<RewardType, string> = {
  coins: "Coins",
  giftbox: "Gift box",
  medal: "Medal",
  frame: "Room frame",
  entry: "Entry effect",
  vehicle: "Vehicle",
  bubble: "Chat bubble",
  headwear: "Headwear",
  special_id: "Special ID",
};
export const TYPE_ICON: Record<RewardType, string> = { coins: "🪙", giftbox: "🎁", medal: "🏅", frame: "🖼️", entry: "✨", vehicle: "🚗", bubble: "💬", headwear: "👑", special_id: "🆔" };
const hasArt = (t: RewardType) => t === "medal" || ITEM_TYPES.includes(t);

export const blankReward = (type: RewardType = "coins"): RewardForm => ({ type, coins: "500", minCoins: "100", maxCoins: "1000", itemId: "", medalId: "", days: type === "medal" || ITEM_TYPES.includes(type) ? "30" : "3" });

export const toForm = (r: Reward): RewardForm => ({
  type: r.type,
  coins: String(r.coins || ""),
  minCoins: String(r.minCoins || ""),
  maxCoins: String(r.maxCoins || ""),
  itemId: r.itemId || "",
  medalId: r.medalId || "",
  days: String(r.days ?? ""),
});

export const toPayload = (r: RewardForm) =>
  r.type === "coins"
    ? { type: r.type, coins: r.coins }
    : r.type === "giftbox"
      ? { type: r.type, minCoins: r.minCoins, maxCoins: r.maxCoins }
      : r.type === "medal"
        ? { type: r.type, medalId: r.medalId, days: r.days }
        : { type: r.type, itemId: r.itemId, days: r.days };

export const rewardText = (r: Reward) =>
  r.type === "coins"
    ? `${(r.coins || 0).toLocaleString()} coins`
    : r.type === "giftbox"
      ? `Gift box ${(r.minCoins || 0).toLocaleString()}–${(r.maxCoins || 0).toLocaleString()} coins`
      : `${r.name || TYPE_LABEL[r.type]} · ${r.type === "medal" && !r.days ? "permanent" : `${r.days} day(s)`}`;

/** the square tile the app shows: picture and "30 Days" / "* 5000" under it */
export const RewardTile = ({ r }: { r: Reward }) => (
  <div className="text-center" style={{ width: 84 }} title={`${TYPE_LABEL[r.type]}: ${rewardText(r)}`}>
    <div
      className="d-flex align-items-center justify-content-center rounded"
      style={{ width: 84, height: 84, background: "linear-gradient(160deg,#a8461b,#7a2a0c)", border: `2px solid ${r.missing ? "#dc3545" : "#f5b942"}` }}
    >
      {hasArt(r.type) && r.image ? (
        <img src={getImageUrl(r.image)} alt="" style={{ maxWidth: 70, maxHeight: 70, objectFit: "contain" }} />
      ) : (
        <span style={{ fontSize: 36 }}>{TYPE_ICON[r.type]}</span>
      )}
    </div>
    <div className="small fw-semibold mt-1" style={{ color: "#b35c00" }}>
      {r.type === "coins" ? `* ${(r.coins || 0).toLocaleString()}` : r.type === "giftbox" ? `${(r.minCoins || 0).toLocaleString()}-${(r.maxCoins || 0).toLocaleString()}` : r.type === "medal" && !r.days ? "Permanent" : `${r.days} Days`}
    </div>
    <div className="text-muted text-truncate" style={{ fontSize: 10 }}>{r.type === "coins" || r.type === "giftbox" ? TYPE_LABEL[r.type] : r.name}</div>
  </div>
);

/** add / change / remove up to 10 rewards */
export const RewardEditor = ({ rewards, onChange, options }: { rewards: RewardForm[]; onChange: (list: RewardForm[]) => void; options: Options }) => {
  const set = (i: number, patch: Partial<RewardForm>) => onChange(rewards.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <>
      <div className="d-flex align-items-center mt-3 mb-2 flex-wrap gap-2">
        <span className="fw-semibold">Rewards</span>
        <div className="ms-auto d-flex flex-wrap gap-1">
          {(Object.keys(TYPE_LABEL) as RewardType[]).map((t) => (
            <button key={t} type="button" className="btn btn-sm btn-outline-secondary" disabled={rewards.length >= 10} onClick={() => onChange([...rewards, blankReward(t)])}>
              {TYPE_ICON[t]} + {TYPE_LABEL[t]}
            </button>
          ))}
        </div>
      </div>
      {rewards.length === 0 && <div className="small text-danger mb-2">Add at least one reward.</div>}
      {rewards.map((r, i) => {
        const list = r.type === "medal" ? options.medals : options.items[r.type] || [];
        const chosen = list.find((o) => o._id === (r.type === "medal" ? r.medalId : r.itemId));
        return (
          <div key={i} className="border rounded p-2 mb-2 d-flex flex-wrap align-items-end gap-2">
            <div style={{ width: 160 }}>
              <label className="form-label small mb-1">Type</label>
              <select className="form-select form-select-sm" value={r.type} onChange={(e) => set(i, blankReward(e.target.value as RewardType))}>
                {(Object.keys(TYPE_LABEL) as RewardType[]).map((t) => (
                  <option key={t} value={t}>{TYPE_ICON[t]} {TYPE_LABEL[t]}</option>
                ))}
              </select>
            </div>
            {r.type === "coins" && (
              <div style={{ width: 160 }}>
                <label className="form-label small mb-1">Coins</label>
                <input className="form-control form-control-sm" type="number" min={1} value={r.coins} onChange={(e) => set(i, { coins: e.target.value })} />
              </div>
            )}
            {r.type === "giftbox" && (
              <>
                <div style={{ width: 130 }}>
                  <label className="form-label small mb-1">Min coins</label>
                  <input className="form-control form-control-sm" type="number" min={1} value={r.minCoins} onChange={(e) => set(i, { minCoins: e.target.value })} />
                </div>
                <div style={{ width: 130 }}>
                  <label className="form-label small mb-1">Max coins</label>
                  <input className="form-control form-control-sm" type="number" min={1} value={r.maxCoins} onChange={(e) => set(i, { maxCoins: e.target.value })} />
                </div>
                <div className="small text-muted pb-1">Random amount in this range</div>
              </>
            )}
            {hasArt(r.type) && (
              <>
                <div style={{ minWidth: 220, flex: 1 }}>
                  <label className="form-label small mb-1">{r.type === "medal" ? "Medal" : `${TYPE_LABEL[r.type]} (Mall)`}</label>
                  <select className="form-select form-select-sm" value={r.type === "medal" ? r.medalId : r.itemId} onChange={(e) => set(i, r.type === "medal" ? { medalId: e.target.value } : { itemId: e.target.value })}>
                    <option value="">Choose…</option>
                    {list.map((o) => (
                      <option key={o._id} value={o._id}>{o.name}{o.isActive === false ? " (not on sale)" : ""}</option>
                    ))}
                  </select>
                  {list.length === 0 && <div className="small text-danger">None yet — add one in {r.type === "medal" ? "Medals" : "Mall"} first.</div>}
                </div>
                {chosen?.image && <img src={getImageUrl(chosen.image)} alt="" width={36} height={36} style={{ objectFit: "contain" }} />}
                <div style={{ width: 110 }}>
                  <label className="form-label small mb-1">Days</label>
                  <input className="form-control form-control-sm" type="number" min={r.type === "medal" ? 0 : 1} value={r.days} onChange={(e) => set(i, { days: e.target.value })} />
                </div>
                {r.type === "medal" && <div className="small text-muted pb-1">0 = permanent</div>}
              </>
            )}
            <button type="button" className="btn btn-sm btn-outline-danger ms-auto" onClick={() => onChange(rewards.filter((_, k) => k !== i))} aria-label="Remove reward"><i className="bi bi-x-lg" /></button>
          </div>
        );
      })}
    </>
  );
};
