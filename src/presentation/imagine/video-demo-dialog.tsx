"use client";

import { useEffect, useState } from "react";
import { Icon } from "../ui/icon";

export const IMAGINE_DEMO_VIDEO = "/videos/imagine-demo.mp4";

/** The MuatImagine demonstration video, in a modal. Escape, the close button or the backdrop closes it. */
export function VideoDemoDialog({ onClose }: { onClose: () => void }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="flow-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Video demonstration"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      data-testid="imagine-video-dialog"
    >
      <div className="flow-panel video-demo-panel">
        <header className="flow-panel__header">
          <div>
            <span className="eyebrow">MuatImagine</span>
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
          <video
            className="video-demo-panel__video"
            src={IMAGINE_DEMO_VIDEO}
            controls
            autoPlay
            playsInline
            preload="auto"
            onError={() => setFailed(true)}
          />
        )}
      </div>
    </div>
  );
}
