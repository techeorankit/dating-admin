import RootLayout from "@/component/layout/Layout";
import CatalogueManager from "@/component/royal/CatalogueManager";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { getImageUrl } from "@/utils/getImageUrl";
import { useRouter } from "next/router";
import React, { useEffect } from "react";

const CATEGORIES = ["frame", "vehicle", "entry", "bubble", "headwear", "special_id"];

const MallItems = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  useEffect(() => {
    if (!canSee("Mall")) router.push("/not-authorized");
  }, [canSee, router]);

  return (
    <div className="userPage">
      <Title name="Mall Items" />
      <p className="text-muted small">Avatar frames, vehicles, entry effects, chat bubbles, headwear and special IDs (the item name is the ID, e.g. 888888) users can buy with coins (for themselves or as a gift). Prices are per period. To send an item to someone, enter their Dream ID in <b>Send to user</b> while adding or editing it.</p>
      <CatalogueManager
        endpoint="api/admin/royal/storeItem"
        entityName="item"
        canCreate={can("Mall", "Create")}
        canEdit={can("Mall", "Edit")}
        canDelete={can("Mall", "Delete")}
        filter={{ key: "category", label: "Category", options: CATEGORIES }}
        fields={[
          { key: "category", label: "Category", type: "select", options: CATEGORIES, required: true },
          { key: "name", label: "Name", type: "text", required: true },
          { key: "price", label: "Price (coins)", type: "number", required: true },
          { key: "durationDays", label: "Duration (days)", type: "number", defaultValue: 7 },
          { key: "sort", label: "Sort order", type: "number", defaultValue: 0 },
          { key: "image", label: "Preview image", type: "file", accept: "image/*" },
          { key: "animation", label: "Animation (SVGA / Lottie JSON)", type: "file", accept: ".svga,.json" },
          { key: "vipOnly", label: "VIP only", type: "checkbox" },
          { key: "isFeatured", label: "Featured", type: "checkbox" },
          { key: "isActive", label: "Active", type: "checkbox", defaultValue: true },
          { key: "giveTo", label: "Send to user (Dream ID, optional)", type: "text", help: "Saving also puts this item in that user's bag for free (worn if they wear nothing of this kind). Leave empty to only save the item." },
          { key: "giveDays", label: "Days for that user (optional)", type: "number", help: "Empty = the item's duration." },
        ]}
        columns={[
          { label: "Preview", render: (r) => (r.image ? <img src={getImageUrl(r.image)} alt="" height={44} /> : "—") },
          { label: "Name", render: (r) => <span className="fw-semibold">{r.name}</span> },
          { label: "Category", render: (r) => r.category },
          { label: "Price", render: (r) => `${r.price} coins / ${r.durationDays} d` },
          { label: "Flags", render: (r) => [r.vipOnly && "VIP", r.isFeatured && "Featured"].filter(Boolean).join(", ") || "—" },
        ]}
      />
    </div>
  );
};

MallItems.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default MallItems;
