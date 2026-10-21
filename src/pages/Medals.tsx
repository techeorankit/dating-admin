import RootLayout from "@/component/layout/Layout";
import CatalogueManager from "@/component/royal/CatalogueManager";
import Title from "@/extra/Title";
import { usePermission } from "@/context/PermissionContext";
import { apiInstanceFetch } from "@/utils/ApiInstance";
import { getImageUrl } from "@/utils/getImageUrl";
import { setToast } from "@/utils/toastServices";
import { useRouter } from "next/router";
import React, { useEffect, useState } from "react";

const METRICS = ["manual", "checkin_days", "gift_coins_sent", "gift_coins_received", "recharge_coins", "followers", "moments_posted", "voice_room_gifts"];

const Medals = () => {
  const router = useRouter();
  const { can, canSee } = usePermission();
  const [medals, setMedals] = useState<any[]>([]);
  const [uniqueId, setUniqueId] = useState("");
  const [medalId, setMedalId] = useState("");
  const [days, setDays] = useState("");

  useEffect(() => {
    if (!canSee("Medal")) router.push("/not-authorized");
  }, [canSee, router]);

  useEffect(() => {
    apiInstanceFetch
      .get("api/admin/royal/medal/list?start=1&limit=100")
      .then((res: any) => res?.status && setMedals(res.data || []))
      .catch(() => {});
  }, []);

  const award = async (revoke: boolean) => {
    if (!uniqueId.trim() || !medalId) {
      setToast("error", "User ID and medal are required");
      return;
    }
    try {
      const res = await apiInstanceFetch.post(`api/admin/royal/medal/${revoke ? "revoke" : "award"}`, { uniqueId: uniqueId.trim(), medalId, days: days || undefined });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    }
  };

  return (
    <div className="userPage">
      <Title name="Medals" />
      <p className="text-muted small">
        Automatic medals unlock when the chosen counter reaches the threshold (counted from real activity). &quot;manual&quot; medals are only given here by the team.
      </p>

      {can("Medal", "Create") && (
        <div className="card p-3 mb-4 shadow-sm">
          <h6>Give or remove a medal</h6>
          <div className="row g-2 align-items-end">
            <div className="col-12 col-md-3">
              <label className="form-label small">User ID</label>
              <input className="form-control" value={uniqueId} onChange={(e) => setUniqueId(e.target.value)} />
            </div>
            <div className="col-12 col-md-4">
              <label className="form-label small">Medal</label>
              <select className="form-select" value={medalId} onChange={(e) => setMedalId(e.target.value)}>
                <option value="">Select medal</option>
                {medals.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name} ({m.category})
                  </option>
                ))}
              </select>
            </div>
            <div className="col-6 col-md-2">
              <label className="form-label small">Days (empty = medal default)</label>
              <input className="form-control" type="number" min={1} value={days} onChange={(e) => setDays(e.target.value)} />
            </div>
            <div className="col-6 col-md-3 d-flex gap-2">
              <button className="btn btn-primary w-100" onClick={() => award(false)}>
                Give
              </button>
              <button className="btn btn-outline-danger w-100" onClick={() => award(true)}>
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      <CatalogueManager
        endpoint="api/admin/royal/medal"
        entityName="medal"
        canCreate={can("Medal", "Create")}
        canEdit={can("Medal", "Edit")}
        canDelete={can("Medal", "Delete")}
        filter={{ key: "category", label: "Category", options: ["mission", "special", "activity"] }}
        fields={[
          { key: "name", label: "Name", type: "text", required: true },
          { key: "category", label: "Category", type: "select", options: ["mission", "special", "activity"], required: true },
          { key: "metric", label: "Unlocks from", type: "select", options: METRICS, required: true, help: "manual = admin only" },
          { key: "threshold", label: "Threshold", type: "number", defaultValue: 0 },
          { key: "validDays", label: "Valid days (0 = permanent)", type: "number", defaultValue: 0 },
          { key: "sort", label: "Sort order", type: "number", defaultValue: 0 },
          { key: "image", label: "Medal image", type: "file", accept: "image/*" },
          { key: "description", label: "Description", type: "list" },
          { key: "isActive", label: "Active", type: "checkbox", defaultValue: true },
        ]}
        columns={[
          { label: "Image", render: (r) => (r.image ? <img src={getImageUrl(r.image)} alt="" height={44} /> : "—") },
          { label: "Name", render: (r) => <span className="fw-semibold">{r.name}</span> },
          { label: "Category", render: (r) => r.category },
          { label: "Rule", render: (r) => (r.metric === "manual" ? "Given by admin" : `${r.metric} ≥ ${r.threshold}`) },
          { label: "Validity", render: (r) => (r.validDays ? `${r.validDays} days` : "Permanent") },
        ]}
      />
    </div>
  );
};

Medals.getLayout = function getLayout(page: React.ReactNode) {
  return <RootLayout>{page}</RootLayout>;
};

export default Medals;
