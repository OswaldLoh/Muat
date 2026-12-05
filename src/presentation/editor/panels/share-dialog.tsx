"use client";

import QRCode from "qrcode";
import { useCallback, useEffect, useState } from "react";
import { useT } from "../../i18n/provider";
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
  const t = useT();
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
      setError(e instanceof ApiError ? e.message : t("share.createFailed"));
    } finally {
      setPublishing(false);
    }
  }, [projectId, t]);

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
      .catch(() => live && setError(t("share.checkFailed")));
    return () => {
      live = false;
    };
  }, [create, projectId, t]);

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
      setError(t("share.copyFailed"));
    }
  };

  const fileBase = (name.trim() || "muat-room").replace(/[^\w-]+/g, "-").toLowerCase();

  return (
    <div className="flow-overlay" role="dialog" aria-modal="true" aria-label={t("share.aria")}>
      <div className="flow-panel share-panel">
        <header className="flow-panel__header">
          <div>
            <span className="eyebrow">{t("share.eyebrow")}</span>
            <h2>{t("share.title")}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t("share.close")}>
            <Icon name="x" />
          </button>
        </header>
        <div className="share-body">
          <div className="share-link">
            <p>
              {desktop === "no" || desktop === "unknown"
                ? t("share.body.web")
                : t("share.body.desktop")}
            </p>
            {(desktop === "ready" || desktop === "needs-signin") && (
              <button className="app-button app-button--primary" type="button" onClick={create} disabled={publishing || desktop === "needs-signin"}>
                {publishing ? t("share.publishing") : link ? t("share.update") : t("share.publish")}
              </button>
            )}
            {desktop === "needs-signin" && <p className="form-error">{t("share.needsSignin")}</p>}
            {error && <p className="form-error">{error}</p>}
            <label>
              <span>{t("share.link")}</span>
              <div className="share-link__row">
                <input readOnly value={link ?? (desktop === "ready" || desktop === "needs-signin" ? t("share.notPublished") : t("share.creating"))} onFocus={(e) => e.currentTarget.select()} />
                <button className="app-button app-button--primary" type="button" onClick={copy} disabled={!link}>
                  {copied ? t("share.copied") : t("share.copy")}
                </button>
              </div>
            </label>
            {link && (
              <a className="app-button app-button--secondary" href={link} target="_blank" rel="noreferrer">
                {t("share.openView")} <Icon name="arrow" size={16} />
              </a>
            )}
            {image && (
              <div className="share-snapshot">
                {/* A data: URL from the canvas; next/image adds nothing here. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt={t("share.snapshot.alt")} />
                <a className="app-button app-button--ghost" href={image} download={`${fileBase}.png`}>
                  {t("share.snapshot.download")}
                </a>
              </div>
            )}
          </div>
          <div className="share-qr">
            {qr ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qr} alt={t("share.qr.alt")} />
                <b>{t("share.qr.scan")}</b>
                <small>{t("share.qr.hint")}</small>
                <a className="app-button app-button--ghost" href={qr} download={`${fileBase}-qr.png`}>
                  {t("share.qr.download")}
                </a>
              </>
            ) : (
              <div className="share-qr__loading" aria-live="polite">
                {error ? t("share.qr.none") : desktop === "ready" || desktop === "needs-signin" ? t("share.qr.publish") : t("share.qr.creating")}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
