"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import type { Furniture, Plan } from "@/domain/plan/plan";
import { emptyPlan } from "@/domain/plan/plan-operations";
import { formatDimensions } from "@/domain/shared/dimensions";
import { DEMO_USER } from "../auth/demo-user";
import { CollapsibleSection } from "../ui/collapsible";
import { Icon } from "../ui/icon";
import { Brand } from "../ui/primitives";
import { BusyLabel, Spinner } from "../ui/spinner";
import { catalogueApi, type PresetDto } from "../catalogue/catalogue-api";
import { api, ApiError, type ConceptDto, type LibraryItemDto, type ServiceStatusDto } from "./api";
import { newId } from "./ids";
import { useGenerationPoller, useServiceStatus } from "./hooks";
import { DescribeStep } from "./panels/add-furniture-flow";
import { FurnitureInspector } from "./panels/inspector";
import { viewEvents } from "./scene/view-events";
import { editorStore, useEditor, useHistory, usePlan, type ViewMode } from "./store";
import { NoticeToast, ResetViewButton, ResizeDotsIcon, WorkspaceMessage } from "./workspace";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

const PlanCanvas = dynamic(() => import("./scene/plan-canvas").then((m) => m.PlanCanvas), {
  ssr: false,
  loading: () => <div className="canvas-loading">Loading 3D view…</div>,
});

/**
 * Where the item being edited comes from and goes back to: a placement in a room, or a catalogue
 * preset (administrators). The shell only knows how to show it and to call `save`.
 */
type Origin = {
  item: Furniture;
  /** Shown under the name when there are no unsaved changes. */
  subtitle: string;
  back: { href: string; label: string };
  open: { href: string; label: string } | null;
  /** Persists the edited name, size, price and model; returns the stored item. */
  save: (edited: Furniture) => Promise<Furniture>;
};

/** Saves an edited item back into its room, reading the room fresh so edits made elsewhere are kept. */
function saveIntoRoom(projectId: string) {
  return async (edited: Furniture): Promise<Furniture> => {
    const project = await api.getProject(projectId);
    const current = project.plan.furniture.find((f) => f.id === edited.id);
    if (!current) throw new Error("This furniture was removed from its room");
    const merged: Furniture = {
      ...current,
      name: edited.name,
      dims: edited.dims,
      priceRM: edited.priceRM,
      modelUrl: edited.modelUrl,
      generationJobId: edited.generationJobId,
      category: edited.category ?? null,
      remark: edited.remark ?? null,
    };
    const plan = { ...project.plan, furniture: project.plan.furniture.map((f) => (f.id === merged.id ? merged : f)) };
    await api.saveProject(project.id, project.name, plan);
    return merged;
  };
}

/**
 * The item alone, centred on an empty floor, unlocked so its size can be edited. Its place in the
 * room (position, rotation, height off the floor, lock) is kept aside and restored on save.
 */
function soloPlan(item: Furniture): Plan {
  return { ...emptyPlan(), furniture: [{ ...item, position: { x: 0, y: 0 }, rotationDeg: 0, elevation: 0, locked: false }] };
}

/**
 * Editor for one furniture item, opened from the dashboard or the admin catalogue
 * (/planner/[id]/furniture/[furnitureId]).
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
        setOrigin({
          item,
          subtitle: `In ${p.name}`,
          back: { href: "/app", label: "Dashboard" },
          open: { href: `/planner/${p.id}`, label: "Open in room" },
          save: saveIntoRoom(p.id),
        });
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

/**
 * Editor for one catalogue preset (administrators, /app/catalogue/furniture/[id]): the same focused view as a
 * room's furniture, saving name, size, price and model back to the catalogue.
 */
export function PresetWorkspace({ presetId }: { presetId: string }) {
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    catalogueApi
      .list()
      .then((presets) => {
        if (!live) return;
        const preset = presets.find((p) => p.id === presetId);
        if (!preset) return setError("It may have been removed from the catalogue.");
        const item = presetItem(preset);
        editorStore.getState().load({ projectId: null, kind: "room", name: item.name, plan: soloPlan(item), readOnly: false });
        editorStore.setState({ selection: { kind: "furniture", id: item.id }, viewMode: "3d" });
        setOrigin({
          item,
          subtitle: `Catalogue · ${preset.category}`,
          back: { href: "/app/catalogue/furniture", label: "Catalogue" },
          open: null,
          save: async (edited) =>
            presetItem(
              await catalogueApi.update(preset.id, {
                name: edited.name,
                category: preset.category,
                dims: edited.dims,
                modelUrl: edited.modelUrl,
                sourceImageUrl: preset.sourceImageUrl,
                sellerUrl: preset.sellerUrl,
                priceRM: edited.priceRM,
                remark: preset.remark,
              }),
            ),
        });
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : "Couldn't open this item"));
    return () => {
      live = false;
    };
  }, [presetId]);

  if (error) {
    return (
      <WorkspaceMessage title="We couldn't find this catalogue item" text={error}>
        <Link className="app-button app-button--primary" href="/app/catalogue/furniture">
          Back to the catalogue <Icon name="arrow" size={16} />
        </Link>
      </WorkspaceMessage>
    );
  }
  if (!origin) return <WorkspaceMessage title="Opening the catalogue item…" />;
  return <FurnitureShell origin={origin} onSaved={(item) => setOrigin({ ...origin, item })} />;
}

/**
 * Editor for an item of "My furniture" that is in no room yet (/app/furniture/[id]), e.g. one saved
 * from Add furniture. Same focused view; Save writes back to the furniture library.
 */
export function LibraryItemWorkspace({ itemId }: { itemId: string }) {
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api
      .getLibraryItem(itemId)
      .then((dto) => {
        if (!live) return;
        const item = libraryFurniture(dto);
        editorStore.getState().load({ projectId: null, kind: "room", name: item.name, plan: soloPlan(item), readOnly: false });
        editorStore.setState({ selection: { kind: "furniture", id: item.id }, viewMode: "3d" });
        setOrigin({
          item,
          subtitle: dto.usedIn ? `In ${dto.usedIn}` : "Your furniture · not in a room yet",
          back: { href: "/app#furniture", label: "Dashboard" },
          open: null,
          save: async (edited) =>
            libraryFurniture(
              await api.updateLibraryItem(dto.id, {
                name: edited.name,
                dims: edited.dims,
                priceRM: edited.priceRM,
                sourceImageUrl: edited.sourceImageUrl,
                modelUrl: edited.modelUrl,
                sellerUrl: dto.sellerUrl,
                category: edited.category ?? null,
                remark: edited.remark ?? null,
                generationJobId: edited.modelUrl ? null : edited.generationJobId,
              }),
            ),
        });
      })
      .catch((e) => live && setError(e instanceof ApiError ? e.message : "Couldn't open this item"));
    return () => {
      live = false;
    };
  }, [itemId]);

  if (error) {
    return (
      <WorkspaceMessage title="We couldn't find this furniture" text={error}>
        <Link className="app-button app-button--primary" href="/app">
          Back to dashboard <Icon name="arrow" size={16} />
        </Link>
      </WorkspaceMessage>
    );
  }
  if (!origin) return <WorkspaceMessage title="Opening your furniture…" />;
  return <FurnitureShell origin={origin} onSaved={(item) => setOrigin({ ...origin, item })} />;
}

/** A library item as a furniture item, so the editor and inspector can show it. */
function libraryFurniture(i: LibraryItemDto): Furniture {
  return {
    id: i.id,
    name: i.name,
    dims: i.dims,
    position: { x: 0, y: 0 },
    rotationDeg: 0,
    elevation: 0,
    locked: false,
    modelUrl: i.modelUrl,
    generationJobId: i.generationJobId,
    sourceImageUrl: i.sourceImageUrl,
    priceRM: i.priceRM,
    sellerUrl: i.sellerUrl,
    category: i.category,
    remark: i.remark,
    itemId: i.id,
  };
}

/** A preset as a furniture item, so the editor and inspector can show it. */
function presetItem(p: PresetDto): Furniture {
  return {
    id: p.id,
    name: p.name,
    dims: p.dims,
    position: { x: 0, y: 0 },
    rotationDeg: 0,
    elevation: 0,
    locked: false,
    modelUrl: p.modelUrl,
    generationJobId: null,
    sourceImageUrl: p.sourceImageUrl,
    priceRM: p.priceRM,
    sellerUrl: p.sellerUrl,
    itemId: p.id,
  };
}

function FurnitureShell({ origin, onSaved }: { origin: Origin; onSaved: (item: Furniture) => void }) {
  const status = useServiceStatus();
  const plan = usePlan();
  const viewMode = useEditor((s) => s.viewMode);
  const saveState = useEditor((s) => s.saveState);
  const tool = useEditor((s) => s.tool);
  // A value still being typed (a live preview) counts as an unsaved change too.
  const previewing = useEditor((s) => s.preview !== null);
  const history = useHistory();
  const item = plan.furniture[0];
  const [saving, setSaving] = useState(false);

  // Resize is the headline edit in this workspace, so turn it on by default.
  useEffect(() => {
    if (editorStore.getState().tool !== "resize") editorStore.getState().setTool("resize");
  }, []);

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
      const merged = await origin.save(edited);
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
        <Brand href="/app" />
        <div className="workspace-room-title">
          <Link href={origin.back.href}>
            <Icon name="chevron" size={16} /> {origin.back.label}
          </Link>
          <span />
          <div>
            <b>{item?.name ?? origin.item.name}</b>
            <small className={`save-state save-state--${saveState}`} aria-live="polite">
              {saveState === "saving" ? "Saving…" : dirty ? "Unsaved changes" : origin.subtitle}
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
          {origin.open && (
            <Link href={origin.open.href}>
              <span>{origin.open.label}</span>
            </Link>
          )}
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
            <button
              type="button"
              className={tool === "resize" ? "active" : ""}
              aria-pressed={tool === "resize"}
              aria-label="Stretch the item along X / Y / Z"
              title="Stretch — X / Y / Z dots"
              onClick={() => editorStore.getState().setTool(tool === "resize" ? "select" : "resize")}
            >
              <ResizeDotsIcon />
            </button>
            <span />
            <button type="button" aria-label="Undo" title="Undo" disabled={!history.canUndo} onClick={history.undo}>
              <Icon name="undo" />
            </button>
            <button type="button" aria-label="Redo" title="Redo" disabled={!history.canRedo} onClick={history.redo}>
              <Icon name="redo" />
            </button>
            <span />
            <button type="button" aria-label="Fit item in view" title="Fit item in view" onClick={() => viewEvents.getState().requestFit()}>
              <Icon name="scan" />
            </button>
          </div>
          <div className="editor-views editor-views--3d">
            <div className="editor-view">
              {/* Furniture-only canvas: no walls to draw, but the resize gizmo on the item itself is on. */}
              <PlanCanvas key={viewMode} mode={viewMode === "2d" ? "2d" : "3d"} interactive={false} singleItem />
              <ResetViewButton />
            </div>
          </div>
          {item && (
            <div className="canvas-bottom">
              <span>
                <b>{formatDimensions(item.dims)}</b> W × D × H
              </span>
              <span className="canvas-hint">Drag to orbit · scroll to zoom · drag the X / Y / Z dots to stretch, or change the size on the right, then Save</span>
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

/** A blank item to edit before it exists anywhere, centred on an empty floor. */
function draftItem(): Furniture {
  return {
    id: newId(),
    name: "",
    dims: { w: 80, d: 80, h: 80 },
    position: { x: 0, y: 0 },
    rotationDeg: 0,
    elevation: 0,
    locked: false,
    modelUrl: null,
    generationJobId: null,
    sourceImageUrl: null,
    priceRM: null,
    sellerUrl: null,
  };
}

/**
 * "Add furniture" from the dashboard (/app/furniture/new): the item viewer with nothing in it yet,
 * and no room. The right panel carries every input needed to create the item — photo, name, price,
 * dimensions, a 3D model (Hi3D from a photo, or a .glb) — and the size can be dialled in against a
 * direct 3D view. Save puts it in "My furniture"; it is placed in a room later from Add furniture.
 */
export function NewFurnitureWorkspace() {
  const status = useServiceStatus();
  // A fresh, empty draft every time the page is shown. Next.js keeps a page's state alive when you
  // navigate away and back, so a load done once would bring back the last item (and Save would add
  // it a second time). Layout effects re-run each time the page is shown again, before it paints.
  // projectId null: no autosave ever sees this draft; nothing exists on the server until Save.
  useLayoutEffect(() => {
    const draft = draftItem();
    editorStore.getState().load({ projectId: null, kind: "room", name: "New furniture", plan: soloPlan(draft), readOnly: false });
    editorStore.setState({ selection: { kind: "furniture", id: draft.id }, viewMode: "3d" });
  }, []);
  // Keyed by the draft, so the shell's own state (saving, notes) starts over with each new draft.
  const draftId = useEditor((s) => s.plan.furniture[0]?.id ?? "none");

  return <NewFurnitureShell key={draftId} status={status} />;
}

function NewFurnitureShell({ status }: { status: ServiceStatusDto | null }) {
  const router = useRouter();
  const plan = usePlan();
  const viewMode = useEditor((s) => s.viewMode);
  const tool = useEditor((s) => s.tool);
  const history = useHistory();
  const item = plan.furniture[0];
  const generating = useEditor((s) => {
    const it = s.plan.furniture[0];
    if (!it || it.modelUrl) return false;
    return s.itemGen[it.id]?.status === "starting" || (it.generationJobId ? s.jobs[it.generationJobId]?.status === "pending" : false);
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Hi3D jobs started here are polled so the model lands on the item while the page is open.
  useGenerationPoller();

  useEffect(() => {
    if (editorStore.getState().tool !== "resize") editorStore.getState().setTool("resize");
  }, []);

  // The item is always the selection: re-select it if a click on empty floor cleared it.
  useEffect(
    () =>
      editorStore.subscribe((s) => {
        const only = s.plan.furniture[0];
        if (only && s.selection?.id !== only.id) editorStore.setState({ selection: { kind: "furniture", id: only.id } });
      }),
    [],
  );

  useEffect(() => {
    if (saved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saved]);

  /** Saves the item to "My furniture" (no room), then goes back to the dashboard's furniture list. */
  const save = async () => {
    if (editorStore.getState().preview) editorStore.getState().commitPreview();
    const draft = editorStore.getState().plan.furniture[0];
    if (!draft) return;
    setSaving(true);
    try {
      const item = await api.addLibraryItem({
        name: draft.name.trim() || "Furniture",
        dims: draft.dims,
        priceRM: draft.priceRM,
        sourceImageUrl: draft.sourceImageUrl,
        modelUrl: draft.modelUrl,
        category: draft.category ?? null,
        remark: draft.remark ?? null,
        generationJobId: draft.modelUrl ? null : draft.generationJobId,
      });
      setSaved(true);
      router.replace(`/app?saved=${encodeURIComponent(item.name)}#furniture`);
    } catch (e) {
      editorStore.getState().notify("error", e instanceof ApiError ? `Couldn't save: ${e.message}` : "Couldn't save this item");
      setSaving(false);
    }
  };

  const modes: { id: ViewMode; label: string }[] = [
    { id: "3d", label: "3D" },
    { id: "2d", label: "Top view" },
  ];

  return (
    <main className="workspace room-editor furniture-editor" data-testid="new-furniture-editor">
      <header className="workspace-topbar">
        <Brand href="/app" />
        <div className="workspace-room-title">
          <Link href="/app">
            <Icon name="chevron" size={16} /> Dashboard
          </Link>
          <span />
          <div>
            <b>{item?.name || "New furniture"}</b>
            <small className="save-state save-state--dirty" aria-live="polite">
              {generating ? "Building the 3D model…" : "Not saved yet"}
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
          <button
            className="workspace-share"
            type="button"
            data-testid="new-furniture-save"
            disabled={saving || generating}
            title={generating ? "Wait until Hi3D finishes the 3D model" : undefined}
            onClick={save}
          >
            <BusyLabel busy={saving ? "Saving…" : generating && "Building 3D…"}>Save</BusyLabel>
          </button>
          <span className="app-avatar" title={DEMO_USER.name}>
            {DEMO_USER.initials}
          </span>
        </div>
      </header>
      <div className="workspace-layout editor-layout furniture-editor__layout">
        <section className="workspace-canvas editor-stage" aria-label="Furniture view">
          <div className="canvas-toolbar editor-toolbar" role="toolbar" aria-label="Editor tools">
            <button
              type="button"
              className={tool === "resize" ? "active" : ""}
              aria-pressed={tool === "resize"}
              aria-label="Stretch the item along X / Y / Z"
              title="Stretch — X / Y / Z dots"
              onClick={() => editorStore.getState().setTool(tool === "resize" ? "select" : "resize")}
            >
              <ResizeDotsIcon />
            </button>
            <span />
            <button type="button" aria-label="Undo" title="Undo" disabled={!history.canUndo} onClick={history.undo}>
              <Icon name="undo" />
            </button>
            <button type="button" aria-label="Redo" title="Redo" disabled={!history.canRedo} onClick={history.redo}>
              <Icon name="redo" />
            </button>
            <span />
            <button type="button" aria-label="Fit item in view" title="Fit item in view" onClick={() => viewEvents.getState().requestFit()}>
              <Icon name="scan" />
            </button>
          </div>
          <div className="editor-views editor-views--3d">
            <div className="editor-view">
              {/* Furniture-only canvas: no walls to draw, but the resize gizmo on the item itself is on. */}
              <PlanCanvas key={viewMode} mode={viewMode === "2d" ? "2d" : "3d"} interactive={false} singleItem />
              <ResetViewButton />
            </div>
          </div>
          {item && (
            <div className="canvas-bottom">
              <span>
                <b>{formatDimensions(item.dims)}</b> W × D × H
              </span>
              <span className="canvas-hint">Drag to orbit · scroll to zoom · drag the X / Y / Z dots to stretch · fill in the details on the right, then Save</span>
            </div>
          )}
        </section>
        <aside className="workspace-right editor-right">
          <div className="right-panel-body">{item && <NewFurnitureInspector key={item.id} item={item} status={status} />}</div>
        </aside>
      </div>
      <NoticeToast />
    </main>
  );
}

type PhotoNote = { kind: "ai" | "warn" | "pending" | "error"; text: string };

/**
 * Right panel for a brand-new item: a photo step (AI reads name, price and size) above the usual
 * name/price/dimensions fields, so filling it in and watching the 3D box resize is one motion.
 */
function NewFurnitureInspector({ item, status }: { item: Furniture; status: ServiceStatusDto | null }) {
  const [note, setNote] = useState<PhotoNote | null>(null);
  const [busy, setBusy] = useState(false);
  const [describing, setDescribing] = useState(false);

  const patch = (p: Partial<Furniture>) =>
    editorStore.getState().apply((plan) => ({ ...plan, furniture: plan.furniture.map((f) => (f.id === item.id ? { ...f, ...p } : f)) }));

  /** Starts Hi3D image-to-3D with no room (projectId null); the poller drops the model onto the item. */
  const startHi3d = async (imageUrl: string) => {
    const store = editorStore.getState();
    store.setItemGen(item.id, { status: "starting" });
    try {
      const started = await api.requestGeneration(null, [imageUrl]);
      store.setItemGen(item.id, null);
      store.setItemJob(item.id, started.id);
      store.setJob(started.id, { status: "pending", step: null });
    } catch (e) {
      store.setItemGen(item.id, { status: "error", reason: e instanceof ApiError ? e.message : "Could not start Hi3D" });
    }
  };

  /** Text to 3D: the chosen generated image becomes the item's photo, then Hi3D builds the model from it. */
  const pickConcept = (concept: ConceptDto, url: string) => {
    setDescribing(false);
    const current = editorStore.getState().plan.furniture.find((f) => f.id === item.id) ?? item;
    patch({
      sourceImageUrl: url,
      name: current.name || concept.name,
      dims: { w: concept.dims.w ?? current.dims.w, d: concept.dims.d ?? current.dims.d, h: concept.dims.h ?? current.dims.h },
    });
    const sized = [concept.dims.w, concept.dims.d, concept.dims.h].every((v) => v !== null);
    if (!status?.hi3d) {
      setNote({ kind: "warn", text: "Image added. Hi3D isn't connected on this server: upload a .glb below, or save it as a true-size box." });
      return;
    }
    setNote(
      sized
        ? { kind: "ai", text: "Hi3D is building the 3D model from your image. Check the size below while it works, then Save." }
        : { kind: "warn", text: "Hi3D is building the 3D model. Generated images have no real size: set the width, depth and height below, then Save." },
    );
    void startHi3d(url);
  };

  const readPhoto = async (file: File) => {
    if (!IMAGE_TYPES.includes(file.type)) {
      setNote({ kind: "error", text: "Use a JPEG, PNG or WebP image (iPhone HEIC photos: share them as JPEG)." });
      return;
    }
    setBusy(true);
    setNote({ kind: "pending", text: "Uploading your photo…" });
    try {
      const { url } = await api.uploadImage(file);
      patch({ sourceImageUrl: url });
      if (!status?.llm) {
        setNote({ kind: "warn", text: "Photo uploaded. Automatic size reading is off on this server: enter the size from the listing or tag." });
        return;
      }
      setNote({ kind: "pending", text: "Photo uploaded. Reading name, price and size…" });
      const details = await api.extractListing(url);
      const current = editorStore.getState().plan.furniture.find((f) => f.id === item.id);
      patch({
        name: current?.name || details.name || current?.name || "",
        priceRM: current?.priceRM ?? (details.priceRM !== null ? details.priceRM : null),
        dims: {
          w: details.dims.w ?? current?.dims.w ?? item.dims.w,
          d: details.dims.d ?? current?.dims.d ?? item.dims.d,
          h: details.dims.h ?? current?.dims.h ?? item.dims.h,
        },
      });
      const missing = [details.dims.w, details.dims.d, details.dims.h].some((v) => v === null);
      setNote(
        missing
          ? { kind: "warn", text: "We couldn't read every measurement. Check the dimensions below." }
          : { kind: "ai", text: "We found these details in your photo. Check them before you save." },
      );
    } catch (e) {
      setNote({ kind: "error", text: e instanceof ApiError ? e.message : "Couldn't read the photo" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="properties-panel new-item-photo">
      {status?.imageGen && !item.modelUrl && (
        <CollapsibleSection title="Describe it" className="property-section">
          <button className="app-button app-button--primary" type="button" disabled={busy} onClick={() => setDescribing(true)}>
            <Icon name="spark" size={16} /> {item.sourceImageUrl ? "Draw a new image from a description" : "Text to 3D: describe the item"}
          </button>
          <p className="inspector-hint">AI draws 2 options; pick one and Hi3D builds the 3D model from it.</p>
        </CollapsibleSection>
      )}
      {describing && (
        <div
          className="flow-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Describe your furniture"
          onKeyDown={(e) => e.key === "Escape" && setDescribing(false)}
        >
          <div className="flow-panel">
            <header className="flow-panel__header">
              <div>
                <span className="eyebrow">Text to 3D</span>
                <h2>Describe your furniture</h2>
              </div>
              <button type="button" onClick={() => setDescribing(false)} aria-label="Close">
                <Icon name="x" />
              </button>
            </header>
            <DescribeStep useLabel={status?.hi3d ? "Use this image and build the 3D model" : "Use this image"} onUse={pickConcept} />
          </div>
        </div>
      )}
      <CollapsibleSection title="Photo" className="property-section">
        <label className={`upload-drop upload-drop--compact ${item.sourceImageUrl ? "upload-drop--has-photo" : ""}`} aria-disabled={busy}>
          <input
            type="file"
            accept={IMAGE_TYPES.join(",")}
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void readPhoto(file);
              e.target.value = "";
            }}
          />
          {item.sourceImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.sourceImageUrl} alt="" className="upload-drop__preview" />
          ) : (
            <span>
              <Icon name="scan" size={22} />
            </span>
          )}
          <div>
            <b>{item.sourceImageUrl ? "Replace photo" : "Choose a photo or screenshot"}</b>
            <p>{status?.llm ? "AI reads the name, price and size" : "JPEG, PNG or WebP"}</p>
          </div>
        </label>
        {note && (
          <div className={`ai-note ai-note--${note.kind}`} aria-live="polite">
            {note.kind === "pending" ? (
              <Spinner size={17} />
            ) : (
              <Icon name={note.kind === "ai" ? "spark" : note.kind === "error" ? "x" : "measure"} size={17} />
            )}
            <p>{note.text}</p>
          </div>
        )}
      </CollapsibleSection>
      </div>
      <FurnitureInspector item={item} readOnly={false} status={status} focused />
    </>
  );
}
