"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useI18n, useT } from "../../i18n/provider";
import type { Furniture, Opening, Plan, Room, Wall } from "@/domain/plan/plan";
import { moveFurniture, resizeFurniture, rotateFurniture, setFurnitureElevation, updateWall } from "@/domain/plan/plan-operations";
import { moveRoom, resizeRoom, roomInterior, roomSize } from "@/domain/plan/rooms";
import { wallDirection, wallLength } from "@/domain/plan/plan-geometry";
import { planBounds } from "@/domain/plan/snapping";
import { formatDimensions } from "@/domain/shared/dimensions";
import { add, scale } from "@/domain/shared/vec2";
import { CollapsibleSection } from "../../ui/collapsible";
import { FurnitureThumb } from "../../ui/furniture-thumb";
import { OpeningModelPicker } from "./opening-model-picker";
import { PlacementPicker } from "./placement-picker";
import { Icon } from "../../ui/icon";
import { PoweredByHi3D, Status } from "../../ui/primitives";
import { BusyLabel, Spinner } from "../../ui/spinner";
import { catalogueApi } from "../../catalogue/catalogue-api";
import { api, ApiError, type ProjectDto, type ServiceStatusDto } from "../api";
import { innerLength } from "../scene/labels";
import { editorStore, useEditor, useFit, usePlan } from "../store";

/**
 * Number input. With `live`, every valid keystroke updates the room immediately (a preview) and
 * blur/Enter keeps it as one undo step; Escape cancels. Without it, the value commits on blur/Enter.
 */
function NumberField({
  label,
  value,
  min,
  step = 1,
  disabled,
  live,
  onCommit,
}: {
  label: string;
  value: number;
  min?: number;
  step?: number;
  disabled?: boolean;
  live?: (value: number) => (plan: Plan) => Plan;
  onCommit?: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? String(Math.round(value * 10) / 10);
  const parse = (text: string) => (text.trim() === "" ? NaN : Number(text));
  const change = (text: string) => {
    setDraft(text);
    const n = parse(text);
    if (live && Number.isFinite(n) && (min === undefined || n >= min)) editorStore.getState().previewEdit(live(n));
  };
  const commit = () => {
    if (draft === null) return;
    const n = parse(draft);
    setDraft(null);
    const store = editorStore.getState();
    if (live) {
      if (store.preview) store.commitPreview();
      return;
    }
    if (Number.isFinite(n) && n !== value) onCommit?.(n);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") e.currentTarget.blur();
    if (e.key === "Escape") {
      setDraft(null);
      if (live) editorStore.getState().setPreview(null);
      e.currentTarget.blur();
    }
  };
  return (
    <label>
      <span>{label}</span>
      <input
        type="number"
        inputMode="decimal"
        min={min}
        step={step}
        value={shown}
        disabled={disabled}
        onChange={(e) => change(e.target.value)}
        onBlur={commit}
        onKeyDown={onKey}
      />
    </label>
  );
}

export function Inspector({ status }: { status: ServiceStatusDto | null }) {
  const plan = usePlan();
  const selection = useEditor((s) => s.selection);
  const readOnly = useEditor((s) => s.readOnly);
  const kind = useEditor((s) => s.kind);

  if (selection?.kind === "furniture") {
    const item = plan.furniture.find((f) => f.id === selection.id);
    if (item) return <FurnitureInspector key={item.id} item={item} readOnly={readOnly} status={status} />;
  }
  if (selection?.kind === "wall") {
    const wall = plan.walls.find((w) => w.id === selection.id);
    if (wall) return <WallInspector key={wall.id} plan={plan} wall={wall} readOnly={readOnly} />;
  }
  if (selection?.kind === "opening") {
    const opening = plan.openings.find((o) => o.id === selection.id);
    if (opening) {
      const thickness = plan.walls.find((w) => w.id === opening.wallId)?.thickness ?? 10;
      return <OpeningInspector key={opening.id} opening={opening} wallThickness={thickness} readOnly={readOnly} />;
    }
  }
  if (selection?.kind === "room") {
    const room = (plan.rooms ?? []).find((r) => r.id === selection.id);
    if (room) return <RoomInspector key={room.id} plan={plan} room={room} readOnly={readOnly} />;
  }
  if (kind === "house" && !readOnly) {
    return (
      <>
        <QuickRoom house roomCount={(plan.rooms ?? []).length} />
        {plan.walls.length > 0 && <RoomSummary plan={plan} readOnly={readOnly} compact />}
      </>
    );
  }
  if (plan.walls.length === 0 && !readOnly) return <QuickRoom />;
  return <RoomSummary plan={plan} readOnly={readOnly} />;
}

/**
 * Properties of one furniture item. `focused` is the single-item editor (opened from the dashboard):
 * no room around it, so position, duplicate and delete are hidden.
 */
export function FurnitureInspector({
  item,
  readOnly,
  status,
  focused = false,
}: {
  item: Furniture;
  readOnly: boolean;
  status: ServiceStatusDto | null;
  focused?: boolean;
}) {
  const { t, locale } = useI18n();
  const store = editorStore.getState();
  const job = useEditor((s) => (item.generationJobId ? s.jobs[item.generationJobId] : undefined));
  const gen = useEditor((s) => s.itemGen[item.id]);
  const projectId = useEditor((s) => s.projectId);
  const fit = useFit();
  const issues = fit.issues.filter((i) => i.furnitureIds.includes(item.id));
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const locked = item.locked || readOnly;
  const wallItem = item.placement === "wall";

  useEffect(() => {
    if (!focused || readOnly) return;
    catalogueApi.categories().then((cats) => setCategories(cats.map((c) => c.name))).catch(() => {});
  }, [focused, readOnly]);

  const attachGlb = async (file: File | undefined) => {
    if (!file) return;
    setBusy(t("insp.uploading"));
    try {
      const { modelUrl } = await api.uploadModel(file);
      editorStore.getState().attachItemModel(item.id, modelUrl);
      editorStore.getState().notify("info", t("insp.attached", { dims: formatDimensions(item.dims) }));
    } catch (error) {
      editorStore.getState().notify("error", error instanceof ApiError ? error.message : t("insp.uploadFailed"));
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  /** Starts Hi3D image-to-3D for this item. Works outside a room too (Add furniture: projectId null). */
  const startHi3d = async (imageUrl: string) => {
    const store = editorStore.getState();
    store.setItemGen(item.id, { status: "starting" });
    try {
      const started = await api.requestGeneration(projectId, [imageUrl]);
      store.setItemGen(item.id, null);
      store.setItemJob(item.id, started.id);
      store.setJob(started.id, { status: "pending", step: null });
    } catch (error) {
      store.setItemGen(item.id, { status: "error", reason: error instanceof ApiError ? error.message : t("insp.hi3dStartFailed") });
    }
  };

  const retryHi3d = () => item.sourceImageUrl && startHi3d(item.sourceImageUrl);

  /** "Generate 3D from a photo": upload the photo, keep it as the item's photo, then start Hi3D. */
  const generateFromPhoto = async (file: File | undefined) => {
    if (photoRef.current) photoRef.current.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      editorStore.getState().notify("error", "Use a JPEG, PNG or WebP photo (iPhone HEIC photos: share them as JPEG)");
      return;
    }
    setBusy("Uploading photo…");
    try {
      const { url } = await api.uploadImage(file);
      editorStore.getState().renameItem(item.id, { sourceImageUrl: url });
      setBusy(null);
      await startHi3d(url);
    } catch (error) {
      editorStore.getState().notify("error", error instanceof ApiError ? error.message : "Uploading the photo failed");
      setBusy(null);
    }
  };

  const generating = gen?.status === "starting" || job?.status === "pending";

  const modelState = item.modelUrl
    ? { type: "fits" as const, label: t("insp.model.has"), note: t("insp.model.scaled", { dims: formatDimensions(item.dims) }) }
    : gen?.status === "starting"
      ? { type: "tight" as const, label: t("insp.model.sending"), note: t("insp.model.uploadingPhoto") }
      : gen?.status === "error"
        ? { type: "fail" as const, label: t("insp.model.failed"), note: gen.reason }
        : job?.status === "pending"
      ? { type: "tight" as const, label: t("insp.model.generating"), note: job.step ?? t("insp.model.building") }
      : job?.status === "failed"
        ? { type: "fail" as const, label: t("insp.model.genFailed"), note: job.reason }
        : { type: "tight" as const, label: t("insp.model.box"), note: t("insp.model.boxNote") };

  return (
    <div className="properties-panel">
      <div className="selection-title">
        <div className="selection-thumb">
          <FurnitureThumb modelUrl={item.modelUrl} sourceImageUrl={item.sourceImageUrl} fallback={<span className="selection-thumb__box" />} />
        </div>
        <div>
          <span className="eyebrow">Selected item</span>
          <h2>{item.name || "Unnamed item"}</h2>
          <p>{item.priceRM !== null ? `RM ${item.priceRM.toLocaleString("en-MY")}` : "No price"}</p>
        </div>
      </div>

      <div className="property-section">
        <div className="model-state">
          {generating ? (
            <span className="model-state__busy">
              <Spinner size={16} /> {modelState.label}
            </span>
          ) : (
            <Status type={modelState.type}>{modelState.label}</Status>
          )}
          <small>{modelState.note}</small>
        </div>
        {issues.length > 0 && !focused && (
          <ul className="inspector-issues">
            {issues.map((i, n) => (
              <li key={n} className={i.severity === "doesnt-fit" ? "fail" : "tight"}>
                {i.message}
              </li>
            ))}
          </ul>
        )}
        {!readOnly && !item.modelUrl && !generating && (
          <div className="inspector-model-actions">
            <input ref={fileRef} type="file" accept=".glb,model/gltf-binary" hidden onChange={(e) => attachGlb(e.target.files?.[0])} />
            <input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => generateFromPhoto(e.target.files?.[0])} />
            {status?.hi3d &&
              (item.sourceImageUrl ? (
                // The item already has a photo: build from it, or pick a different one.
                <>
                  <button className="app-button app-button--primary" type="button" disabled={Boolean(busy)} onClick={retryHi3d}>
                    <Icon name="spark" size={16} /> {job?.status === "failed" || gen?.status === "error" ? "Retry 3D model from this photo" : "Generate 3D from this photo"}
                  </button>
                  <button className="app-button app-button--ghost" type="button" disabled={Boolean(busy)} onClick={() => photoRef.current?.click()}>
                    <BusyLabel busy={busy === "Uploading photo…" && busy}>Use a different photo</BusyLabel>
                  </button>
                </>
              ) : (
                <button className="app-button app-button--primary" type="button" disabled={Boolean(busy)} onClick={() => photoRef.current?.click()}>
                  <BusyLabel busy={busy === "Uploading photo…" && busy}>
                    <Icon name="spark" size={16} /> Generate 3D from a photo
                  </BusyLabel>
                </button>
              ))}
            <button className="app-button app-button--secondary" type="button" disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}>
              <BusyLabel busy={busy === "Uploading model…" && busy}>Upload 3D model (.glb)</BusyLabel>
            </button>
            {status?.hi3d && <PoweredByHi3D className="flow-powered" size={14} />}
          </div>
        )}
      </div>

      {!readOnly && (
        <CollapsibleSection title={t("insp.nameAndPrice")} className="property-section">
          <div className="inspector-stack">
            <label>
              <span>{t("insp.name")}</span>
              <input
                defaultValue={item.name}
                onBlur={(e) => e.target.value !== item.name && store.renameItem(item.id, { name: e.target.value })}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              />
            </label>
            <NumberField
              label={t("insp.price")}
              value={item.priceRM ?? 0}
              min={0}
              onCommit={(v) => store.renameItem(item.id, { priceRM: v > 0 ? v : null })}
            />
            {focused && (
              <>
                <label>
                  <span>Category</span>
                  <select
                    value={item.category ?? ""}
                    onChange={(e) => store.renameItem(item.id, { category: e.target.value || null, remark: e.target.value !== "Other" ? null : item.remark ?? null })}
                  >
                    <option value="">No category</option>
                    {item.category && !categories.includes(item.category) && (
                      <option value={item.category}>{item.category}</option>
                    )}
                    {categories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>
                {item.category?.toLowerCase() === "other" && (
                  <label>
                    <span>Describe this item</span>
                    <input
                      defaultValue={item.remark ?? ""}
                      placeholder="e.g. Piano, fish tank, art piece"
                      onBlur={(e) => store.renameItem(item.id, { remark: e.target.value.trim() || null })}
                      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    />
                  </label>
                )}
              </>
            )}
          </div>
        </CollapsibleSection>
      )}

      <PlacementSection item={item} locked={locked} readOnly={readOnly} />

      <CollapsibleSection title={t("insp.dimensions")} className="property-section">
        <div className="property-grid">
          <NumberField label={t("insp.w")} value={item.dims.w} min={1} disabled={locked} live={(w) => (p) => resizeFurniture(p, item.id, { ...item.dims, w })} />
          <NumberField label={t("insp.d")} value={item.dims.d} min={1} disabled={locked} live={(d) => (p) => resizeFurniture(p, item.id, { ...item.dims, d })} />
          <NumberField label={t("insp.h")} value={item.dims.h} min={1} disabled={locked} live={(h) => (p) => resizeFurniture(p, item.id, { ...item.dims, h })} />
        </div>
      </CollapsibleSection>

      {!focused && (
      <CollapsibleSection title={t("insp.position")} className="property-section">
        <div className="property-grid">
          <NumberField label="X · cm" value={item.position.x} disabled={locked} live={(x) => (p) => moveFurniture(p, item.id, { ...item.position, x })} />
          <NumberField label="Y · cm" value={item.position.y} disabled={locked} live={(y) => (p) => moveFurniture(p, item.id, { ...item.position, y })} />
          <NumberField label="Z · cm" value={item.elevation} min={0} disabled={locked} live={(z) => (p) => setFurnitureElevation(p, item.id, z)} />
        </div>
        <p className="inspector-hint">
          {wallItem
            ? t("insp.hint.wallItem")
            : t("insp.hint.floorItem")}
        </p>
        {!wallItem && (
        <div className="property-grid property-grid--two">
          <NumberField label={t("insp.rotate")} value={item.rotationDeg} step={15} disabled={locked} live={(r) => (p) => rotateFurniture(p, item.id, r)} />
          {!readOnly && (
            <div className="rotate-buttons">
              <span>{t("insp.turn")}</span>
              <div>
                <button type="button" disabled={locked} onClick={() => store.rotateBy(item.id, -15)} aria-label={t("insp.cw")}>
                  ↻ 15°
                </button>
                <button type="button" disabled={locked} onClick={() => store.rotateBy(item.id, 15)} aria-label={t("insp.ccw")}>
                  ↺ 15°
                </button>
              </div>
            </div>
          )}
        </div>
        )}
        {!readOnly && !wallItem && <SnapToggle />}
      </CollapsibleSection>
      )}

      {!readOnly && !focused && (
        <div className="property-actions">
          <button type="button" onClick={() => store.duplicateItem(item.id)}>
            {t("insp.duplicate")}
          </button>
          <button type="button" aria-pressed={item.locked} onClick={() => store.toggleLock(item.id)}>
            {item.locked ? t("insp.unlock") : t("insp.lock")}
          </button>
          <button type="button" onClick={() => store.removeSelected()}>
            {t("insp.delete")}
          </button>
        </div>
      )}
    </div>
  );
}

function SnapToggle() {
  const t = useT();
  const snap = useEditor((s) => s.snap);
  return (
    <label className="snap-toggle">
      <input type="checkbox" checked={snap} onChange={(e) => editorStore.getState().setSnap(e.target.checked)} />
      <span>{t("insp.snap")}</span>
    </label>
  );
}

function PlacementSection({ item, locked, readOnly }: { item: Furniture; locked: boolean; readOnly: boolean }) {
  const t = useT();
  const placement = item.placement ?? "floor";
  return (
    <CollapsibleSection title={t("insp.placement")} className="property-section">
      <PlacementPicker
        placement={placement}
        kind={item.mountKind ?? "other"}
        disabled={locked || readOnly}
        onChange={(next, kind) => {
          if (next === placement && next === "floor") return;
          editorStore.getState().setPlacement(item.id, next, kind);
        }}
      />
    </CollapsibleSection>
  );
}

function WallInspector({ plan, wall, readOnly }: { plan: Plan; wall: Wall; readOnly: boolean }) {
  const t = useT();
  const store = editorStore.getState();
  const len = wallLength(wall);
  const setLength = (next: number) => {
    if (!(next > 0)) return;
    store.changeWall({ ...wall, b: add(wall.a, scale(wallDirection(wall), next)) });
  };
  const openings = plan.openings.filter((o) => o.wallId === wall.id);
  return (
    <div className="properties-panel">
      <div className="inspector-head">
        <span className="eyebrow">{t("insp.selWall")}</span>
        <h2>{t("insp.wall.inside", { n: Math.round(innerLength(plan, wall)) })}</h2>
        <p>{openings.length ? t(openings.length === 1 ? "insp.wall.openings.one" : "insp.wall.openings.many", { n: openings.length }) : t("insp.wall.none")}</p>
      </div>
      <CollapsibleSection title={t("insp.wall")} className="property-section">
        <div className="property-grid">
          <NumberField label={t("insp.len")} value={len} min={10} disabled={readOnly} onCommit={setLength} />
          <NumberField label={t("insp.thick")} value={wall.thickness} min={1} disabled={readOnly} onCommit={(v) => store.changeWall({ ...wall, thickness: v })} />
          <NumberField label={t("insp.height")} value={wall.height} min={100} disabled={readOnly} onCommit={(h) => store.changeWall({ ...wall, height: h })} />
        </div>
        <p className="inspector-hint">{t("insp.wall.hint")}</p>
      </CollapsibleSection>
      <WallColour plan={plan} wall={wall} readOnly={readOnly} />
      {!readOnly && (
        <>
          <CollapsibleSection title={t("insp.addWall")} className="property-section">
            <div className="wall-tools">
              <button type="button" onClick={() => store.setTool("door")}>
                <Icon name="door" size={18} /> {t("insp.door")}
              </button>
              <button type="button" onClick={() => store.setTool("window")}>
                <Icon name="window" size={18} /> Window
              </button>
              <button type="button" onClick={() => store.setTool("opening")}>
                <Icon name="opening" size={18} /> Opening
              </button>
            </div>
            <p className="inspector-hint">{t("insp.wall.then")}</p>
          </CollapsibleSection>
          <div className="inspector-footer">
            <button className="app-button app-button--danger" type="button" onClick={() => store.removeSelected()}>
              {t("insp.wall.delete")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

const DEFAULT_WALL_COLOUR = "#f3f4f1";
const WALL_PAINTS = [
  { key: "paint.off-white", hex: DEFAULT_WALL_COLOUR },
  { key: "paint.warm-white", hex: "#f4ede1" },
  { key: "paint.greige", hex: "#d8d0c3" },
  { key: "paint.light-grey", hex: "#cfd3d1" },
  { key: "paint.sage", hex: "#b9c8b4" },
  { key: "paint.sky", hex: "#bcd3df" },
  { key: "paint.terracotta", hex: "#c98b6b" },
  { key: "paint.charcoal", hex: "#4a4f4d" },
] as const;

/** Paint colour for a wall: preset swatches, a custom picker, and "apply to the whole room". */
function WallColour({ plan, wall, readOnly }: { plan: Plan; wall: Wall; readOnly: boolean }) {
  const t = useT();
  const store = editorStore.getState();
  const current = (wall.color ?? DEFAULT_WALL_COLOUR).toLowerCase();
  const room = (plan.rooms ?? []).find((r) => r.wallIds.includes(wall.id));
  const paint = (color: string) => store.changeWall({ ...wall, color });
  const pickerRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = pickerRef.current;
    if (!el) return;
    const commit = () => editorStore.getState().commitPreview();
    el.addEventListener("change", commit);
    return () => {
      el.removeEventListener("change", commit);
      commit(); // leaving the wall mid-pick keeps what was picked
    };
  }, []);
  const paintRoom = () => {
    if (!room) return;
    store.previewEdit((p) => room.wallIds.reduce((next, id) => {
      const w = next.walls.find((x) => x.id === id);
      return w ? updateWall(next, { ...w, color: current }) : next;
    }, p));
    store.commitPreview();
  };
  return (
    <CollapsibleSection title={t("insp.colour")} className="property-section">
      <div className="colour-swatches" role="radiogroup" aria-label={t("insp.colour.aria")}>
        {WALL_PAINTS.map((c) => (
          <button
            key={c.hex}
            type="button"
            role="radio"
            aria-checked={current === c.hex}
            aria-label={t(c.key)}
            title={t(c.key)}
            disabled={readOnly}
            style={{ background: c.hex }}
            onClick={() => paint(c.hex)}
          />
        ))}
      </div>
      <div className="colour-custom">
        <label>
          <span>{t("insp.custom")}</span>
          {/* Dragging in the picker previews live (React onChange = input event); the native change
              event fires when the picker closes and keeps the colour as one undo step. */}
          <input
            ref={pickerRef}
            type="color"
            value={current}
            disabled={readOnly}
            onChange={(e) => store.previewEdit((p) => updateWall(p, { ...wall, color: e.target.value }))}
          />
          <code>{current}</code>
        </label>
        {room && !readOnly && (
          <button type="button" className="app-button app-button--secondary" onClick={paintRoom}>
            {t("insp.applyAll", { name: room.name })}
          </button>
        )}
      </div>
      <p className="inspector-hint">{t("insp.colour.hint")}</p>
    </CollapsibleSection>
  );
}

const openingName: Record<Opening["kind"], string> = { door: "Door", window: "Window", opening: "Open passage" };

function OpeningInspector({ opening, wallThickness, readOnly }: { opening: Opening; wallThickness: number; readOnly: boolean }) {
  const t = useT();
  const store = editorStore.getState();
  const change = (patch: Partial<Opening>) => store.changeOpening({ ...opening, ...patch });
  return (
    <div className="properties-panel">
      <div className="inspector-head">
        <span className="eyebrow">{t(`insp.sel.${opening.kind}`)}</span>
        <h2>
          {t(`insp.name.${opening.kind}`)} · {opening.width} cm
        </h2>
        <p>{opening.kind === "window" ? t("insp.sill", { n: opening.sill }) : t("insp.high", { n: opening.height })}</p>
      </div>
      <CollapsibleSection title={t("insp.sizePos")} className="property-section">
        <div className="property-grid">
          <NumberField label={t("insp.width")} value={opening.width} min={30} disabled={readOnly} onCommit={(width) => change({ width })} />
          <NumberField label={t("insp.height")} value={opening.height} min={30} disabled={readOnly} onCommit={(height) => change({ height })} />
          <NumberField label={t("insp.fromStart")} value={opening.offset} min={0} disabled={readOnly} onCommit={(offset) => change({ offset })} />
        </div>
        {opening.kind === "window" && (
          <div className="property-grid property-grid--two">
            <NumberField label={t("insp.sillLabel")} value={opening.sill} min={0} disabled={readOnly} onCommit={(sill) => change({ sill })} />
          </div>
        )}
      </CollapsibleSection>
      {opening.kind !== "opening" && (
        <CollapsibleSection title={opening.kind === "door" ? "Door model" : "Window model"} className="property-section">
          <OpeningModelPicker opening={opening} wallThickness={wallThickness} readOnly={readOnly} />
        </CollapsibleSection>
      )}
      {opening.kind === "door" && opening.swing && !readOnly && (
        <CollapsibleSection title={t("insp.swing")} className="property-section">
          <div className="segmented">
            {(["in", "out"] as const).map((side) => (
              <button key={side} type="button" aria-pressed={opening.swing?.side === side} onClick={() => change({ swing: { ...opening.swing!, side } })}>
                {side === "in" ? t("insp.swing.in") : t("insp.swing.out")}
              </button>
            ))}
          </div>
          <div className="segmented">
            {(["start", "end"] as const).map((hinge) => (
              <button key={hinge} type="button" aria-pressed={opening.swing?.hinge === hinge} onClick={() => change({ swing: { ...opening.swing!, hinge } })}>
                {hinge === "start" ? t("insp.hinge.left") : t("insp.hinge.right")}
              </button>
            ))}
          </div>
        </CollapsibleSection>
      )}
      {!readOnly && (
        <div className="inspector-footer">
          <button className="app-button app-button--danger" type="button" onClick={() => store.removeSelected()}>
            {t(`insp.del.${opening.kind}`)}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * The panel's creation form when nothing is selected: the room shell for a single room, or
 * "add a room" for a house (placed beside the existing rooms) — built fresh, or copied whole from
 * one of the user's own pre-built rooms.
 */
function QuickRoom({ house = false, roomCount = 0 }: { house?: boolean; roomCount?: number }) {
  const [mode, setMode] = useState<"new" | "existing">("new");
  if (house && mode === "existing") return <ExistingRoomPicker onBuildNew={() => setMode("new")} />;
  return <NewRoomForm house={house} roomCount={roomCount} onUseExisting={house ? () => setMode("existing") : undefined} />;
}

function NewRoomForm({ house, roomCount, onUseExisting }: { house: boolean; roomCount: number; onUseExisting?: () => void }) {
  const t = useT();
  const [name, setName] = useState(house ? (roomCount === 0 ? "Living room" : "Bedroom") : "");
  const [width, setWidth] = useState(house && roomCount > 0 ? 360 : 420);
  const [depth, setDepth] = useState(house && roomCount > 0 ? 300 : 340);
  const [height, setHeight] = useState(270);
  const [withDoor, setWithDoor] = useState(true);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const store = editorStore.getState();
    if (house) store.addHouseRoom({ name, width, depth, height, withDoor });
    else store.addRoom({ width, depth, height, withDoor });
  };
  return (
    <form className="quick-room-form" onSubmit={submit}>
      <div className="quick-room-form__head">
        <div className="quick-room-form__icon">+</div>
        <span className="eyebrow">{house ? (roomCount ? t("insp.quick.nothing") : t("insp.quick.start")) : t("insp.quick.startRoom")}</span>
        <h2>{house ? t("insp.quick.addRoom") : t("insp.quick.addShell")}</h2>
        <p>{house ? t("insp.quick.houseBody") : t("insp.quick.roomBody")}</p>
      </div>
      {onUseExisting && (
        <div className="segmented">
          <button type="button" aria-pressed>
            Build new
          </button>
          <button type="button" aria-pressed={false} onClick={onUseExisting}>
            Use an existing room
          </button>
        </div>
      )}
      <div className="quick-room-form__fields">
        {house && (
          <label>
            <span>{t("insp.quick.name")}</span>
            <input value={name} maxLength={80} required onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <div className="quick-dimensions">
          <label>
            <span>{t("insp.quick.w")}</span>
            <div>
              <input type="number" min="100" required value={width} onChange={(e) => setWidth(Number(e.target.value))} />
              <b>cm</b>
            </div>
          </label>
          <label>
            <span>{t("insp.quick.d")}</span>
            <div>
              <input type="number" min="100" required value={depth} onChange={(e) => setDepth(Number(e.target.value))} />
              <b>cm</b>
            </div>
          </label>
        </div>
        <label>
          <span>{t("insp.quick.h")}</span>
          <div className="quick-field-unit">
            <input type="number" min="180" required value={height} onChange={(e) => setHeight(Number(e.target.value))} />
            <b>cm</b>
          </div>
        </label>
        <label className="snap-toggle">
          <input type="checkbox" checked={withDoor} onChange={(e) => setWithDoor(e.target.checked)} />
          <span>{t("insp.quick.door")}</span>
        </label>
      </div>
      <div className="quick-room-summary">
        <span>
          <Icon name="layers" size={16} /> {t("insp.quick.area")}
        </span>
        <span>{((width * depth) / 10000).toFixed(1)} m²</span>
      </div>
      <button className="quick-room-submit" type="submit">
        {house ? t("insp.quick.addHouse") : t("insp.quick.add")} <Icon name="arrow" size={16} />
      </button>
    </form>
  );
}

/**
 * Picks one of the user's own pre-built rooms (a standalone room project with walls) and copies it
 * whole — walls, doors, windows and furniture — in beside the house's other rooms.
 */
function ExistingRoomPicker({ onBuildNew }: { onBuildNew: () => void }) {
  const projectId = useEditor((s) => s.projectId);
  const [rooms, setRooms] = useState<ProjectDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api
      .listProjects()
      .then((projects) => live && setRooms(projects.filter((p) => (p.kind ?? "room") === "room" && p.id !== projectId && p.plan.walls.length > 0)))
      .catch((e) => live && setError(e instanceof ApiError ? e.message : "Couldn't load your rooms"));
    return () => {
      live = false;
    };
  }, [projectId]);

  const add = async (room: ProjectDto) => {
    setAdding(room.id);
    try {
      // Read it fresh: it may have changed since this list was loaded.
      const fresh = await api.getProject(room.id);
      editorStore.getState().addExistingRoom(fresh.plan, fresh.name);
    } catch (e) {
      editorStore.getState().notify("error", e instanceof ApiError ? e.message : "Couldn't add that room");
    } finally {
      setAdding(null);
    }
  };

  return (
    <div className="quick-room-form">
      <div className="quick-room-form__head">
        <div className="quick-room-form__icon">+</div>
        <span className="eyebrow">From your rooms</span>
        <h2>Use an existing room</h2>
        <p>Copies its walls, doors, windows and furniture in beside the house&apos;s other rooms, exactly as built.</p>
      </div>
      <div className="segmented">
        <button type="button" aria-pressed={false} onClick={onBuildNew}>
          Build new
        </button>
        <button type="button" aria-pressed>
          Use an existing room
        </button>
      </div>
      {error && <p className="form-error">{error}</p>}
      {!rooms && !error && <p className="layer-empty">Loading your rooms…</p>}
      {rooms && rooms.length === 0 && <p className="layer-empty">No pre-built rooms yet: rooms you plan on their own (not inside a house) will show up here.</p>}
      <div className="library-grid">
        {rooms?.map((room) => (
          <button type="button" key={room.id} disabled={adding !== null} onClick={() => add(room)}>
            <div className="library-thumb">
              <Icon name="layers" size={22} />
            </div>
            <b>{room.name}</b>
            <small>
              {room.plan.furniture.length} {room.plan.furniture.length === 1 ? "item" : "items"}
            </small>
            {adding === room.id && <Status type="tight">Adding…</Status>}
          </button>
        ))}
      </div>
    </div>
  );
}

function RoomInspector({ plan, room, readOnly }: { plan: Plan; room: Room; readOnly: boolean }) {
  const t = useT();
  const store = editorStore.getState();
  const b = roomInterior(plan, room);
  const w = b.max.x - b.min.x;
  const d = b.max.y - b.min.y;
  const openings = plan.openings.filter((o) => room.wallIds.includes(o.wallId));
  const size = roomSize(plan, room);
  return (
    <div className="properties-panel">
      <div className="inspector-head">
        <span className="eyebrow">{t("insp.selRoom")}</span>
        <h2>{room.name}</h2>
        <p>{t("insp.room.sum", { w: Math.round(w), d: Math.round(d), area: ((w * d) / 10000).toFixed(1), n: openings.length })}</p>
      </div>
      {!readOnly && (
        <CollapsibleSection title={t("insp.nameTitle")} className="property-section">
          <div className="inspector-stack">
            <label>
              <span>{t("insp.quick.name")}</span>
              <input
                defaultValue={room.name}
                maxLength={80}
                onBlur={(e) => e.target.value.trim() && e.target.value !== room.name && store.renameRoomTo(room.id, e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              />
            </label>
          </div>
        </CollapsibleSection>
      )}
      <CollapsibleSection title={t("insp.dimensions")} className="property-section">
        <div className="property-grid">
          <NumberField label={t("insp.w")} value={size.width} min={100} disabled={readOnly} live={(width) => (p) => resizeRoom(p, room.id, { width })} />
          <NumberField label={t("insp.d")} value={size.depth} min={100} disabled={readOnly} live={(depth) => (p) => resizeRoom(p, room.id, { depth })} />
          <NumberField label={t("insp.h")} value={size.height} min={180} disabled={readOnly} live={(height) => (p) => resizeRoom(p, room.id, { height })} />
        </div>
        <p className="inspector-hint">{t("insp.room.dimsHint")}</p>
      </CollapsibleSection>
      <CollapsibleSection title={t("insp.room.posTitle")} className="property-section">
        <div className="property-grid property-grid--two-even">
          <NumberField label="X · cm" value={b.min.x} disabled={readOnly} live={(x) => (p) => moveRoom(p, room.id, { x: x - b.min.x, y: 0 })} />
          <NumberField label="Y · cm" value={b.min.y} disabled={readOnly} live={(y) => (p) => moveRoom(p, room.id, { x: 0, y: y - b.min.y })} />
        </div>
        <p className="inspector-hint">{t("insp.room.posHint")}</p>
      </CollapsibleSection>
      {!readOnly && (
        <>
          <CollapsibleSection title={t("insp.addRoomTools")} className="property-section">
            <div className="wall-tools">
              <button type="button" onClick={() => store.setTool("door")}>
                <Icon name="door" size={18} /> {t("insp.door")}
              </button>
              <button type="button" onClick={() => store.setTool("window")}>
                <Icon name="window" size={18} /> Window
              </button>
              <button type="button" onClick={() => store.setTool("opening")}>
                <Icon name="opening" size={18} /> Opening
              </button>
            </div>
            <p className="inspector-hint">{t("insp.room.then")}</p>
          </CollapsibleSection>
          <div className="inspector-footer">
            <button className="app-button app-button--danger" type="button" onClick={() => store.removeSelected()}>
              {t("insp.room.delete")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function RoomSummary({ plan, readOnly, compact = false }: { plan: Plan; readOnly: boolean; compact?: boolean }) {
  const t = useT();
  const area = floorArea(plan);
  const doors = plan.openings.filter((o) => o.kind === "door").length;
  const windows = plan.openings.filter((o) => o.kind === "window").length;
  return (
    <div className="properties-panel">
      <div className="inspector-head">
        <span className="eyebrow">{(plan.rooms ?? []).length > 1 ? t("insp.sum.rooms", { n: plan.rooms!.length }) : t("insp.sum.room")}</span>
        <h2>{t("insp.sum.area", { n: area.toFixed(1) })}</h2>
        <p>{t("insp.sum.counts", { walls: plan.walls.length, doors, windows, items: plan.furniture.length })}</p>
      </div>
      {compact ? null : !readOnly ? (
        <>
          <CollapsibleSection title={t("insp.next")} className="property-section">
            <ul className="inspector-steps">
              <li>{t("insp.next.1")}</li>
              <li>{t("insp.next.2")}</li>
              <li>{t("insp.next.3")}</li>
            </ul>
            <SnapToggle />
          </CollapsibleSection>
          <CollapsibleSection title={t("insp.shortcuts")} className="property-section">
            <dl className="shortcut-list">
              <dt>Ctrl Z / Ctrl ⇧ Z</dt>
              <dd>{t("insp.sc.undo")}</dd>
              <dt>R / ⇧ R</dt>
              <dd>{t("insp.sc.rotate")}</dd>
              <dt>{t("insp.sc.arrows")}</dt>
              <dd>{t("insp.sc.nudge")}</dd>
              <dt>{t("insp.sc.delete")}</dt>
              <dd>{t("insp.sc.remove")}</dd>
              <dt>L · E · N · O</dt>
              <dd>{t("insp.sc.tools")}</dd>
              <dt>W A S D</dt>
              <dd>{t("insp.sc.move")}</dd>
              <dt>{t("insp.sc.rclick")}</dt>
              <dd>{t("insp.sc.stopWalls")}</dd>
              <dt>Esc</dt>
              <dd>{t("insp.sc.finish")}</dd>
            </dl>
          </CollapsibleSection>
        </>
      ) : (
        <div className="property-section">
          <p className="inspector-hint">{t("insp.readonly")}</p>
        </div>
      )}
    </div>
  );
}

/** Inside floor area: the sum of named rooms, or the walls' bounds for older plans without rooms. */
export function floorArea(plan: Plan): number {
  const rooms = plan.rooms ?? [];
  if (rooms.length) {
    return rooms.reduce((sum, r) => {
      const b = roomInterior(plan, r);
      return sum + Math.max(0, (b.max.x - b.min.x) * (b.max.y - b.min.y)) / 10000;
    }, 0);
  }
  const b = planBounds(plan);
  const t = plan.walls[0]?.thickness ?? 0;
  return b ? Math.max(0, ((b.max.x - b.min.x - t) * (b.max.y - b.min.y - t)) / 10000) : 0;
}
