"use client";

import QRCode from "qrcode";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "../../ui/icon";
import { api, ApiError } from "../api";
import { useEditor } from "../store";

/** Takes a PNG of the visible room view (the canvas keeps its drawing buffer for this). */
function snapshot(): string | null {
  const canvas = document.querySelector<HTMLCanvasElement>(".editor-stage canvas");
  try {
    return canvas?.toDataURL("image/png") ?? null;
  } catch {
    return null;
  }
}

/** Read-only link + QR code for the seller, and a snapshot of the room with the item placed. */
export function ShareDialog({ onClose }: { onClose: () => void }) {
  const projectId = useEditor((s) => s.projectId);
  const name = useEditor((s) => s.name);
  const [link, setLink] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [image] = useState(() => snapshot());

  // Desktop app: a room lives on this computer, so sharing publishes a copy to the web version first.
  const [desktop, setDesktop] = useState<"unknown" | "no" | "ready" | "needs-signin">("unknown");
  const [publishing, setPublishing] = useState(false);

  const create = useCallback(async () => {
    if (!projectId) return;
    setError(null);
    setPublishing(true);
    try {
      const { shareToken, shareUrl } = await api.shareProject(projectId);
      const url = shareUrl ?? `${window.location.origin}/shared/${shareToken}`;
      setQr(await QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: "#201F20", light: "#FFFFFF" } }));
      setLink(url);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't create a share link");
    } finally {
      setPublishing(false);
    }
  }, [projectId]);

  useEffect(() => {
    let live = true;
    api
      .status()
      .then((s) => {
        if (!live) return;
        const mode = s.webShare ?? "off";
        setDesktop(mode === "off" ? "no" : mode);
        if (mode === "off") return void create();
        // Already shared from this computer: show the same link and QR code again, nothing is uploaded.
        if (projectId && s.webUrl) {
          api
            .getProject(projectId)
            .then(async (p) => {
              if (!live || !p.shareToken) return;
              const url = `${s.webUrl}/shared/${p.shareToken}`;
              const code = await QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: "#201F20", light: "#FFFFFF" } });
              if (!live) return;
              setLink(url);
              setQr(code);
            })
            .catch(() => {});
        }
      })
      .catch(() => live && setError("Couldn't check the sharing settings"));
    return () => {
      live = false;
    };
  }, [create, projectId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Copy failed. Select the link and copy it manually.");
    }
  };

  const fileBase = (name.trim() || "muat-room").replace(/[^\w-]+/g, "-").toLowerCase();

  return (
    <div className="flow-overlay" role="dialog" aria-modal="true" aria-label="Share this room">
      <div className="flow-panel share-panel">
        <header className="flow-panel__header">
          <div>
            <span className="eyebrow">Confirm with the seller</span>
            <h2>Share this room</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close">
            <Icon name="x" />
          </button>
        </header>
        <div className="share-body">
          <div className="share-link">
            <p>
              {desktop === "no" || desktop === "unknown"
                ? "Anyone with the link sees a read-only copy of this room: the walls, the doorway and exactly where each item goes. It updates as you edit."
                : "Anyone with the link or QR code sees a read-only copy of this room, in the web version of Muat and in the desktop app. Nothing leaves this computer until you press the button. The link stays the same and keeps working, and publishing again updates the room it shows."}
            </p>
            {(desktop === "ready" || desktop === "needs-signin") && (
              <button className="app-button app-button--primary" type="button" onClick={create} disabled={publishing || desktop === "needs-signin"}>
                {publishing ? "Publishing…" : link ? "Update the shared room (same link)" : "Publish a copy and get the link"}
              </button>
            )}
            {desktop === "needs-signin" && <p className="form-error">Sign in to your web account in Settings first.</p>}
            {error && <p className="form-error">{error}</p>}
            <label>
              <span>Share link</span>
              <div className="share-link__row">
                <input readOnly value={link ?? (desktop === "ready" || desktop === "needs-signin" ? "Not published yet" : "Creating link…")} onFocus={(e) => e.currentTarget.select()} />
                <button className="app-button app-button--primary" type="button" onClick={copy} disabled={!link}>
                  {copied ? "Copied" : "Copy link"}
                </button>
              </div>
            </label>
            {link && (
              <a className="app-button app-button--secondary" href={link} target="_blank" rel="noreferrer">
                Open shared view <Icon name="arrow" size={16} />
              </a>
            )}
            {image && (
              <div className="share-snapshot">
                {/* A data: URL from the canvas; next/image adds nothing here. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt="Snapshot of the current room view" />
                <a className="app-button app-button--ghost" href={image} download={`${fileBase}.png`}>
                  Download snapshot
                </a>
              </div>
            )}
          </div>
          <div className="share-qr">
            {qr ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qr} alt="QR code for the share link" />
                <b>Scan to open this room</b>
                <small>Show it at the store counter, or print it.</small>
                <a className="app-button app-button--ghost" href={qr} download={`${fileBase}-qr.png`}>
                  Download QR
                </a>
              </>
            ) : (
              <div className="share-qr__loading" aria-live="polite">
                {error ? "No link" : desktop === "ready" || desktop === "needs-signin" ? "Publish to get a QR code" : "Creating QR…"}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
