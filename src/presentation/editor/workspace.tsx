"use client";

import dynamic from "next/dynamic";
import type { Translate } from "../i18n/translate";
import { useI18n, useT } from "../i18n/provider";
import { LOCALE_LABELS } from "../i18n/locales";
import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import type { Plan } from "@/domain/plan/plan";
import { roomInterior } from "@/domain/plan/rooms";
import { formatDimensions } from "@/domain/shared/dimensions";
import { useCurrentUser } from "../auth/current-user";
import { CollapsibleSection } from "../ui/collapsible";
import { Icon } from "../ui/icon";
import { AppLogo, Status } from "../ui/primitives";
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
  loading: () => <CanvasLoading />,
});

function CanvasLoading() {
  const t = useT();
  return <div className="canvas-loading">{t("ed.loading3d")}</div>;
}

const LOCK_ID = "walk-lock";

type Mode = "edit" | "shared";

function roomStats(plan: Plan) {
  const area = floorArea(plan);
  const ceiling = plan.walls.length ? Math.max(...plan.walls.map((w) => w.height)) : 0;
  return { area, ceiling };
}

/** Editable room editor for /planner/[id]. */
export function EditorWorkspace({ projectId, openAdd = false }: { projectId: string; openAdd?: boolean }) {
  const t = useT();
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
        });
        setState("ready");
      })
      .catch((e) => live && setState({ error: e instanceof ApiError ? e.message : t("ed.openFailed"), notFound: e instanceof ApiError && e.status === 404 }));
    return () => {
      live = false;
    };
  }, [projectId, t]);

  if (state === "loading") return <WorkspaceMessage title={t("ed.opening")} />;
  if (state !== "ready") {
    return (
      <WorkspaceMessage title={state.notFound ? t("ed.notFound") : t("ed.wrong")} text={state.error}>
        <Link className="app-button app-button--primary" href="/app">
          {t("ed.backRooms")} <Icon name="arrow" size={16} />
        </Link>
      </WorkspaceMessage>
    );
  }
  return <EditorShell mode="edit" openAdd={openAdd} />;
}

/** Read-only viewer for /shared/[token], e.g. a seller opening a buyer's link. */
export function SharedRoomViewer({ token }: { token: string }) {
  const t = useT();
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
      .catch((e) => live && setState({ error: e instanceof ApiError ? e.message : t("ed.openFailed") }));
    return () => {
      live = false;
    };
  }, [token, t]);

  if (state === "loading") return <WorkspaceMessage title={t("ed.shared.opening")} />;
  if (state !== "ready") {
    return (
      <WorkspaceMessage title={t("ed.shared.broken")} text={t("ed.shared.ask", { error: state.error })}>
        <Link className="app-button app-button--primary" href="/">
          {t("ed.shared.about")} <Icon name="arrow" size={16} />
        </Link>
      </WorkspaceMessage>
    );
  }
  return <EditorShell mode="shared" updatedAt={updatedAt} />;
}

export function WorkspaceMessage({ title, text, children }: { title: string; text?: string; children?: React.ReactNode }) {
  return (
    <main className="workspace workspace--message">
      <div className="workspace-message">
        <AppLogo />
        <h1>{title}</h1>
        {text && <p>{text}</p>}
        {children}
      </div>
    </main>
  );
}

function EditorShell({ mode, updatedAt, openAdd = false }: { mode: Mode; updatedAt?: string | null; openAdd?: boolean }) {
  const t = useT();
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
        <section className="workspace-canvas editor-stage" aria-label={t("ed.roomView")}>
          <Stage mode={mode} />
        </section>
        <aside className="workspace-right editor-right">
          <div className="right-tabs" role="tablist">
            <button className={panel === "properties" ? "active" : ""} type="button" role="tab" aria-selected={panel === "properties"} onClick={() => setPanel("properties")}>
              {t("ed.tab.properties")}
            </button>
            <button className={panel === "fit" ? "active" : ""} type="button" role="tab" aria-selected={panel === "fit"} onClick={() => setPanel("fit")}>
              {t("ed.tab.fit")} {fit.issues.length > 0 && <b>{fit.issues.length}</b>}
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

const saveKey = { saved: "ed.save.saved", dirty: "ed.save.dirty", saving: "ed.save.saving", error: "ed.save.error" } as const;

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

function presetLabel(published: boolean, saveState: keyof typeof saveKey, t: Translate) {
  if (saveState === "saving") return t("ed.save.saving");
  if (!published) return t("ed.preset.draft");
  return saveState === "saved" ? t("ed.preset.published") : t("ed.preset.unsaved");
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
  const { t, locale } = useI18n();
  const user = useCurrentUser();
  const name = useEditor((s) => s.name);
  const saveState = useEditor((s) => s.saveState);
  const viewMode = useEditor((s) => s.viewMode);
  const preset = useEditor((s) => s.preset);
  const kind = useEditor((s) => s.kind);
  const modes: { id: ViewMode; label: string }[] =
    mode === "edit"
      ? [
          { id: "2d", label: t("ed.mode.2d") },
          { id: "3d", label: t("ed.mode.3d") },
          { id: "split", label: t("ed.mode.split") },
          { id: "walk", label: t("ed.mode.walk") },
        ]
      : [
          { id: "2d", label: t("ed.mode.2d") },
          { id: "3d", label: t("ed.mode.3d") },
          { id: "walk", label: t("ed.mode.walk") },
        ];

  return (
    <header className="workspace-topbar">
      <AppLogo />
      <div className="workspace-room-title">
        {mode === "edit" ? (
          <>
            {preset ? (
              <Link href={`/app/catalogue/${kind === "house" ? "houses" : "rooms"}`}>
                <Icon name="chevron" size={16} /> Catalogue
              </Link>
            ) : (
              <Link href="/app">
                <Icon name="chevron" size={16} /> {t("ed.dashboard")}
              </Link>
            )}
            <span />
            <div>
              <input
                className="room-name-input"
                aria-label={t("ed.roomName")}
                value={name}
                maxLength={120}
                onChange={(e) => editorStore.getState().setName(e.target.value)}
              />
              <small className={`save-state save-state--${preset && !preset.published ? "dirty" : saveState}`} aria-live="polite">
                {preset ? presetLabel(preset.published, saveState, t) : t(saveKey[saveState])}
              </small>
            </div>
          </>
        ) : (
          <div>
            <b>{name}</b>
            <small className="save-state">
              {t("ed.shared.readonly")}
              {updatedAt ? t("ed.shared.updated", { date: new Date(updatedAt).toLocaleDateString(LOCALE_LABELS[locale].dateLocale, { day: "numeric", month: "short" }) }) : ""}
            </small>
          </div>
        )}
      </div>
      <div className="workspace-modes" role="tablist" aria-label={t("ed.view")}>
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
          <Icon name="check" /> <span>{t("ed.fit")}</span>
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
                {t("ed.share")}
              </button>
            )}
            <span className="app-avatar" title={user?.name}>
              {user?.initials}
            </span>
          </>
        ) : (
          <Link className="workspace-share editor-cta" href="/">
            {t("ed.tryMuat")}
          </Link>
        )}
      </div>
    </header>
  );
}

const toolHints = {
  select: "ed.hint.select",
  move: "ed.hint.move",
  resize: "ed.hint.resize",
  wall: "ed.hint.wall",
  door: "ed.hint.door",
  window: "ed.hint.window",
  opening: "ed.hint.opening",
} as const satisfies Record<Tool, Parameters<Translate>[0]>;

function Stage({ mode }: { mode: Mode }) {
  const t = useT();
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
              data-label={t("ed.mode.2d")}
              onPointerDownCapture={() => viewEvents.getState().setKeyView("2d")}
            >
              <PlanCanvas mode="2d" interactive />
            </div>
            <div
              className={`editor-view ${keyView === "3d" ? "editor-view--keys" : ""}`}
              data-label={t("ed.mode.3d")}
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
            <b>{stats.area.toFixed(1)} m²</b> {t("ed.stat.area")}
          </span>
          <span>
            <b>{plan.furniture.length}</b> {t("ed.stat.items")}
          </span>
          {stats.ceiling > 0 && (
            <span>
              <b>{(stats.ceiling / 100).toFixed(2)} m</b> {t("ed.stat.ceiling")}
            </span>
          )}
          {editable && (viewMode === "2d" || viewMode === "split" || tool === "select") && (
            <span className="canvas-hint">
              {viewMode === "3d" ? t("ed.hint.3d") : t(toolHints[tool])}
            </span>
          )}
        </div>
      )}
    </>
  );
}

/** Round button at the top right of a view: puts the camera back to its default framing of the room. */
export function ResetViewButton() {
  const t = useT();
  return (
    <button type="button" className="view-reset" aria-label={t("ed.resetView")} title={t("ed.resetView")} onClick={() => viewEvents.getState().requestFit()}>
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

function CanvasToolbar({ editable }: { editable: boolean }) {
  const t = useT();
  const tool = useEditor((s) => s.tool);
  const viewMode = useEditor((s) => s.viewMode);
  const snap = useEditor((s) => s.snap);
  const selection = useEditor((s) => s.selection);
  const history = useHistory();
  const store = editorStore.getState();
  const drawing = viewMode === "2d" || viewMode === "split";
  const tools: { id: Tool; label: string; key: string; icon: React.ReactNode }[] = [
    { id: "select", label: "Select", key: "V", icon: <Icon name="cursor" /> },
    { id: "wall", label: t("ed.tool.wall"), key: "L", icon: <Icon name="wall" /> },
    { id: "door", label: t("ed.tool.door"), key: "E", icon: <Icon name="door" /> },
    { id: "window", label: t("ed.tool.window"), key: "N", icon: <Icon name="window" /> },
    { id: "opening", label: t("ed.tool.opening"), key: "O", icon: <Icon name="opening" /> },
  ];

  return (
    <div className="canvas-toolbar editor-toolbar" role="toolbar" aria-label={t("ed.tools.aria")}>
      {editable && drawing &&
        tools.map((item) => (
          <button
            key={item.id}
            type="button"
            className={tool === item.id ? "active" : ""}
            aria-pressed={tool === item.id}
            title={`${item.label} (${item.key})`}
            aria-label={item.label}
            onClick={() => store.setTool(item.id)}
          >
            {item.icon}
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
            onClick={() => store.setTool(tool === "move" ? "select" : "move")}
          >
            <Icon name="move" />
          </button>
          <button
            type="button"
            className={tool === "resize" ? "active" : ""}
            aria-pressed={tool === "resize"}
            aria-label="Stretch selected item along X / Y / Z"
            title="Stretch selected item — X / Y / Z dots (S)"
            onClick={() => store.setTool(tool === "resize" ? "select" : "resize")}
          >
            <ResizeDotsIcon />
          </button>
          <span />
          <button type="button" aria-label={t("ed.undo")} title={t("ed.undo.title")} disabled={!history.canUndo} onClick={history.undo}>
            <Icon name="undo" />
          </button>
          <button type="button" aria-label={t("ed.redo")} title={t("ed.redo.title")} disabled={!history.canRedo} onClick={history.redo}>
            <Icon name="redo" />
          </button>
          <button
            type="button"
            aria-label={t("ed.rotate")}
            title={t("ed.rotate.title")}
            disabled={selection?.kind !== "furniture"}
            onClick={() => selection && store.rotateBy(selection.id, 15)}
          >
            <Icon name="rotate" />
          </button>
          <button type="button" aria-label={t("ed.delete")} title={t("ed.delete.title")} disabled={!selection} onClick={() => store.removeSelected()}>
            <Icon name="trash" />
          </button>
          <span />
        </>
      )}
      <button type="button" aria-label={t("ed.fitView")} title={t("ed.fitView")} onClick={() => viewEvents.getState().requestFit()}>
        <Icon name="scan" />
      </button>
      {editable && (
        <button type="button" className={`editor-toolbar__snap ${snap ? "active" : ""}`} aria-pressed={snap} onClick={() => store.setSnap(!snap)}>
          {snap ? t("ed.snap.on") : t("ed.snap.off")}
        </button>
      )}
    </div>
  );
}

function LayersPanel({ onAdd, onAddRoom, status }: { onAdd: () => void; onAddRoom: () => void; status: ServiceStatusDto | null }) {
  const t = useT();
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
        <span className="eyebrow">{t("ed.layers")}</span>
      </div>
      <div className="left-panel-body">
      {kind === "house" && (
        <LayerGroup title={t("ed.layers.rooms")} count={rooms.length}>
          {rooms.length === 0 && <p className="layer-empty">{t("ed.layers.noRooms")}</p>}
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
              store.setTool("select");
              onAddRoom();
            }}
          >
            {t("ed.layers.addRoom")}
          </button>
        </LayerGroup>
      )}
      <LayerGroup title={kind === "house" ? t("ed.layers.shellHouse") : t("ed.layers.shellRoom")}>
        <button type="button" onClick={() => plan.walls[0] && store.select({ kind: "wall", id: plan.walls[0].id })}>
          {t("ed.layers.walls")} <small>{plan.walls.length}</small>
        </button>
        <button type="button" onClick={() => doors[0] && store.select({ kind: "opening", id: doors[0].id })}>
          {t("ed.layers.doors")} <small>{doors.length}</small>
        </button>
        <button type="button" onClick={() => windows[0] && store.select({ kind: "opening", id: windows[0].id })}>
          {t("ed.layers.windows")} <small>{windows.length}</small>
        </button>
      </LayerGroup>
      <LayerGroup title={t("ed.layers.furniture")} count={plan.furniture.length}>
        {plan.furniture.length === 0 && <p className="layer-empty">{t("ed.layers.noFurniture")}</p>}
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
                      : t("ed.gen.failedSelect")
                    : generating
                      ? gen?.status === "starting"
                        ? t("ed.gen.sending")
                        : job?.status === "pending" && job.step
                          ? job.step
                          : t("ed.gen.working")
                      : formatDimensions(f.dims)}
                </small>
              </div>
              {genFailed ? (
                <Status type="fail">Hi3D</Status>
              ) : generating ? (
                <span className="layer-spinner" role="img" aria-label={t("ed.gen.aria")} />
              ) : (
                <Status type={sev}>{sev === "fits" ? t("ed.sev.fits") : sev === "tight" ? t("ed.sev.tight") : t("ed.sev.issue")}</Status>
              )}
            </button>
          );
        })}
      </LayerGroup>
      <button className="add-furniture" type="button" onClick={onAdd} disabled={plan.walls.length === 0} title={plan.walls.length ? undefined : t("ed.addRoomFirst")}>
        <span>+</span> {t("ed.addFurniture")}
      </button>
      {status && (status.storage === "local" || !status.hi3d || !status.llm) && (
        <div className="service-note" role="note">
          <b>{t("ed.demo")}</b>
          {status.storage === "local" && <span>{t("ed.demo.local")}</span>}
          {!status.hi3d && <span>{t("ed.demo.hi3d")}</span>}
          {!status.llm && <span>{t("ed.demo.llm")}</span>}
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
  const { t, locale } = useI18n();
  const plan = usePlan();
  const fit = useFit();
  const total = plan.furniture.reduce((sum, f) => sum + (f.priceRM ?? 0), 0);
  const store = editorStore.getState();
  return (
    <>
      <div className="workspace-left__head">
        <span className="eyebrow">{t("ed.inRoom")}</span>
      </div>
      <div className="layer-group editor-layers">
        {plan.furniture.length === 0 && <p className="layer-empty">{t("ed.noPlaced")}</p>}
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
                  {f.priceRM !== null ? ` · RM ${f.priceRM.toLocaleString(LOCALE_LABELS[locale].dateLocale)}` : ""}
                </small>
              </div>
              <Status type={flagged ? "tight" : "fits"}>{flagged ? t("ed.check") : t("ed.sev.fits")}</Status>
            </button>
          );
        })}
      </div>
      {total > 0 && (
        <div className="shared-total">
          <span>{t("ed.total")}</span>
          <b>RM {total.toLocaleString(LOCALE_LABELS[locale].dateLocale)}</b>
        </div>
      )}
    </>
  );
}

export function NoticeToast() {
  const t = useT();
  const notice = useEditor((s) => s.notice);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => editorStore.getState().clearNotice(), notice.kind === "error" ? 6000 : 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  if (!notice) return null;
  return (
    <div className={`editor-toast editor-toast--${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}>
      <span aria-hidden="true">{notice.kind === "error" ? "!" : "✓"}</span>
      <p>{notice.text}</p>
      <button type="button" aria-label={t("ed.dismiss")} onClick={() => editorStore.getState().clearNotice()}>
        <Icon name="x" size={14} />
      </button>
    </div>
  );
}
