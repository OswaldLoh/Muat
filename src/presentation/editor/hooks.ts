"use client";

import { useEffect, useState } from "react";
import { api, ApiError, type ServiceStatusDto } from "./api";
import { rotateRoom } from "@/domain/plan/rooms";
import { editorStore, redo, selectsByClick, undo } from "./store";

const AUTOSAVE_MS = 800;
const POLL_MS = 3000;

/** Saves name + plan shortly after every change, and once more if the tab closes with unsaved work. */
export function useAutosave() {
  useEffect(() => {
    let timer: number | undefined;
    let inFlight = false;
    let again = false;

    const save = async () => {
      const { projectId, name, plan, readOnly, preview, preset } = editorStore.getState();
      // Presets are saved only by the administrator's explicit Save (workspace.tsx).
      if (!projectId || readOnly || preview || preset) return;
      if (inFlight) {
        again = true;
        return;
      }
      inFlight = true;
      editorStore.getState().setSaveState("saving");
      try {
        await api.saveProject(projectId, name.trim() || "Untitled room", plan);
        const current = editorStore.getState();
        // Edits made while saving keep the state dirty and save again.
        if (current.plan === plan && current.name === name) current.setSaveState("saved");
        else again = true;
      } catch (error) {
        editorStore.getState().setSaveState("error");
        editorStore.getState().notify("error", error instanceof ApiError ? `Couldn't save: ${error.message}` : "Couldn't save your changes");
      } finally {
        inFlight = false;
        if (again) {
          again = false;
          window.clearTimeout(timer);
          timer = window.setTimeout(save, AUTOSAVE_MS);
        }
      }
    };

    const unsubscribe = editorStore.subscribe((state, prev) => {
      if (state.readOnly || !state.projectId || state.preset) return;
      if (state.plan !== prev.plan || state.name !== prev.name) {
        window.clearTimeout(timer);
        timer = window.setTimeout(save, AUTOSAVE_MS);
      }
    });

    const flush = () => {
      const { projectId, name, plan, saveState, readOnly, preset } = editorStore.getState();
      if (projectId && !readOnly && !preset && saveState !== "saved") void api.saveProject(projectId, name.trim() || "Untitled room", plan, true).catch(() => {});
    };
    window.addEventListener("pagehide", flush);
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);
}

/**
 * Polls Hi3D jobs for placeholders in the plan (furniture with a job id but no model yet), so
 * generation keeps going while the user works and survives a reload. A finished model is
 * attached to its furniture item, swapping the placeholder for the true-size model.
 */
export function useGenerationPoller() {
  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;

    const tick = async () => {
      const { plan, jobs, readOnly } = editorStore.getState();
      const waiting = readOnly
        ? []
        : plan.furniture.filter((f) => f.generationJobId && !f.modelUrl && jobs[f.generationJobId]?.status !== "failed");
      await Promise.all(
        waiting.map(async (item) => {
          const jobId = item.generationJobId!;
          try {
            const job = await api.getGeneration(jobId);
            const store = editorStore.getState();
            if (job.status === "pending") store.setJob(jobId, { status: "pending", step: job.step });
            else if (job.status === "failed") {
              store.setJob(jobId, { status: "failed", reason: job.reason });
              store.notify("error", `Hi3D couldn't build “${item.name}”: ${job.reason}`);
            } else {
              store.setJob(jobId, { status: "ready" });
              store.attachItemModel(item.id, job.modelUrl);
              store.notify("info", `“${item.name}” is ready: the 3D model is scaled to its real size`);
            }
          } catch (error) {
            if (error instanceof ApiError && error.status === 404) {
              editorStore.getState().setJob(jobId, { status: "failed", reason: "Generation job not found" });
            }
            // Network blips and 503s: keep polling.
          }
        }),
      );
      if (!stopped) timer = window.setTimeout(tick, POLL_MS);
    };
    timer = window.setTimeout(tick, 500);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, []);
}

/** Editor keyboard shortcuts. Ignored while typing in a field or when a dialog is open. */
export function useEditorShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (document.querySelector("[role=dialog][aria-modal=true]")) return;
      const store = editorStore.getState();
      if (store.viewMode === "walk") return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (mod || e.altKey || store.readOnly) return;

      const sel = store.selection;
      const item = sel?.kind === "furniture" ? store.plan.furniture.find((f) => f.id === sel.id) : undefined;
      if ((key === "delete" || key === "backspace") && sel) {
        e.preventDefault();
        store.removeSelected();
      } else if (key === "r" && item) {
        e.preventDefault();
        store.rotateBy(item.id, e.shiftKey ? -15 : 15);
      } else if (key === "r" && sel?.kind === "room") {
        // A whole room turns a quarter turn, with its doors, windows and the furniture inside.
        e.preventDefault();
        const roomId = sel.id;
        store.apply((plan) => rotateRoom(plan, roomId, e.shiftKey ? -90 : 90));
      } else if (key.startsWith("arrow") && item && !item.locked) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = key === "arrowleft" ? -step : key === "arrowright" ? step : 0;
        const dy = key === "arrowup" ? -step : key === "arrowdown" ? step : 0;
        store.moveItem(item.id, { x: item.position.x + dx, y: item.position.y + dy });
      } else if (key === "escape") {
        // Leaving a drawing tool goes back to Select; with a select tool on, Esc clears the selection.
        if (!selectsByClick(store.tool)) store.setTool("pointer");
        else store.select(null);
      } else if (key === "v") {
        // Plain Select, in every view: click to edit in Properties, nothing moves.
        e.preventDefault();
        store.setTool("pointer");
      } else if (key === "m") {
        e.preventDefault();
        store.setTool(store.tool === "move" ? "pointer" : "move");
      } else if (key === "s") {
        e.preventDefault();
        store.setTool(store.tool === "resize" ? "pointer" : "resize");
      } else if (store.viewMode === "2d" || store.viewMode === "split") {
        // W A S D pan the 2D view (cameras.tsx), so walls are L (line) and doors E (entrance).
        const tools = { l: "wall", e: "door", n: "window", o: "opening", g: "select" } as const;
        const tool = tools[key as keyof typeof tools];
        if (tool) {
          e.preventDefault();
          store.setTool(tool);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

/** Which backends are configured (Supabase, Hi3D, LLM), for honest fallbacks in the UI. */
export function useServiceStatus() {
  const [status, setStatus] = useState<ServiceStatusDto | null>(null);
  useEffect(() => {
    let live = true;
    api
      .status()
      .then((s) => live && setStatus(s))
      .catch(() => live && setStatus(null));
    return () => {
      live = false;
    };
  }, []);
  return status;
}
