"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { Furniture, Opening, Plan, Room, Wall } from "@/domain/plan/plan";
import { moveFurniture, resizeFurniture, rotateFurniture, setFurnitureElevation, updateWall } from "@/domain/plan/plan-operations";
import { moveRoom, resizeRoom, roomInterior, roomSize, rotateRoom } from "@/domain/plan/rooms";
import { wallDirection, wallLength } from "@/domain/plan/plan-geometry";
import { planBounds } from "@/domain/plan/snapping";
import { formatDimensions } from "@/domain/shared/dimensions";
import { add, scale } from "@/domain/shared/vec2";
import { CollapsibleSection } from "../../ui/collapsible";
import { FurnitureThumb } from "../../ui/furniture-thumb";
import { OpeningModelPicker } from "./opening-model-picker";
import { Icon } from "../../ui/icon";
import { PoweredByHi3D, Status } from "../../ui/primitives";
import { BusyLabel, Spinner } from "../../ui/spinner";
import { DEMO_VIDEOS, VideoDemoButton } from "../../ui/video-demo";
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

  useEffect(() => {
    if (!focused || readOnly) return;
    catalogueApi.categories().then((cats) => setCategories(cats.map((c) => c.name))).catch(() => {});
  }, [focused, readOnly]);

  const attachGlb = async (file: File | undefined) => {
    if (!file) return;
    setBusy("Uploading model…");
    try {
      const { modelUrl } = await api.uploadModel(file);
      editorStore.getState().attachItemModel(item.id, modelUrl);
      editorStore.getState().notify("info", `3D model attached and scaled to ${formatDimensions(item.dims)}`);
    } catch (error) {
      editorStore.getState().notify("error", error instanceof ApiError ? error.message : "Uploading the model failed");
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
      store.setItemGen(item.id, { status: "error", reason: error instanceof ApiError ? error.message : "Could not start Hi3D" });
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
    ? { type: "fits" as const, label: "3D model", note: `Scaled to ${formatDimensions(item.dims)}` }
    : gen?.status === "starting"
      ? { type: "tight" as const, label: "Sending to Hi3D", note: "Uploading the photo to Hi3D…" }
      : gen?.status === "error"
        ? { type: "fail" as const, label: "Hi3D failed", note: gen.reason }
        : job?.status === "pending"
      ? { type: "tight" as const, label: "Generating", note: job.step ?? "Hi3D is building the model" }
      : job?.status === "failed"
        ? { type: "fail" as const, label: "Generation failed", note: job.reason }
        : { type: "tight" as const, label: "True-size box", note: "Placeholder until a 3D model is attached" };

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
            {status?.hi3d && <VideoDemoButton src={DEMO_VIDEOS.imageTo3d} eyebrow="Photo to 3D" className="video-demo-button--block" />}
            {status?.hi3d && <PoweredByHi3D className="flow-powered" size={14} />}
          </div>
        )}
      </div>

      {!readOnly && (
        <CollapsibleSection title="Name and price" className="property-section">
          <div className="inspector-stack">
            <label>
              <span>Name</span>
              <input
                defaultValue={item.name}
                onBlur={(e) => e.target.value !== item.name && store.renameItem(item.id, { name: e.target.value })}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              />
            </label>
            <NumberField
              label="Price (RM)"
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

      <CollapsibleSection title="Dimensions" className="property-section">
        <div className="property-grid">
          <NumberField label="W · cm" value={item.dims.w} min={1} disabled={locked} live={(w) => (p) => resizeFurniture(p, item.id, { ...item.dims, w })} />
          <NumberField label="D · cm" value={item.dims.d} min={1} disabled={locked} live={(d) => (p) => resizeFurniture(p, item.id, { ...item.dims, d })} />
          <NumberField label="H · cm" value={item.dims.h} min={1} disabled={locked} live={(h) => (p) => resizeFurniture(p, item.id, { ...item.dims, h })} />
        </div>
      </CollapsibleSection>

      {!focused && (
      <CollapsibleSection title="Position" className="property-section">
        <div className="property-grid">
          <NumberField label="X · cm" value={item.position.x} disabled={locked} live={(x) => (p) => moveFurniture(p, item.id, { ...item.position, x })} />
          <NumberField label="Y · cm" value={item.position.y} disabled={locked} live={(y) => (p) => moveFurniture(p, item.id, { ...item.position, y })} />
          <NumberField label="Z · cm" value={item.elevation} min={0} disabled={locked} live={(z) => (p) => setFurnitureElevation(p, item.id, z)} />
        </div>
        <p className="inspector-hint">Z is the height of the item&apos;s base above the floor: shelves, wall-mounted TVs, items stacked on others.</p>
        <div className="property-grid property-grid--two">
          <NumberField label="Rotate °" value={item.rotationDeg} step={15} disabled={locked} live={(r) => (p) => rotateFurniture(p, item.id, r)} />
          {!readOnly && (
            <div className="rotate-buttons">
              <span>Turn</span>
              <div>
                <button type="button" disabled={locked} onClick={() => store.rotateBy(item.id, -15)} aria-label="Rotate 15° clockwise">
                  ↻ 15°
                </button>
                <button type="button" disabled={locked} onClick={() => store.rotateBy(item.id, 15)} aria-label="Rotate 15° anticlockwise">
                  ↺ 15°
                </button>
              </div>
            </div>
          )}
        </div>
        {!readOnly && <SnapToggle />}
      </CollapsibleSection>
      )}

      {!readOnly && !focused && (
        <div className="property-actions">
          <button type="button" onClick={() => store.duplicateItem(item.id)}>
            Duplicate
          </button>
          <button type="button" aria-pressed={item.locked} onClick={() => store.toggleLock(item.id)}>
            {item.locked ? "Unlock" : "Lock"}
          </button>
          <button type="button" onClick={() => store.removeSelected()}>
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

function SnapToggle() {
  const snap = useEditor((s) => s.snap);
  return (
    <label className="snap-toggle">
      <input type="checkbox" checked={snap} onChange={(e) => editorStore.getState().setSnap(e.target.checked)} />
      <span>Snap to walls and grid</span>
    </label>
  );
}

function WallInspector({ plan, wall, readOnly }: { plan: Plan; wall: Wall; readOnly: boolean }) {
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
        <span className="eyebrow">Selected wall</span>
        <h2>{Math.round(innerLength(plan, wall))} cm inside</h2>
        <p>
          {openings.length ? `${openings.length} ${openings.length === 1 ? "opening" : "openings"}` : "No doors or windows"}
        </p>
      </div>
      <CollapsibleSection title="Wall" className="property-section">
        <div className="property-grid">
          <NumberField label="Length · cm" value={len} min={10} disabled={readOnly} onCommit={setLength} />
          <NumberField label="Thick · cm" value={wall.thickness} min={1} disabled={readOnly} onCommit={(t) => store.changeWall({ ...wall, thickness: t })} />
          <NumberField label="Height · cm" value={wall.height} min={100} disabled={readOnly} onCommit={(h) => store.changeWall({ ...wall, height: h })} />
        </div>
        <p className="inspector-hint">Length is measured along the wall centre, from its start point.</p>
      </CollapsibleSection>
      <WallColour plan={plan} wall={wall} readOnly={readOnly} />
      {!readOnly && (
        <>
          <CollapsibleSection title="Add to this wall" className="property-section">
            <div className="wall-tools">
              <button type="button" onClick={() => store.setTool("door")}>
                <Icon name="door" size={18} /> Door
              </button>
              <button type="button" onClick={() => store.setTool("window")}>
                <Icon name="window" size={18} /> Window
              </button>
              <button type="button" onClick={() => store.setTool("opening")}>
                <Icon name="opening" size={18} /> Opening
              </button>
            </div>
            <p className="inspector-hint">Then click the spot on the wall.</p>
          </CollapsibleSection>
          <div className="inspector-footer">
            <button className="app-button app-button--danger" type="button" onClick={() => store.removeSelected()}>
              Delete wall
            </button>
          </div>
        </>
      )}
    </div>
  );
}

const DEFAULT_WALL_COLOUR = "#f3f4f1";
const WALL_PAINTS: { name: string; hex: string }[] = [
  { name: "Off-white", hex: DEFAULT_WALL_COLOUR },
  { name: "Warm white", hex: "#f4ede1" },
  { name: "Greige", hex: "#d8d0c3" },
  { name: "Light grey", hex: "#cfd3d1" },
  { name: "Sage", hex: "#b9c8b4" },
  { name: "Sky", hex: "#bcd3df" },
  { name: "Terracotta", hex: "#c98b6b" },
  { name: "Charcoal", hex: "#4a4f4d" },
];

/** Paint colour for a wall: preset swatches, a custom picker, and "apply to the whole room". */
function WallColour({ plan, wall, readOnly }: { plan: Plan; wall: Wall; readOnly: boolean }) {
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
    <CollapsibleSection title="Colour" className="property-section">
      <div className="colour-swatches" role="radiogroup" aria-label="Wall colour">
        {WALL_PAINTS.map((c) => (
          <button
            key={c.hex}
            type="button"
            role="radio"
            aria-checked={current === c.hex}
            aria-label={c.name}
            title={c.name}
            disabled={readOnly}
            style={{ background: c.hex }}
            onClick={() => paint(c.hex)}
          />
        ))}
      </div>
      <div className="colour-custom">
        <label>
          <span>Custom</span>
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
            Apply to all walls of {room.name}
          </button>
        )}
      </div>
      <p className="inspector-hint">Shown in 3D and walk-through; the 2D plan keeps dark walls.</p>
    </CollapsibleSection>
  );
}

const openingName: Record<Opening["kind"], string> = { door: "Door", window: "Window", opening: "Open passage" };

function OpeningInspector({ opening, wallThickness, readOnly }: { opening: Opening; wallThickness: number; readOnly: boolean }) {
  const store = editorStore.getState();
  const change = (patch: Partial<Opening>) => store.changeOpening({ ...opening, ...patch });
  return (
    <div className="properties-panel">
      <div className="inspector-head">
        <span className="eyebrow">Selected {openingName[opening.kind].toLowerCase()}</span>
        <h2>
          {openingName[opening.kind]} · {opening.width} cm
        </h2>
        <p>{opening.kind === "window" ? `Sill at ${opening.sill} cm` : `${opening.height} cm high`}</p>
      </div>
      <CollapsibleSection title="Size and position" className="property-section">
        <div className="property-grid">
          <NumberField label="Width · cm" value={opening.width} min={30} disabled={readOnly} onCommit={(width) => change({ width })} />
          <NumberField label="Height · cm" value={opening.height} min={30} disabled={readOnly} onCommit={(height) => change({ height })} />
          <NumberField label="From start" value={opening.offset} min={0} disabled={readOnly} onCommit={(offset) => change({ offset })} />
        </div>
        {opening.linkedId && (
          <p className="inspector-hint">
            Goes through both walls where this room touches the next one. Moving, resizing or deleting it changes the opening on the other side too.
          </p>
        )}
        {opening.kind === "window" && (
          <div className="property-grid property-grid--two">
            <NumberField label="Sill · cm" value={opening.sill} min={0} disabled={readOnly} onCommit={(sill) => change({ sill })} />
          </div>
        )}
      </CollapsibleSection>
      {opening.kind !== "opening" && (
        <CollapsibleSection title={opening.kind === "door" ? "Door model" : "Window model"} className="property-section">
          <OpeningModelPicker opening={opening} wallThickness={wallThickness} readOnly={readOnly} />
        </CollapsibleSection>
      )}
      {opening.kind === "door" && opening.swing && !readOnly && (
        <CollapsibleSection title="Door swing" className="property-section">
          <div className="segmented">
            {(["in", "out"] as const).map((side) => (
              <button key={side} type="button" aria-pressed={opening.swing?.side === side} onClick={() => change({ swing: { ...opening.swing!, side } })}>
                {side === "in" ? "Opens this side" : "Opens other side"}
              </button>
            ))}
          </div>
          <div className="segmented">
            {(["start", "end"] as const).map((hinge) => (
              <button key={hinge} type="button" aria-pressed={opening.swing?.hinge === hinge} onClick={() => change({ swing: { ...opening.swing!, hinge } })}>
                Hinge {hinge === "start" ? "left" : "right"}
              </button>
            ))}
          </div>
        </CollapsibleSection>
      )}
      {!readOnly && (
        <div className="inspector-footer">
          <button className="app-button app-button--danger" type="button" onClick={() => store.removeSelected()}>
            Delete {openingName[opening.kind].toLowerCase()}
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
        <span className="eyebrow">{house ? (roomCount ? "Nothing selected" : "Start your house") : "Start with the room"}</span>
        <h2>{house ? "Add a room" : "Add the room shell"}</h2>
        <p>
          {house
            ? "Enter the inside measurements. The room goes beside the others; drag it in the plan to move it, and it snaps to neighbouring walls."
            : "Enter the inside measurements. You can also draw walls one by one with the wall tool."}
        </p>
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
            <span>Room name</span>
            <input value={name} maxLength={80} required onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <div className="quick-dimensions">
          <label>
            <span>Width</span>
            <div>
              <input type="number" min="100" required value={width} onChange={(e) => setWidth(Number(e.target.value))} />
              <b>cm</b>
            </div>
          </label>
          <label>
            <span>Depth</span>
            <div>
              <input type="number" min="100" required value={depth} onChange={(e) => setDepth(Number(e.target.value))} />
              <b>cm</b>
            </div>
          </label>
        </div>
        <label>
          <span>Ceiling height</span>
          <div className="quick-field-unit">
            <input type="number" min="180" required value={height} onChange={(e) => setHeight(Number(e.target.value))} />
            <b>cm</b>
          </div>
        </label>
        <label className="snap-toggle">
          <input type="checkbox" checked={withDoor} onChange={(e) => setWithDoor(e.target.checked)} />
          <span>Add an 80 cm door</span>
        </label>
      </div>
      <div className="quick-room-summary">
        <span>
          <Icon name="layers" size={16} /> Inside area
        </span>
        <span>{((width * depth) / 10000).toFixed(1)} m²</span>
      </div>
      <button className="quick-room-submit" type="submit">
        {house ? "Add room to house" : "Add room"} <Icon name="arrow" size={16} />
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
  const store = editorStore.getState();
  const b = roomInterior(plan, room);
  const w = b.max.x - b.min.x;
  const d = b.max.y - b.min.y;
  const openings = plan.openings.filter((o) => room.wallIds.includes(o.wallId));
  const size = roomSize(plan, room);
  return (
    <div className="properties-panel">
      <div className="inspector-head">
        <span className="eyebrow">Selected room</span>
        <h2>{room.name}</h2>
        <p>
          {Math.round(w)} × {Math.round(d)} cm inside · {((w * d) / 10000).toFixed(1)} m² · {openings.length}{" "}
          {openings.length === 1 ? "opening" : "openings"}
        </p>
      </div>
      {!readOnly && (
        <CollapsibleSection title="Name" className="property-section">
          <div className="inspector-stack">
            <label>
              <span>Room name</span>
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
      <CollapsibleSection title="Dimensions" className="property-section">
        <div className="property-grid">
          <NumberField label="W · cm" value={size.width} min={100} disabled={readOnly} live={(width) => (p) => resizeRoom(p, room.id, { width })} />
          <NumberField label="D · cm" value={size.depth} min={100} disabled={readOnly} live={(depth) => (p) => resizeRoom(p, room.id, { depth })} />
          <NumberField label="H · cm" value={size.height} min={180} disabled={readOnly} live={(height) => (p) => resizeRoom(p, room.id, { height })} />
        </div>
        <p className="inspector-hint">Inside measurements, wall face to wall face. The top-left corner stays put; the right and bottom walls move.</p>
      </CollapsibleSection>
      <CollapsibleSection title="Position (inside corner)" className="property-section">
        <div className="property-grid property-grid--two-even">
          <NumberField label="X · cm" value={b.min.x} disabled={readOnly} live={(x) => (p) => moveRoom(p, room.id, { x: x - b.min.x, y: 0 })} />
          <NumberField label="Y · cm" value={b.min.y} disabled={readOnly} live={(y) => (p) => moveRoom(p, room.id, { x: 0, y: y - b.min.y })} />
        </div>
        <p className="inspector-hint">Or drag the room in the plan; furniture inside moves with it. Double-click any wall to select its room.</p>
        {!readOnly && (
          <div className="rotate-buttons">
            <span>Turn the room (R)</span>
            <div>
              <button type="button" onClick={() => editorStore.getState().apply((p) => rotateRoom(p, room.id, -90))} aria-label="Rotate room 90° clockwise">
                ↻ 90°
              </button>
              <button type="button" onClick={() => editorStore.getState().apply((p) => rotateRoom(p, room.id, 90))} aria-label="Rotate room 90° anticlockwise">
                ↺ 90°
              </button>
            </div>
          </div>
        )}
      </CollapsibleSection>
      {!readOnly && (
        <>
          <CollapsibleSection title="Add to this room" className="property-section">
            <div className="wall-tools">
              <button type="button" onClick={() => store.setTool("door")}>
                <Icon name="door" size={18} /> Door
              </button>
              <button type="button" onClick={() => store.setTool("window")}>
                <Icon name="window" size={18} /> Window
              </button>
              <button type="button" onClick={() => store.setTool("opening")}>
                <Icon name="opening" size={18} /> Opening
              </button>
            </div>
            <p className="inspector-hint">Then click the spot on one of its walls.</p>
          </CollapsibleSection>
          <div className="inspector-footer">
            <button className="app-button app-button--danger" type="button" onClick={() => store.removeSelected()}>
              Delete room
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function RoomSummary({ plan, readOnly, compact = false }: { plan: Plan; readOnly: boolean; compact?: boolean }) {
  const area = floorArea(plan);
  const doors = plan.openings.filter((o) => o.kind === "door").length;
  const windows = plan.openings.filter((o) => o.kind === "window").length;
  return (
    <div className="properties-panel">
      <div className="inspector-head">
        <span className="eyebrow">{(plan.rooms ?? []).length > 1 ? `${plan.rooms!.length} rooms` : "Room"}</span>
        <h2>{area.toFixed(1)} m² inside</h2>
        <p>
          {plan.walls.length} walls · {doors} {doors === 1 ? "door" : "doors"} · {windows} {windows === 1 ? "window" : "windows"} · {plan.furniture.length} items
        </p>
      </div>
      {compact ? null : !readOnly ? (
        <>
          <CollapsibleSection title="Next" className="property-section">
            <ul className="inspector-steps">
              <li>Add furniture from a photo or screenshot: AI reads the size, Hi3D builds the model.</li>
              <li>Drag items in 2D, or use the arrows in 3D; press R to turn them 15°.</li>
              <li>Open the Fit check tab, then walk through the room.</li>
            </ul>
            <SnapToggle />
          </CollapsibleSection>
          <CollapsibleSection title="Shortcuts" className="property-section">
            <dl className="shortcut-list">
              <dt>Ctrl Z / Ctrl ⇧ Z</dt>
              <dd>Undo / redo</dd>
              <dt>R / ⇧ R</dt>
              <dd>Rotate item 15° · room 90°</dd>
              <dt>Arrows</dt>
              <dd>Nudge 1 cm (⇧ 10 cm)</dd>
              <dt>Delete</dt>
              <dd>Remove selected</dd>
              <dt>V · G</dt>
              <dd>Select (nothing moves) · select and drag</dd>
              <dt>L · E · N · O</dt>
              <dd>Wall · door · window · opening tool</dd>
              <dt>W A S D</dt>
              <dd>Move around the 2D plan</dd>
              <dt>Right-click</dt>
              <dd>Stop drawing walls</dd>
              <dt>Esc</dt>
              <dd>Finish wall / back to select</dd>
            </dl>
          </CollapsibleSection>
        </>
      ) : (
        <div className="property-section">
          <p className="inspector-hint">This is a read-only copy of the buyer&apos;s room. Click an item to see its size and fit.</p>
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
