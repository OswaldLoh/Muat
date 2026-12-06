"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icon";

/** Demo videos under public/videos. */
export const DEMO_VIDEOS = {
  textTo3d: "/videos/imagine-demo.mp4",
  imageTo3d: "/videos/image-to-3d-demo.mp4",
} as const;

type VideoDemoProps = {
  /** The video's URL, e.g. DEMO_VIDEOS.imageTo3d. */
  src: string;
  /** Small label above the modal's title, e.g. "Photo to 3D". */
  eyebrow: string;
  /** The button's text. */
  label?: string;
  className?: string;
};

/** "Video Demonstration": a button that opens a demo video in a modal. */
export function VideoDemoButton({ src, eyebrow, label = "Video Demonstration", className }: VideoDemoProps) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" className={`video-demo-button${className ? ` ${className}` : ""}`} onClick={() => setOpen(true)}>
        {label}
      </button>
      {open && <VideoDemoDialog src={src} eyebrow={eyebrow} onClose={close} />}
    </>
  );
}

/**
 * The video in a modal. Escape, the close button or the backdrop closes it. It is portalled to
 * <body> and takes Escape first, so it also works inside another dialog without closing that one.
 */
export function VideoDemoDialog({ src, eyebrow, onClose }: { src: string; eyebrow: string; onClose: () => void }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return createPortal(
    <div
      className="flow-overlay video-demo-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Video demonstration"
      onClick={(e) => {
        // The portal still bubbles through the React tree: keep clicks from reaching the opener's parents.
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid="video-demo-dialog"
    >
      <div className="flow-panel video-demo-panel">
        <header className="flow-panel__header">
          <div>
            <span className="eyebrow">{eyebrow}</span>
            <h2>Video demonstration</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close">
            <Icon name="x" />
          </button>
        </header>
        {failed ? (
          <p className="form-error video-demo-panel__error" role="alert">
            The video couldn&apos;t be loaded. Check your connection and try again.
          </p>
        ) : (
          <video className="video-demo-panel__video" src={src} controls autoPlay playsInline preload="auto" onError={() => setFailed(true)} />
        )}
      </div>
    </div>,
    document.body,
  );
}
