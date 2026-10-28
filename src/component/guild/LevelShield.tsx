import { getImageUrl } from "@/utils/getImageUrl";
import React from "react";

/** the shield the app draws when a level has no badge picture */
export const LevelShield = ({ name, color, badge, size = 44 }: { name: string; color: string; badge?: string; size?: number }) =>
  badge ? (
    <img src={getImageUrl(badge)} alt="" width={size} height={size} style={{ objectFit: "contain" }} />
  ) : (
    <span
      className="d-inline-flex align-items-center justify-content-center fw-bold text-white"
      style={{ width: size, height: size, fontSize: size * 0.42, background: `linear-gradient(160deg, ${color}, #3a1a00)`, clipPath: "polygon(50% 0, 100% 18%, 92% 72%, 50% 100%, 8% 72%, 0 18%)", textShadow: "0 1px 2px #0008" }}
    >
      {name}
    </span>
  );
