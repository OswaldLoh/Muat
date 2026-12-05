"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Furniture, Plan } from "@/domain/plan/plan";
import { emptyPlan } from "@/domain/plan/plan-operations";
import type { Translate } from "../i18n/translate";
import { formatDimensions } from "@/domain/shared/dimensions";
import { useCurrentUser } from "../auth/current-user";
import { useT } from "../i18n/provider";
import { categoryLabel } from "../i18n/labels";
import { Icon } from "../ui/icon";
import { AppLogo } from "../ui/primitives";
import { catalogueApi, type PresetDto } from "../catalogue/catalogue-api";
import { api, ApiError } from "./api";
import { useGenerationPoller, useServiceStatus } from "./hooks";
import { FurnitureInspector } from "./panels/inspector";
import { viewEvents } from "./scene/view-events";
import { editorStore, useEditor, useHistory, usePlan, type ViewMode } from "./store";
import { NoticeToast, ResetViewButton, WorkspaceMessage } from "./workspace";

const PlanCanvas = dynamic(() => import("./scene/plan-canvas").then((m) => m.PlanCanvas), {
  ssr: false,
  loading: () => <CanvasLoading />,
});

function CanvasLoading() {
  const t = useT();
  return <div className="canvas-loading">{t("ed.loading3d")}</div>;
}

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
function saveIntoRoom(projectId: string, t: Translate) {
  return async (edited: Furniture): Promise<Furniture> => {
    const project = await api.getProject(projectId);
    const current = project.plan.furniture.find((f) => f.id === edited.id);
    if (!current) throw new Error(t("fw.removed"));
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
  const t = useT();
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
          setError({ title: t("fw.notFound"), text: t("fw.notFoundBody") });
          return;
        }
        // projectId null: the room's autosave never sees this solo plan.
        editorStore.getState().load({ projectId: null, kind: "room", name: item.name, plan: soloPlan(item), readOnly: false });
        editorStore.setState({ selection: { kind: "furniture", id: item.id }, viewMode: "3d" });
        setOrigin({
          item,
          subtitle: t("fw.inRoom", { name: p.name }),
          back: { href: "/app", label: t("fw.dashboard") },
          open: { href: `/planner/${p.id}`, label: t("fw.openRoom") },
          save: saveIntoRoom(p.id, t),
        });
      })
      .catch(
        (e) =>
          live &&
          setError({
            title: e instanceof ApiError && e.status === 404 ? t("fw.notFound") : t("ed.wrong"),
            text: e instanceof ApiError ? e.message : t("fw.openFailed"),
          }),
      );
    return () => {
      live = false;
    };
  }, [projectId, furnitureId, t]);

  if (error) {
    return (
      <WorkspaceMessage title={error.title} text={error.text}>
        <Link className="app-button app-button--primary" href="/app">
          {t("fw.backDash")} <Icon name="arrow" size={16} />
        </Link>
      </WorkspaceMessage>
    );
  }
  if (!origin) return <WorkspaceMessage title={t("fw.opening")} />;
  return <FurnitureShell origin={origin} onSaved={(item) => setOrigin({ ...origin, item })} />;
}

/**
 * Editor for one catalogue preset (administrators, /app/catalogue/[id]): the same focused view as a
 * room's furniture, saving name, size, price and model back to the catalogue.
 */
export function PresetWorkspace({ presetId }: { presetId: string }) {
  const t = useT();
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    catalogueApi
      .list()
      .then((presets) => {
        if (!live) return;
        const preset = presets.find((p) => p.id === presetId);
        if (!preset) return setError(t("fw.preset.gone"));
        const item = presetItem(preset);
        editorStore.getState().load({ projectId: null, kind: "room", name: item.name, plan: soloPlan(item), readOnly: false });
        editorStore.setState({ selection: { kind: "furniture", id: item.id }, viewMode: "3d" });
        setOrigin({
          item,
          subtitle: t("fw.preset.sub", { category: categoryLabel(preset.category, t) }),
          back: { href: "/app/catalogue", label: t("fw.catalogue") },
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
              }),
            ),
        });
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : t("fw.preset.openFailed")));
    return () => {
      live = false;
    };
  }, [presetId, t]);

  if (error) {
    return (
      <WorkspaceMessage title={t("fw.preset.notFound")} text={error}>
        <Link className="app-button app-button--primary" href="/app/catalogue">
          {t("fw.backCat")} <Icon name="arrow" size={16} />
        </Link>
      </WorkspaceMessage>
    );
  }
  if (!origin) return <WorkspaceMessage title={t("fw.preset.opening")} />;
  return <FurnitureShell origin={origin} onSaved={(item) => setOrigin({ ...origin, item })} />;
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
  const t = useT();
  const user = useCurrentUser();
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
      const merged = await origin.save(edited);
      onSaved(merged);
      const store = editorStore.getState();
      if (store.plan.furniture[0] === edited) store.setSaveState("saved");
      else store.setSaveState("dirty");
      store.notify("info", t("fw.savedAt", { name: merged.name, dims: formatDimensions(merged.dims) }));
    } catch (e) {
      editorStore.getState().setSaveState("error");
      editorStore.getState().notify("error", e instanceof ApiError ? t("fw.saveFailedApi", { error: e.message }) : e instanceof Error ? e.message : t("fw.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const modes: { id: ViewMode; label: string }[] = [
    { id: "3d", label: "3D" },
    { id: "2d", label: t("fw.top") },
  ];

  return (
    <main className="workspace room-editor furniture-editor" data-testid="furniture-editor">
      <header className="workspace-topbar">
        <AppLogo />
        <div className="workspace-room-title">
          <Link href={origin.back.href}>
            <Icon name="chevron" size={16} /> {origin.back.label}
          </Link>
          <span />
          <div>
            <b>{item?.name ?? origin.item.name}</b>
            <small className={`save-state save-state--${saveState}`} aria-live="polite">
              {saveState === "saving" ? t("fw.saving") : dirty ? t("fw.unsaved") : origin.subtitle}
            </small>
          </div>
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
          {origin.open && (
            <Link href={origin.open.href}>
              <span>{origin.open.label}</span>
            </Link>
          )}
          <button className="workspace-share" type="button" data-testid="furniture-save" disabled={!dirty || saving} onClick={save}>
            {saving ? t("fw.saving") : dirty ? t("fw.save") : t("fw.saved")}
          </button>
          <span className="app-avatar" title={user?.name}>
            {user?.initials}
          </span>
        </div>
      </header>
      <div className="workspace-layout editor-layout furniture-editor__layout">
        <section className="workspace-canvas editor-stage" aria-label={t("fw.view")}>
          <div className="canvas-toolbar editor-toolbar" role="toolbar" aria-label={t("ed.tools.aria")}>
            <button type="button" aria-label={t("fw.undo")} title={t("fw.undo")} disabled={!history.canUndo} onClick={history.undo}>
              ↶
            </button>
            <button type="button" aria-label={t("fw.redo")} title={t("fw.redo")} disabled={!history.canRedo} onClick={history.redo}>
              ↷
            </button>
            <span />
            <button type="button" aria-label={t("fw.fitItem")} title={t("fw.fitItem")} onClick={() => viewEvents.getState().requestFit()}>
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
              <span className="canvas-hint">{t("fw.hint")}</span>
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
