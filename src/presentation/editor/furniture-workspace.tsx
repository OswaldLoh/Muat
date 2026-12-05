"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Furniture, Plan } from "@/domain/plan/plan";
import { emptyPlan } from "@/domain/plan/plan-operations";
import { formatDimensions } from "@/domain/shared/dimensions";
import { DEMO_USER } from "../auth/demo-user";
import { Icon } from "../ui/icon";
import { AppLogo } from "../ui/primitives";
import { api, ApiError } from "./api";
import { useGenerationPoller, useServiceStatus } from "./hooks";
import { FurnitureInspector } from "./panels/inspector";
import { viewEvents } from "./scene/view-events";
import { editorStore, useEditor, useHistory, usePlan, type ViewMode } from "./store";
import { NoticeToast, ResetViewButton, WorkspaceMessage } from "./workspace";

const PlanCanvas = dynamic(() => import("./scene/plan-canvas").then((m) => m.PlanCanvas), {
  ssr: false,
  loading: () => <div className="canvas-loading">Loading 3D view…</div>,
});

type Origin = { projectId: string; projectName: string; item: Furniture };

/**
 * The item alone, centred on an empty floor, unlocked so its size can be edited. Its place in the
 * room (position, rotation, height off the floor, lock) is kept aside and restored on save.
 */
function soloPlan(item: Furniture): Plan {
  return { ...emptyPlan(), furniture: [{ ...item, position: { x: 0, y: 0 }, rotationDeg: 0, elevation: 0, locked: false }] };
}

/**
 * Editor for one furniture item, opened from the dashboard (/planner/[id]/furniture/[furnitureId]).
 * No walls, rooms or other furniture: the user looks at the item, edits its size, name and price,
 * and saves it back into the room it came from. Nothing is saved until Save is pressed.
 */
export function FurnitureWorkspace({ projectId, furnitureId }: { projectId: string; furnitureId: string }) {
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [error, setError] = useState<{ title: string; text: string } | null>(null);

  useEffect(() => {
    let live = true;
    api
      .getProject(projectId)
      .then((p) => {
        if (!live) return;
        const item = p.plan.furniture.find((f) => f.id === furnitureId);
        if (!item) {
          setError({ title: "We couldn't find this furniture", text: "It may have been deleted from its room." });
          return;
        }
        // projectId null: the room's autosave never sees this solo plan.
        editorStore.getState().load({ projectId: null, kind: "room", name: item.name, plan: soloPlan(item), readOnly: false });
        editorStore.setState({ selection: { kind: "furniture", id: item.id }, viewMode: "3d" });
        setOrigin({ projectId: p.id, projectName: p.name, item });
      })
      .catch(
        (e) =>
          live &&
          setError({
            title: e instanceof ApiError && e.status === 404 ? "We couldn't find this furniture" : "Something went wrong",
            text: e instanceof ApiError ? e.message : "Couldn't open this furniture",
          }),
      );
    return () => {
      live = false;
    };
  }, [projectId, furnitureId]);

  if (error) {
    return (
      <WorkspaceMessage title={error.title} text={error.text}>
        <Link className="app-button app-button--primary" href="/app">
          Back to dashboard <Icon name="arrow" size={16} />
        </Link>
      </WorkspaceMessage>
    );
  }
  if (!origin) return <WorkspaceMessage title="Opening your furniture…" />;
  return <FurnitureShell origin={origin} onSaved={(item) => setOrigin({ ...origin, item })} />;
}

function FurnitureShell({ origin, onSaved }: { origin: Origin; onSaved: (item: Furniture) => void }) {
  const status = useServiceStatus();
  const plan = usePlan();
  const viewMode = useEditor((s) => s.viewMode);
  const saveState = useEditor((s) => s.saveState);
  // A value still being typed (a live preview) counts as an unsaved change too.
  const previewing = useEditor((s) => s.preview !== null);
  const history = useHistory();
  const item = plan.furniture[0];
  const [saving, setSaving] = useState(false);

  // Hi3D models still generating keep arriving while the item is open.
  useGenerationPoller();

  // The item is always the selection: re-select it if a click on empty floor cleared it.
  useEffect(
    () =>
      editorStore.subscribe((s) => {
        const only = s.plan.furniture[0];
        if (only && s.selection?.id !== only.id) editorStore.setState({ selection: { kind: "furniture", id: only.id } });
      }),
    [],
  );

  const dirty = previewing || saveState === "dirty" || saveState === "error";
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = async () => {
    // Keep a value still being typed: it becomes part of what is saved.
    if (editorStore.getState().preview) editorStore.getState().commitPreview();
    const edited = editorStore.getState().plan.furniture[0];
    if (!edited) return;
    setSaving(true);
    editorStore.getState().setSaveState("saving");
    try {
      // Read the room fresh so edits made elsewhere since opening are kept.
      const project = await api.getProject(origin.projectId);
      const current = project.plan.furniture.find((f) => f.id === edited.id);
      if (!current) throw new Error("This furniture was removed from its room");
      const merged: Furniture = {
        ...current,
        name: edited.name,
        dims: edited.dims,
        priceRM: edited.priceRM,
        modelUrl: edited.modelUrl,
        generationJobId: edited.generationJobId,
      };
      const plan = { ...project.plan, furniture: project.plan.furniture.map((f) => (f.id === merged.id ? merged : f)) };
      await api.saveProject(project.id, project.name, plan);
      onSaved(merged);
      const store = editorStore.getState();
      if (store.plan.furniture[0] === edited) store.setSaveState("saved");
      else store.setSaveState("dirty");
      store.notify("info", `Saved “${merged.name}” at ${formatDimensions(merged.dims)}`);
    } catch (e) {
      editorStore.getState().setSaveState("error");
      editorStore.getState().notify("error", e instanceof ApiError ? `Couldn't save: ${e.message}` : e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setSaving(false);
    }
  };

  const modes: { id: ViewMode; label: string }[] = [
    { id: "3d", label: "3D" },
    { id: "2d", label: "Top view" },
  ];

  return (
    <main className="workspace room-editor furniture-editor" data-testid="furniture-editor">
      <header className="workspace-topbar">
        <AppLogo />
        <div className="workspace-room-title">
          <Link href="/app">
            <Icon name="chevron" size={16} /> Dashboard
          </Link>
          <span />
          <div>
            <b>{item?.name ?? origin.item.name}</b>
            <small className={`save-state save-state--${saveState}`} aria-live="polite">
              {saveState === "saving" ? "Saving…" : dirty ? "Unsaved changes" : `In ${origin.projectName}`}
            </small>
          </div>
        </div>
        <div className="workspace-modes" role="tablist" aria-label="View">
          {modes.map((m) => (
            <button
              key={m.id}
              className={viewMode === m.id ? "active" : ""}
              type="button"
              role="tab"
              aria-selected={viewMode === m.id}
              onClick={() => editorStore.getState().setViewMode(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="workspace-tools">
          <Link href={`/planner/${origin.projectId}`}>
            <span>Open in room</span>
          </Link>
          <button className="workspace-share" type="button" data-testid="furniture-save" disabled={!dirty || saving} onClick={save}>
            {saving ? "Saving…" : dirty ? "Save" : "Saved"}
          </button>
          <span className="app-avatar" title={DEMO_USER.name}>
            {DEMO_USER.initials}
          </span>
        </div>
      </header>
      <div className="workspace-layout editor-layout furniture-editor__layout">
        <section className="workspace-canvas editor-stage" aria-label="Furniture view">
          <div className="canvas-toolbar editor-toolbar" role="toolbar" aria-label="Editor tools">
            <button type="button" aria-label="Undo" title="Undo" disabled={!history.canUndo} onClick={history.undo}>
              ↶
            </button>
            <button type="button" aria-label="Redo" title="Redo" disabled={!history.canRedo} onClick={history.redo}>
              ↷
            </button>
            <span />
            <button type="button" aria-label="Fit item in view" title="Fit item in view" onClick={() => viewEvents.getState().requestFit()}>
              <Icon name="scan" size={16} />
            </button>
          </div>
          <div className="editor-views editor-views--3d">
            <div className="editor-view">
              {/* Not interactive: the item can't be dragged away; the camera still orbits and zooms. */}
              <PlanCanvas key={viewMode} mode={viewMode === "2d" ? "2d" : "3d"} interactive={false} />
              <ResetViewButton />
            </div>
          </div>
          {item && (
            <div className="canvas-bottom">
              <span>
                <b>{formatDimensions(item.dims)}</b> W × D × H
              </span>
              <span className="canvas-hint">Drag to orbit · scroll to zoom · change the size on the right, then Save</span>
            </div>
          )}
        </section>
        <aside className="workspace-right editor-right">
          <div className="right-panel-body">{item && <FurnitureInspector key={item.id} item={item} readOnly={false} status={status} focused />}</div>
        </aside>
      </div>
      <NoticeToast />
    </main>
  );
}
