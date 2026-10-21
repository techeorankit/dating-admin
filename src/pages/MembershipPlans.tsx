import RootLayout from "@/component/layout/Layout";
import CatalogueManager from "@/component/royal/CatalogueManager";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { getImageUrl } from "@/utils/getImageUrl";
import { useRouter } from "next/router";
import React, { useEffect } from "react";

const MembershipPlans = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  useEffect(() => {
    if (!canSee("SVIP & Nobility")) router.push("/not-authorized");
  }, [canSee, router]);

  return (
    <div className="userPage">
      <Title name="SVIP & Nobility Plans" />
      <p className="text-muted small">
        Nobility ranks (Earl → Emperor) and SVIP levels bought with coins. A higher level replaces a lower one; renewing the same level extends it. Keep daily coins well below price ÷ days so a plan
        never pays for itself.
      </p>
      <CatalogueManager
        endpoint="api/admin/royal/membershipTier"
        entityName="plan"
        canCreate={can("SVIP & Nobility", "Create")}
        canEdit={can("SVIP & Nobility", "Edit")}
        canDelete={can("SVIP & Nobility", "Delete")}
        filter={{ key: "type", label: "Type", options: ["nobility", "svip"] }}
        fields={[
          { key: "type", label: "Type", type: "select", options: ["nobility", "svip"], required: true },
          { key: "level", label: "Level (1 = lowest)", type: "number", required: true },
          { key: "name", label: "Name", type: "text", required: true },
          { key: "price", label: "Price (coins)", type: "number", required: true },
          { key: "durationDays", label: "Duration (days)", type: "number", defaultValue: 30 },
          { key: "dailyCoins", label: "Free coins per day", type: "number", defaultValue: 0 },
          { key: "badgeImage", label: "Badge image", type: "file", accept: "image/*" },
          { key: "privileges", label: "Privileges (comma separated)", type: "list", help: "Shown to users, e.g. Nameplate, Noble medal, Exclusive list" },
          { key: "isActive", label: "Active", type: "checkbox", defaultValue: true },
        ]}
        columns={[
          { label: "Badge", render: (r) => (r.badgeImage ? <img src={getImageUrl(r.badgeImage)} alt="" height={44} /> : "—") },
          { label: "Plan", render: (r) => <span className="fw-semibold">{r.name}</span> },
          { label: "Type / level", render: (r) => `${r.type} · L${r.level}` },
          { label: "Price", render: (r) => `${r.price} coins / ${r.durationDays} d` },
          { label: "Daily coins", render: (r) => r.dailyCoins || "—" },
          { label: "Privileges", render: (r) => <span className="small">{(r.privileges || []).join(", ")}</span> },
        ]}
      />
    </div>
  );
};

MembershipPlans.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default MembershipPlans;
