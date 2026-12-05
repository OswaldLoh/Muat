"use client";

import { useEffect, type ReactNode } from "react";

/**
 * Confirmation modal for destructive actions, in the app's dialog style (`.flow-overlay` +
 * `.confirm-panel`, as for deleting a room). Use it instead of `window.confirm`. Cancel has focus
 * first; Esc and Cancel close it unless the action is running; errors show inside the panel.
 */
export function ConfirmDialog({
  eyebrow,
  title,
  children,
  confirmLabel,
  busyLabel,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  busyLabel: string;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return (
    <div className="flow-overlay" role="alertdialog" aria-modal="true" aria-label={title} aria-describedby="confirm-dialog-text">
      <div className="confirm-panel">
        <span className="eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
        <p id="confirm-dialog-text">{children}</p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="confirm-panel__actions">
          <button className="app-button app-button--secondary" type="button" onClick={onCancel} disabled={busy} autoFocus>
            Cancel
          </button>
          <button className="app-button app-button--danger" type="button" onClick={onConfirm} disabled={busy}>
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
