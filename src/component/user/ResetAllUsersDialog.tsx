import { apiInstanceFetch } from "@/utils/ApiInstance";
import { setToast } from "@/utils/toastServices";
import { RESET_PARTS } from "@/component/user/UserManageDialog";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import React, { useState } from "react";

const PHRASE = "RESET ALL";

/**
 * Resets the data of every real user at once (the demo rooms' cast is left alone). Main admin only; the button
 * works after typing RESET ALL. Each user can still be reset alone from Manage → Reset data.
 */
const ResetAllUsersDialog = ({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) => {
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const close = () => {
    if (busy) return;
    setTyped("");
    setNote("");
    onClose();
  };

  const run = async () => {
    if (typed.trim() !== PHRASE) return;
    setBusy(true);
    try {
      const res: any = await apiInstanceFetch.patch("api/admin/user/resetAllUsers", { confirm: typed.trim(), note, parts: RESET_PARTS.map((p) => p.key) });
      setToast(res?.status ? "success" : "error", res?.message || "Done");
      if (res?.status) {
        setTyped("");
        setNote("");
        onDone();
        onClose();
      }
    } catch (e: any) {
      setToast("error", e?.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: 3 } }}>
      <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center", color: "#dc3545" }}>
        Reset all users
        <IconButton sx={{ ml: "auto" }} onClick={close} aria-label="Close"><CloseIcon /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <div className="alert alert-danger small py-2">
          This resets the data of <b>every user</b> in the app at once and <b>cannot be undone</b>. Demo room accounts are left alone. To reset one user only, use <b>Manage → Reset data</b> on that user.
        </div>
        <ul className="small mb-3 ps-3">
          {RESET_PARTS.map((p) => (
            <li key={p.key} className="mb-1">
              <span className="fw-semibold">{p.label}</span>
              <span className="text-muted"> — {p.hint}</span>
            </li>
          ))}
        </ul>
        <input className="form-control mb-2" maxLength={200} placeholder="Reason (optional, saved in coin history)" value={note} onChange={(e) => setNote(e.target.value)} />
        <label className="form-label small fw-semibold mb-1">Type {PHRASE} to confirm</label>
        <input className="form-control" value={typed} placeholder={PHRASE} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        <button className="btn btn-danger w-100 mt-3" disabled={busy || typed.trim() !== PHRASE} onClick={run}>
          {busy ? "Resetting all users…" : "Reset all users"}
        </button>
      </DialogContent>
    </Dialog>
  );
};

export default ResetAllUsersDialog;
