"use client";

import { useEffect, useState } from "react";
import { thumbnailKey } from "@/domain/furniture/model-thumbnail";
import type { Dimensions } from "@/domain/shared/dimensions";

/**
 * Snapshot images of 3D models for cards and lists, instead of a live WebGL canvas per card.
 * Order of preference: this page's memory → the server's stored snapshot → render it once here
 * (one shared renderer) and store it, so the next visitor gets the plain image straight away.
 *
 * These calls use fetch directly and fail quietly: a missing snapshot falls back to the photo or a
 * placeholder, and shared-link viewers (not signed in) are never sent to the sign-in page.
 */

/** key → image URL, or null when the model could not be pictured. Lives for the page's lifetime. */
const known = new Map<string, string | null>();
const inFlight = new Map<string, Promise<string | null>>();
const listeners = new Map<string, Set<(url: string | null) => void>>();

// Lookups from one render pass (a whole grid) go to the server as one request.
let batch: { key: string; resolve: (url: string | undefined) => void }[] = [];
let batchTimer: ReturnType<typeof setTimeout> | null = null;

function lookup(key: string): Promise<string | undefined> {
  return new Promise((resolve) => {
    batch.push({ key, resolve });
    batchTimer ??= setTimeout(flushLookups, 25);
  });
}

async function flushLookups() {
  const current = batch;
  batch = [];
  batchTimer = null;
  let found: Record<string, string> = {};
  try {
    const response = await fetch("/api/model-thumbnails/lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keys: [...new Set(current.map((c) => c.key))] }),
    });
    if (response.ok) found = ((await response.json()) as { thumbnails: Record<string, string> }).thumbnails ?? {};
  } catch {
    // Offline or not signed in: render locally instead.
  }
  for (const c of current) c.resolve(found[c.key]);
}

async function store(blob: Blob, modelUrl: string, dims: Dimensions) {
  const form = new FormData();
  form.set("image", blob, "snapshot.png");
  form.set("modelUrl", modelUrl);
  form.set("w", String(dims.w));
  form.set("d", String(dims.d));
  form.set("h", String(dims.h));
  try {
    await fetch("/api/model-thumbnails", { method: "POST", body: form });
  } catch {
    // Not stored: this page keeps its own copy, and the next visitor renders it again.
  }
}

function resolveThumbnail(modelUrl: string, dims: Dimensions): Promise<string | null> {
  const key = thumbnailKey(modelUrl, dims);
  if (known.has(key)) return Promise.resolve(known.get(key) ?? null);
  const pending = inFlight.get(key);
  if (pending) return pending;
  const job = (async () => {
    const stored = await lookup(key);
    if (stored) return stored;
    try {
      const { renderModelSnapshot } = await import("../editor/scene/model-snapshot");
      const blob = await renderModelSnapshot(modelUrl, dims);
      void store(blob, modelUrl, dims);
      return URL.createObjectURL(blob);
    } catch (error) {
      console.warn("Could not take a snapshot of this 3D model; showing its photo or a box instead.", error);
      return null;
    }
  })().then((url) => {
    known.set(key, url);
    inFlight.delete(key);
    listeners.get(key)?.forEach((notify) => notify(url));
    return url;
  });
  inFlight.set(key, job);
  return job;
}

/**
 * Picture of a model (undefined while it is being found or made, null if it cannot be made).
 * Nothing is requested until `enabled`, so off-screen cards cost nothing.
 */
export function useModelThumbnail(modelUrl: string | null, dims: Dimensions, enabled = true): string | null | undefined {
  const key = modelUrl ? thumbnailKey(modelUrl, dims) : null;
  const [, rerender] = useState(0);

  useEffect(() => {
    if (!key || !modelUrl || !enabled || known.has(key)) return;
    const notify = () => rerender((n) => n + 1);
    const set = listeners.get(key) ?? new Set();
    set.add(notify);
    listeners.set(key, set);
    void resolveThumbnail(modelUrl, dims);
    return () => {
      set.delete(notify);
    };
    // dims are part of key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, modelUrl, enabled]);

  if (!key) return null;
  // Read straight from the shared cache, so a card that remounts shows its picture at once.
  return known.has(key) ? (known.get(key) ?? null) : undefined;
}
