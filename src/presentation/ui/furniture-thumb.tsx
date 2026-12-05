"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Dimensions } from "@/domain/shared/dimensions";
import { useModelThumbnail } from "./model-thumbnails";

/**
 * A furniture item's picture as a plain <img>: a snapshot of its 3D model if it has one, else its
 * photo, else `fallback`. The snapshot is only fetched or made once the picture scrolls near the
 * screen, and then stays, so scrolling back never reloads it.
 */
export function FurnitureThumb({
  modelUrl,
  sourceImageUrl,
  dims,
  fallback = null,
  className,
}: {
  modelUrl: string | null;
  sourceImageUrl: string | null;
  dims: Dimensions;
  fallback?: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near || !modelUrl) return;
    const io = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near, modelUrl]);
  const snapshot = useModelThumbnail(modelUrl, dims, near);
  const src = snapshot || sourceImageUrl;

  return (
    <span ref={ref} className={`furniture-thumb${snapshot ? " furniture-thumb--model" : ""}${className ? ` ${className}` : ""}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" decoding="async" draggable={false} />
      ) : (
        fallback
      )}
      {modelUrl && snapshot === undefined && near && <span className="furniture-thumb__loading" aria-hidden="true" />}
    </span>
  );
}
