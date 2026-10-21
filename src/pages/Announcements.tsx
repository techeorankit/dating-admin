import RootLayout from "@/component/layout/Layout";
import CatalogueManager from "@/component/royal/CatalogueManager";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { getImageUrl } from "@/utils/getImageUrl";
import { useRouter } from "next/router";
import React, { useEffect } from "react";

const LABELS: Record<string, string> = { notice: "Official Notice", service: "Official Service", agency: "Agency Responsibility" };

const Announcements = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  useEffect(() => {
    if (!canSee("Announcement")) router.push("/not-authorized");
  }, [canSee, router]);

  return (
    <div className="userPage">
      <Title name="Official Notices" />
      <p className="text-muted small">Shown in the app&apos;s Messages tab under Official Notice, Official Service and Agency Responsibility. Add a link (for example a WhatsApp support URL) to show an Open button.</p>
      <CatalogueManager
        endpoint="api/admin/royal/announcement"
        entityName="notice"
        canCreate={can("Announcement", "Create")}
        canEdit={can("Announcement", "Edit")}
        canDelete={can("Announcement", "Delete")}
        filter={{ key: "category", label: "Section", options: ["notice", "service", "agency"] }}
        fields={[
          { key: "category", label: "Section", type: "select", options: ["notice", "service", "agency"], required: true },
          { key: "title", label: "Title", type: "text", required: true },
          { key: "sort", label: "Sort order", type: "number", defaultValue: 0 },
          { key: "body", label: "Message", type: "list" },
          { key: "link", label: "Link (optional)", type: "text" },
          { key: "image", label: "Image (optional)", type: "file", accept: "image/*" },
          { key: "isActive", label: "Visible", type: "checkbox", defaultValue: true },
        ]}
        columns={[
          { label: "Section", render: (r) => LABELS[r.category] || r.category },
          { label: "Title", render: (r) => <span className="fw-semibold">{r.title}</span> },
          { label: "Message", render: (r) => <span className="small">{String(r.body || "").slice(0, 120)}</span> },
          { label: "Image", render: (r) => (r.image ? <img src={getImageUrl(r.image)} alt="" height={36} /> : "—") },
        ]}
      />
    </div>
  );
};

Announcements.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default Announcements;
