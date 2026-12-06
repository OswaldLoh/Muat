"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import type { Plan } from "@/domain/plan/plan";
import { roomInterior, rotateRoom } from "@/domain/plan/rooms";
import { formatDimensions } from "@/domain/shared/dimensions";
import { DEMO_USER } from "../auth/demo-user";
import { CollapsibleSection } from "../ui/collapsible";
import { Icon } from "../ui/icon";
import { Brand, Status } from "../ui/primitives";
import { api, ApiError, type ServiceStatusDto } from "./api";
import { useAutosave, useEditorShortcuts, useGenerationPoller, useServiceStatus } from "./hooks";
import { FurnitureThumb } from "../ui/furniture-thumb";
import { AddFurnitureFlow } from "./panels/add-furniture-flow";
import { FitPanel } from "./panels/fit-panel";
import { floorArea, Inspector } from "./panels/inspector";
import { ShareDialog } from "./panels/share-dialog";
import { WalkOverlay } from "./panels/walk-overlay";
import { useViewEvents, viewEvents } from "./scene/view-events";
import { editorStore, useEditor, useFit, useHistory, usePlan, type Tool, type ViewMode } from "./store";

// WebGL only runs in the browser.
const PlanCanvas = dynamic(() => import("./scene/plan-canvas").then((m) => m.PlanCanvas), {
  ssr: false,
  loading: () => <div className="canvas-loading">Loading 3D view…</div>,
});

const LOCK_ID = "walk-lock";

type Mode = "edit" | "shared";

function roomStats(plan: Plan) {
  const area = floorArea(plan);
  const ceiling = plan.walls.length ? Math.max(...plan.walls.map((w) => w.height)) : 0;
  return { area, ceiling };
}

/** Editable room editor for /planner/[id]. */
export function EditorWorkspace({ projectId, openAdd = false }: { projectId: string; openAdd?: boolean }) {
  const [state, setState] = useState<"loading" | "ready" | { error: string; notFound: boolean }>("loading");
  useEffect(() => {
    let live = true;
    api
      .getProject(projectId)
      .then((p) => {
        if (!live) return;
        editorStore.getState().load({
          projectId: p.id,
          kind: p.kind ?? "room",
          name: p.name,
          plan: p.plan,
          readOnly: false,
          preset: p.isPreset ? { description: p.description ?? null, published: Boolean(p.publishedAt) } : null,
          savedAt: p.updatedAt ? Date.parse(p.updatedAt) : null,
        });
        setState("ready");
      })
      .catch((e) => live && setState({ error: e instanceof ApiError ? e.message : "Couldn't open this room", notFound: e instanceof ApiError && e.status === 404 }));
    return () => {
      live = false;
    };
  }, [projectId]);

  if (state === "loading") return <WorkspaceMessage loading="Opening your room" />;
  if (state !== "ready") {
    return (
      <WorkspaceMessage title={state.notFound ? "We couldn't find this room" : "Something went wrong"} text={state.error}>
        <Link className="app-button app-button--primary" href="/app">
          Back to my rooms <Icon name="arrow" size={16} />
        </Link>
      </WorkspaceMessage>
    );
  }
  return <EditorShell mode="edit" openAdd={openAdd} />;
}

/** Read-only viewer for /shared/[token], e.g. a seller opening a buyer's link. */
export function SharedRoomViewer({ token }: { token: string }) {
  const [state, setState] = useState<"loading" | "ready" | { error: string }>("loading");
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api
      .getShared(token)
      .then((p) => {
        if (!live) return;
        editorStore.getState().load({ projectId: null, name: p.name, plan: p.plan, readOnly: true });
        setUpdatedAt(p.updatedAt);
        setState("ready");
      })
      .catch((e) => live && setState({ error: e instanceof ApiError ? e.message : "Couldn't open this room" }));
    return () => {
      live = false;
    };
  }, [token]);

  if (state === "loading") return <WorkspaceMessage loading="Opening shared room" />;
  if (state !== "ready") {
    return (
      <WorkspaceMessage title="This link doesn't work" text={`${state.error}. Ask the buyer to share the room again.`}>
        <Link className="app-button app-button--primary" href="/">
          About Muat <Icon name="arrow" size={16} />
        </Link>
      </WorkspaceMessage>
    );
  }
  return <EditorShell mode="shared" updatedAt={updatedAt} />;
}

/** Full-screen card for loading and error states. Pass only `loading` for the animated loading view. */
export function WorkspaceMessage({ title, text, loading, children }: { title?: string; text?: string; loading?: string; children?: React.ReactNode }) {
  if (loading) {
    return (
      <main className="workspace workspace--message">
        <div className="workspace-loading" role="status" aria-live="polite">
          <span className="brand workspace-loading__brand" aria-hidden="true">
            Muat<span className="brand__dot">.</span>
          </span>
          <span className="workspace-loading__bar" aria-hidden="true" />
          <p>{loading}</p>
        </div>
      </main>
    );
  }
  return (
    <main className="workspace workspace--message">
      <div className="workspace-message">
        <Brand href="/app" />
        {title && <h1>{title}</h1>}
        {text && <p>{text}</p>}
        {children}
      </div>
    </main>
  );
}

function EditorShell({ mode, updatedAt, openAdd = false }: { mode: Mode; updatedAt?: string | null; openAdd?: boolean }) {
  const status = useServiceStatus();
  const viewMode = useEditor((s) => s.viewMode);
  const [panel, setPanel] = useState<"properties" | "fit">("properties");
  // "Add furniture" from the dashboard opens the dialog straight away (once the room has walls).
  const [adding, setAdding] = useState(() => openAdd && editorStore.getState().plan.walls.length > 0);
  const [sharing, setSharing] = useState(false);
  const fit = useFit();

  useGenerationPoller();
  useAutosave();
  useEditorShortcuts();
  usePresetLeaveGuard();

  // Selecting something brings its properties forward (subscription, not a render-time effect).
  useEffect(
    () =>
      editorStore.subscribe((state, prev) => {
        if (state.selection && state.selection !== prev.selection) setPanel("properties");
      }),
    [],
  );

  const closeAdd = useCallback(() => setAdding(false), []);
  const closeShare = useCallback(() => setSharing(false), []);

  return (
    <main className={`workspace room-editor ${mode === "shared" ? "room-editor--shared" : ""}`}>
      <TopBar mode={mode} updatedAt={updatedAt} issues={fit.issues.length} onFit={() => setPanel("fit")} onShare={() => setSharing(true)} />
      <div className={`workspace-layout editor-layout ${viewMode === "walk" ? "editor-layout--walk" : ""}`}>
        <aside className="workspace-left editor-left">
          {mode === "edit" ? (
            <LayersPanel onAdd={() => setAdding(true)} onAddRoom={() => setPanel("properties")} status={status} />
          ) : (
            <SharedItemsPanel />
          )}
        </aside>
        <section className="workspace-canvas editor-stage" aria-label="Room view">
          <Stage mode={mode} />
        </section>
        <aside className="workspace-right editor-right">
          <div className="right-tabs" role="tablist">
            <button className={panel === "properties" ? "active" : ""} type="button" role="tab" aria-selected={panel === "properties"} onClick={() => setPanel("properties")}>
              Properties
            </button>
            <button className={panel === "fit" ? "active" : ""} type="button" role="tab" aria-selected={panel === "fit"} onClick={() => setPanel("fit")}>
              Fit check {fit.issues.length > 0 && <b>{fit.issues.length}</b>}
            </button>
          </div>
          <div className="right-panel-body">{panel === "properties" ? <Inspector status={status} /> : <FitPanel />}</div>
        </aside>
      </div>
      {adding && <AddFurnitureFlow status={status} onClose={closeAdd} />}
      {sharing && <ShareDialog onClose={closeShare} />}
      <NoticeToast />
    </main>
  );
}

const saveLabel = { saved: "All changes saved", dirty: "Unsaved changes", saving: "Saving…", error: "Not saved — retrying on next change" } as const;

/** "Saved just now", "Saved 5s ago", "Saved 3 min ago"… from the last save time. */
function savedAgo(savedAt: number, now: number) {
  const s = Math.max(0, Math.floor((now - savedAt) / 1000));
  if (s < 5) return "Saved just now";
  if (s < 60) return `Saved ${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `Saved ${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `Saved ${h} hr ago`;
  return `Saved ${new Date(savedAt).toLocaleDateString("en-MY", { day: "numeric", month: "short" })}`;
}

/** Autosave status; ticks every second for the first minute, then every 30s. */
function SaveStatus() {
  const saveState = useEditor((s) => s.saveState);
  const savedAt = useEditor((s) => s.savedAt);
  const [now, setNow] = useState(() => Date.now());
  const fresh = savedAt !== null && now - savedAt < 60_000;
  useEffect(() => {
    if (saveState !== "saved" || savedAt === null) return;
    const id = window.setInterval(() => setNow(Date.now()), fresh ? 1000 : 30_000);
    return () => window.clearInterval(id);
  }, [saveState, savedAt, fresh]);
  const label = saveState === "saved" && savedAt !== null ? savedAgo(savedAt, now) : saveLabel[saveState];
  return (
    <small
      className={`save-state save-state--${saveState}`}
      aria-live={saveState === "saved" ? "off" : "polite"}
      title={savedAt !== null ? `Last saved ${new Date(savedAt).toLocaleString("en-MY")}` : undefined}
    >
      {label}
    </small>
  );
}

/** Presets never autosave, so warn before the tab closes with work the administrator hasn't saved. */
function usePresetLeaveGuard() {
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      const { preset, saveState } = editorStore.getState();
      if (preset && saveState !== "saved") e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, []);
}

function presetLabel(published: boolean, saveState: keyof typeof saveLabel) {
  if (saveState === "saving") return "Saving…";
  if (!published) return "Draft · not visible to users until you Save";
  return saveState === "saved" ? "Published · visible in Suggested" : "Unsaved changes · press Save to update Suggested";
}

/** Administrator's Save for a preset: writes it and publishes a draft to users' Suggested. */
async function savePreset() {
  const store = editorStore.getState();
  const { projectId, kind, name, plan, preset } = store;
  if (!projectId || !preset) return;
  store.setSaveState("saving");
  try {
    await api.savePresetProject({ id: projectId, name: name.trim() || "Untitled template", kind, description: preset.description, plan, publish: true });
    const current = editorStore.getState();
    current.setPreset({ ...preset, published: true });
    current.setSaveState(current.plan === plan && current.name === name ? "saved" : "dirty");
    current.notify("info", preset.published ? "Preset saved. Suggested shows the latest version." : "Preset published. Every user now sees it in Suggested.");
  } catch (error) {
    editorStore.getState().setSaveState("error");
    editorStore.getState().notify("error", error instanceof ApiError ? `Couldn't save: ${error.message}` : "Couldn't save this preset");
  }
}

function TopBar({ mode, updatedAt, issues, onFit, onShare }: { mode: Mode; updatedAt?: string | null; issues: number; onFit: () => void; onShare: () => void }) {
  const name = useEditor((s) => s.name);
  const saveState = useEditor((s) => s.saveState);
  const viewMode = useEditor((s) => s.viewMode);
  const preset = useEditor((s) => s.preset);
  const kind = useEditor((s) => s.kind);
  const modes: { id: ViewMode; label: string }[] =
    mode === "edit"
      ? [
          { id: "2d", label: "2D plan" },
          { id: "3d", label: "3D" },
          { id: "split", label: "Split" },
          { id: "walk", label: "Walk" },
        ]
      : [
          { id: "2d", label: "2D plan" },
          { id: "3d", label: "3D" },
          { id: "walk", label: "Walk" },
        ];

  return (
    <header className="workspace-topbar">
      <Brand href="/app" />
      <div className="workspace-room-title">
        {mode === "edit" ? (
          <>
            {preset ? (
              <Link href={`/app/catalogue/${kind === "house" ? "houses" : "rooms"}`}>
                <Icon name="chevron" size={16} /> Catalogue
              </Link>
            ) : (
              <Link href="/app">
                <Icon name="chevron" size={16} /> Dashboard
              </Link>
            )}
            <span />
            <div>
              <input
                className="room-name-input"
                aria-label="Room name"
                value={name}
                size={Math.max(name.length, 8)}
                maxLength={120}
                onChange={(e) => editorStore.getState().setName(e.target.value)}
              />
              {preset ? (
                <small className={`save-state save-state--${preset.published ? saveState : "dirty"}`} aria-live="polite">
                  {presetLabel(preset.published, saveState)}
                </small>
              ) : (
                <SaveStatus />
              )}
            </div>
          </>
        ) : (
          <div>
            <b>{name}</b>
            <small className="save-state">
              Shared room · read-only{updatedAt ? ` · updated ${new Date(updatedAt).toLocaleDateString("en-MY", { day: "numeric", month: "short" })}` : ""}
            </small>
          </div>
        )}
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
        <button type="button" onClick={onFit}>
          <Icon name="check" /> <span>Fit check</span>
          {issues > 0 && <b>{issues}</b>}
        </button>
        {mode === "edit" ? (
          <>
            {preset ? (
              <button
                className="workspace-share"
                type="button"
                onClick={() => void savePreset()}
                disabled={saveState === "saving" || (preset.published && saveState === "saved")}
              >
                {saveState === "saving" ? "Saving…" : "Save"}
              </button>
            ) : (
              <button className="workspace-share" type="button" onClick={onShare}>
                Share
              </button>
            )}
            <span className="app-avatar" title={DEMO_USER.name}>
              {DEMO_USER.initials}
            </span>
          </>
        ) : (
          <Link className="workspace-share editor-cta" href="/">
            Try Muat
          </Link>
        )}
      </div>
    </header>
  );
}

const toolHints: Record<Tool, string> = {
  pointer: "Click a wall, door, room or item to see and edit its properties · nothing moves · drag empty space to pan",
  select: "Drag items to move them · R to rotate · drag empty space to pan",
  move: "Drag the X / Y / Z arrows on the selected item to move it in 3D",
  resize: "Drag the X / Y / Z dots on the selected item to stretch its width, depth or height",
  wall: "Click to start a wall, click again to place it · type a length + Enter · Alt for free angles · Esc to finish",
  door: "Click on a wall to place an 80 cm door",
  window: "Click on a wall to place a 120 cm window",
  opening: "Click on a wall to place a 90 cm open passage",
};

function Stage({ mode }: { mode: Mode }) {
  const viewMode = useEditor((s) => s.viewMode);
  // Split view: the pane that W A S D move (the one last clicked into).
  const keyView = useViewEvents((s) => s.keyView);
  const tool = useEditor((s) => s.tool);
  const plan = usePlan();
  const stats = roomStats(plan);
  const editable = mode === "edit";

  return (
    <>
      {viewMode !== "walk" && <CanvasToolbar editable={editable} />}
      <div className={`editor-views editor-views--${viewMode}`}>
        {viewMode === "split" ? (
          <>
            {/* Capture phase: the scene stops some pointer events, but any click into a pane focuses it for W A S D. */}
            <div
              className={`editor-view ${keyView === "2d" ? "editor-view--keys" : ""}`}
              data-label="2D plan"
              onPointerDownCapture={() => viewEvents.getState().setKeyView("2d")}
            >
              <PlanCanvas mode="2d" interactive />
            </div>
            <div
              className={`editor-view ${keyView === "3d" ? "editor-view--keys" : ""}`}
              data-label="3D"
              onPointerDownCapture={() => viewEvents.getState().setKeyView("3d")}
            >
              <PlanCanvas mode="3d" interactive />
              <ResetViewButton />
            </div>
          </>
        ) : (
          // In walk mode a click anywhere on the view captures the mouse and starts walking.
          <div className="editor-view" id={viewMode === "walk" ? LOCK_ID : undefined}>
            <PlanCanvas mode={viewMode} interactive lockSelector={`#${LOCK_ID}`} />
            {viewMode === "walk" ? <WalkOverlay /> : <ResetViewButton />}
          </div>
        )}
      </div>
      {viewMode !== "walk" && (
        <div className="canvas-bottom">
          <span>
            <b>{stats.area.toFixed(1)} m²</b> room area
          </span>
          <span>
            <b>{plan.furniture.length}</b> items
          </span>
          {stats.ceiling > 0 && (
            <span>
              <b>{(stats.ceiling / 100).toFixed(2)} m</b> ceiling
            </span>
          )}
          {editable && (viewMode === "2d" || viewMode === "split" || tool === "select" || tool === "pointer") && (
            <span className="canvas-hint">
              {viewMode === "3d" ? "Arrows move the selected item · W A S D to move the camera · R to rotate" : toolHints[tool]}
            </span>
          )}
        </div>
      )}
    </>
  );
}

/** Round button at the top right of a view: puts the camera back to its default framing of the room. */
export function ResetViewButton() {
  return (
    <button type="button" className="view-reset" aria-label="Reset view" title="Reset view" onClick={() => viewEvents.getState().requestFit()}>
      <Icon name="reset" size={18} />
    </button>
  );
}

/** Three dots at the X / Y / Z handle positions of the resize gizmo, in its red / green / blue axis colours. */
export function ResizeDotsIcon() {
  return (
    <svg width={18} height={18} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <line x1="8" y1="8" x2="13.5" y2="8" stroke="#d64545" strokeWidth="1" />
      <line x1="8" y1="8" x2="12" y2="12" stroke="#3a9a4a" strokeWidth="1" />
      <line x1="8" y1="8" x2="8" y2="2.5" stroke="#3b6fd6" strokeWidth="1" />
      <circle cx="13.5" cy="8" r="2" fill="#d64545" />
      <circle cx="12" cy="12" r="2" fill="#3a9a4a" />
      <circle cx="8" cy="2.5" r="2" fill="#3b6fd6" />
    </svg>
  );
}

/**
 * The plain Select tool (V): click anything to select it and edit it in Properties. Unlike
 * "Select and drag", nothing moves. Shared by every editor toolbar, always as the first button.
 */
export function PointerToolButton() {
  const tool = useEditor((s) => s.tool);
  return (
    <button
      type="button"
      className={tool === "pointer" ? "active" : ""}
      aria-pressed={tool === "pointer"}
      aria-label="Select"
      title="Select — click to edit in Properties, nothing moves (V)"
      onClick={() => editorStore.getState().setTool("pointer")}
    >
      <Icon name="cursor" />
    </button>
  );
}

function CanvasToolbar({ editable }: { editable: boolean }) {
  const tool = useEditor((s) => s.tool);
  const viewMode = useEditor((s) => s.viewMode);
  const snap = useEditor((s) => s.snap);
  const selection = useEditor((s) => s.selection);
  const history = useHistory();
  const store = editorStore.getState();
  const drawing = viewMode === "2d" || viewMode === "split";
  const tools: { id: Tool; label: string; key: string; icon: React.ReactNode }[] = [
    { id: "select", label: "Select and drag", key: "G", icon: <Icon name="hand" /> },
    { id: "wall", label: "Draw walls", key: "L", icon: <Icon name="wall" /> },
    { id: "door", label: "Add door", key: "E", icon: <Icon name="door" /> },
    { id: "window", label: "Add window", key: "N", icon: <Icon name="window" /> },
    { id: "opening", label: "Add opening", key: "O", icon: <Icon name="opening" /> },
  ];

  return (
    <div className="canvas-toolbar editor-toolbar" role="toolbar" aria-label="Editor tools">
      {/* First in every toolbar: the plain Select tool, to pick things and edit them in Properties. */}
      {editable && <PointerToolButton />}
      {editable && drawing &&
        tools.map((t) => (
          <button
            key={t.id}
            type="button"
            className={tool === t.id ? "active" : ""}
            aria-pressed={tool === t.id}
            title={`${t.label} (${t.key})`}
            aria-label={t.label}
            onClick={() => store.setTool(t.id)}
          >
            {t.icon}
          </button>
        ))}
      {editable && drawing && <span />}
      {editable && (
        <>
          <button
            type="button"
            className={tool === "move" ? "active" : ""}
            aria-pressed={tool === "move"}
            aria-label="Move selected item (X / Y / Z gizmo)"
            title="Move selected item — X / Y / Z gizmo (M)"
            onClick={() => store.setTool(tool === "move" ? "pointer" : "move")}
          >
            <Icon name="move" />
          </button>
          <button
            type="button"
            className={tool === "resize" ? "active" : ""}
            aria-pressed={tool === "resize"}
            aria-label="Stretch selected item along X / Y / Z"
            title="Stretch selected item — X / Y / Z dots (S)"
            onClick={() => store.setTool(tool === "resize" ? "pointer" : "resize")}
          >
            <ResizeDotsIcon />
          </button>
          <span />
          <button type="button" aria-label="Undo" title="Undo (Ctrl Z)" disabled={!history.canUndo} onClick={history.undo}>
            <Icon name="undo" />
          </button>
          <button type="button" aria-label="Redo" title="Redo (Ctrl ⇧ Z)" disabled={!history.canRedo} onClick={history.redo}>
            <Icon name="redo" />
          </button>
          <button
            type="button"
            aria-label={selection?.kind === "room" ? "Rotate room 90°" : "Rotate selected 15°"}
            title={selection?.kind === "room" ? "Rotate room 90° (R)" : "Rotate selected 15° (R)"}
            disabled={selection?.kind !== "furniture" && selection?.kind !== "room"}
            onClick={() => {
              if (selection?.kind === "furniture") store.rotateBy(selection.id, 15);
              else if (selection?.kind === "room") {
                const roomId = selection.id;
                store.apply((plan) => rotateRoom(plan, roomId, 90));
              }
            }}
          >
            <Icon name="rotate" />
          </button>
          <button type="button" aria-label="Delete selected" title="Delete (Del)" disabled={!selection} onClick={() => store.removeSelected()}>
            <Icon name="trash" />
          </button>
          <span />
        </>
      )}
      <button type="button" aria-label="Fit room in view" title="Fit room in view" onClick={() => viewEvents.getState().requestFit()}>
        <Icon name="scan" />
      </button>
      {editable && (
        <button type="button" className={`editor-toolbar__snap ${snap ? "active" : ""}`} aria-pressed={snap} onClick={() => store.setSnap(!snap)}>
          Snap {snap ? "on" : "off"}
        </button>
      )}
    </div>
  );
}

function LayersPanel({ onAdd, onAddRoom, status }: { onAdd: () => void; onAddRoom: () => void; status: ServiceStatusDto | null }) {
  const plan = usePlan();
  const selection = useEditor((s) => s.selection);
  const jobs = useEditor((s) => s.jobs);
  const itemGen = useEditor((s) => s.itemGen);
  const kind = useEditor((s) => s.kind);
  const rooms = plan.rooms ?? [];
  const fit = useFit();
  const store = editorStore.getState();
  const severity = (id: string) => {
    const mine = fit.issues.filter((i) => i.furnitureIds.includes(id));
    return mine.some((i) => i.severity === "doesnt-fit") ? "fail" : mine.length ? "tight" : "fits";
  };
  const doors = plan.openings.filter((o) => o.kind === "door");
  const windows = plan.openings.filter((o) => o.kind === "window");

  return (
    <>
      <div className="workspace-left__head">
        <span className="eyebrow">Room layers</span>
      </div>
      <div className="left-panel-body">
      {kind === "house" && (
        <LayerGroup title="Rooms" count={rooms.length}>
          {rooms.length === 0 && <p className="layer-empty">No rooms yet. Add the first one on the right.</p>}
          {rooms.map((r) => {
            const b = roomInterior(plan, r);
            return (
              <button
                type="button"
                key={r.id}
                className={`workspace-item workspace-item--room ${selection?.kind === "room" && selection.id === r.id ? "workspace-item--selected" : ""}`}
                onClick={() => {
                  store.select({ kind: "room", id: r.id });
                  store.focusOn({ x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2 });
                }}
              >
                <span className="layer-thumb layer-thumb--room" aria-hidden="true" />
                <div>
                  <b>{r.name}</b>
                  <small>
                    {Math.round(b.max.x - b.min.x)} × {Math.round(b.max.y - b.min.y)} cm
                  </small>
                </div>
              </button>
            );
          })}
          <button
            type="button"
            className="layer-add"
            onClick={() => {
              store.select(null);
              store.setTool("pointer");
              onAddRoom();
            }}
          >
            + Add room
          </button>
        </LayerGroup>
      )}
      <LayerGroup title={kind === "house" ? "Walls and openings" : "Room shell"}>
        <button type="button" onClick={() => plan.walls[0] && store.select({ kind: "wall", id: plan.walls[0].id })}>
          Walls <small>{plan.walls.length}</small>
        </button>
        <button type="button" onClick={() => doors[0] && store.select({ kind: "opening", id: doors[0].id })}>
          Doors <small>{doors.length}</small>
        </button>
        <button type="button" onClick={() => windows[0] && store.select({ kind: "opening", id: windows[0].id })}>
          Windows <small>{windows.length}</small>
        </button>
      </LayerGroup>
      <LayerGroup title="Furniture" count={plan.furniture.length}>
        {plan.furniture.length === 0 && <p className="layer-empty">No furniture yet.</p>}
        {plan.furniture.map((f) => {
          const sev = severity(f.id);
          const job = f.generationJobId ? jobs[f.generationJobId] : undefined;
          const gen = itemGen[f.id];
          const generating = !f.modelUrl && ((f.generationJobId && job?.status !== "failed") || gen?.status === "starting");
          const genFailed = !f.modelUrl && (gen?.status === "error" || job?.status === "failed");
          return (
            <button
              type="button"
              key={f.id}
              className={`workspace-item ${selection?.kind === "furniture" && selection.id === f.id ? "workspace-item--selected" : ""}`}
              onClick={() => {
                store.select({ kind: "furniture", id: f.id });
                store.focusOn(f.position);
              }}
            >
              <span className={`layer-thumb ${f.modelUrl ? "layer-thumb--model" : ""}`} aria-hidden="true">
                <FurnitureThumb modelUrl={f.modelUrl} sourceImageUrl={f.sourceImageUrl} />
              </span>
              <div>
                <b>{f.name}</b>
                <small className={genFailed ? "layer-error" : undefined}>
                  {genFailed
                    ? gen?.status === "error"
                      ? gen.reason
                      : "Hi3D failed — select to retry"
                    : generating
                      ? gen?.status === "starting"
                        ? "Sending to Hi3D…"
                        : job?.status === "pending" && job.step
                          ? job.step
                          : "Generating 3D…"
                      : formatDimensions(f.dims)}
                </small>
              </div>
              {genFailed ? (
                <Status type="fail">Hi3D</Status>
              ) : generating ? (
                <span className="layer-spinner" role="img" aria-label="Generating" />
              ) : (
                <Status type={sev}>{sev === "fits" ? "Fits" : sev === "tight" ? "Tight" : "Issue"}</Status>
              )}
            </button>
          );
        })}
      </LayerGroup>
      <button className="add-furniture" type="button" onClick={onAdd} disabled={plan.walls.length === 0} title={plan.walls.length ? undefined : "Add a room first"}>
        <span>+</span> Add furniture
      </button>
      {status && (status.storage === "local" || !status.hi3d || !status.llm) && (
        <div className="service-note" role="note">
          <b>Demo setup</b>
          {status.storage === "local" && <span>Saving to this computer (Supabase not configured)</span>}
          {!status.hi3d && <span>Hi3D API off: upload GLBs from Hi3D Agent</span>}
          {!status.llm && <span>AI size reading off: type sizes in</span>}
        </div>
      )}
      </div>
    </>
  );
}

/** A collapsible section of the layers list: click the header to hide or show its rows. */
function LayerGroup({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <CollapsibleSection title={title} count={count} className="layer-group editor-layers">
      {children}
    </CollapsibleSection>
  );
}

function SharedItemsPanel() {
  const plan = usePlan();
  const fit = useFit();
  const total = plan.furniture.reduce((sum, f) => sum + (f.priceRM ?? 0), 0);
  const store = editorStore.getState();
  return (
    <>
      <div className="workspace-left__head">
        <span className="eyebrow">In this room</span>
      </div>
      <div className="layer-group editor-layers">
        {plan.furniture.length === 0 && <p className="layer-empty">No furniture placed yet.</p>}
        {plan.furniture.map((f) => {
          const flagged = fit.issues.some((i) => i.furnitureIds.includes(f.id));
          return (
            <button type="button" key={f.id} className="workspace-item" onClick={() => store.select({ kind: "furniture", id: f.id })}>
              <span className={`layer-thumb ${f.modelUrl ? "layer-thumb--model" : ""}`} aria-hidden="true">
                <FurnitureThumb modelUrl={f.modelUrl} sourceImageUrl={f.sourceImageUrl} />
              </span>
              <div>
                <b>{f.name}</b>
                <small>
                  {formatDimensions(f.dims)}
                  {f.priceRM !== null ? ` · RM ${f.priceRM.toLocaleString("en-MY")}` : ""}
                </small>
              </div>
              <Status type={flagged ? "tight" : "fits"}>{flagged ? "Check" : "Fits"}</Status>
            </button>
          );
        })}
      </div>
      {total > 0 && (
        <div className="shared-total">
          <span>Total</span>
          <b>RM {total.toLocaleString("en-MY")}</b>
        </div>
      )}
    </>
  );
}

export function NoticeToast() {
  const notice = useEditor((s) => s.notice);
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => editorStore.getState().clearNotice(), notice.kind === "error" ? 6000 : 4500);
    return () => window.clearTimeout(t);
  }, [notice]);
  if (!notice) return null;
  return (
    <div className={`editor-toast editor-toast--${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}>
      <span aria-hidden="true">{notice.kind === "error" ? "!" : "✓"}</span>
      <p>{notice.text}</p>
      <button type="button" aria-label="Dismiss" onClick={() => editorStore.getState().clearNotice()}>
        <Icon name="x" size={14} />
      </button>
    </div>
  );
}
