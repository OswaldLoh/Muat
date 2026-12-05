"use client";

import { Edges, Html, useGLTF } from "@react-three/drei";
import { type ThreeEvent, useThree } from "@react-three/fiber";
import { Component, Fragment, memo, Suspense, useMemo, useRef, type ReactNode } from "react";
import { Box3, BoxGeometry, EdgesGeometry, type LineSegments, Plane, Vector3 } from "three";
import type { FitIssue } from "@/domain/fit-check/fit-check";
import type { Furniture, Plan } from "@/domain/plan/plan";
import { moveFurniture } from "@/domain/plan/plan-operations";
import { snapToWalls } from "@/domain/plan/snapping";
import { formatDimensions } from "@/domain/shared/dimensions";
import { editorStore, useEditor } from "../store";
import { MoveGizmo } from "./move-gizmo";
import { ResizeGizmo } from "./resize-gizmo";
import { isClick } from "./walls";
import { COLORS, fromWorld, m, toWorld, yawOf } from "./units";

const floorPlane = new Plane(new Vector3(0, 1, 0), 0);
const hit = new Vector3();

type Severity = FitIssue["severity"] | null;

export function FurnitureLayer({
  plan,
  issues,
  interactive,
  flat,
  onlyResize = false,
}: {
  plan: Plan;
  issues: readonly FitIssue[];
  interactive: boolean;
  flat: boolean;
  /** Single-item editor: never show the move gizmo (position has no meaning there); only the resize gizmo. */
  onlyResize?: boolean;
}) {
  const selection = useEditor((s) => s.selection);
  const tool = useEditor((s) => s.tool);
  const readOnly = useEditor((s) => s.readOnly);
  // One pass over the issues instead of a filter per item on every render.
  const severities = useMemo(() => {
    const byId = new Map<string, Exclude<Severity, null>>();
    for (const issue of issues) {
      for (const id of issue.furnitureIds) {
        if (issue.severity === "doesnt-fit" || !byId.has(id)) byId.set(id, issue.severity);
      }
    }
    return byId;
  }, [issues]);
  const severityOf = (id: string): Severity => severities.get(id) ?? null;
  return (
    <group>
      {plan.furniture.map((item) => {
        const selected = selection?.kind === "furniture" && selection.id === item.id;
        return (
          <Fragment key={item.id}>
            <FurnitureItem item={item} severity={severityOf(item.id)} selected={selected} interactive={interactive} flat={flat} />
            {/* Items move only by their arrows (3D view only); dragging the item itself caught stray clicks and pushed items into each other. */}
            {!onlyResize && selected && !flat && interactive && (tool === "select" || tool === "move") && !readOnly && !item.locked && (
              <MoveGizmo item={item} />
            )}
            {selected && !flat && interactive && tool === "resize" && !readOnly && !item.locked && <ResizeGizmo item={item} />}
          </Fragment>
        );
      })}
    </group>
  );
}

/** Memoized: while one item is dragged only its props change, so the others skip rendering. */
const FurnitureItem = memo(function FurnitureItem({
  item,
  severity,
  selected,
  interactive,
  flat,
}: {
  item: Furniture;
  severity: Severity;
  selected: boolean;
  interactive: boolean;
  flat: boolean;
}) {
  const tool = useEditor((s) => s.tool);
  const readOnly = useEditor((s) => s.readOnly);
  const grab = useRef<{ dx: number; dy: number; pointerId: number } | null>(null);
  // Orbit controls listen to the same pointerdown; switch them off synchronously before they start rotating.
  const getThree = useThree((s) => s.get);
  const setControls = (enabled: boolean) => {
    const controls = getThree().controls as unknown as { enabled: boolean } | null;
    if (controls) controls.enabled = enabled;
  };
  const w = m(item.dims.w);
  const d = m(item.dims.d);
  const h = m(item.dims.h);
  const edgeColor = severity === "doesnt-fit" ? COLORS.fail : severity === "tight" ? COLORS.tight : selected ? COLORS.teal : "#5b6b66";
  const canEdit = interactive && (tool === "select" || tool === "move" || tool === "resize");

  // Clicking selects. In 2D the item is dragged across the floor; in 3D it moves only by the arrows of MoveGizmo.
  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (!canEdit) return;
    e.stopPropagation();
    const store = editorStore.getState();
    store.select({ kind: "furniture", id: item.id });
    if (!flat || readOnly || item.locked || e.button !== 0) return;
    if (!e.ray.intersectPlane(floorPlane, hit)) return;
    const p = fromWorld(hit.x, hit.z);
    grab.current = { dx: item.position.x - p.x, dy: item.position.y - p.y, pointerId: e.pointerId };
    (e.target as unknown as Element).setPointerCapture(e.pointerId);
    setControls(false);
    store.setDragging(true);
  };

  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    const g = grab.current;
    if (!g || g.pointerId !== e.pointerId) return;
    e.stopPropagation();
    if (!e.ray.intersectPlane(floorPlane, hit)) return;
    const p = fromWorld(hit.x, hit.z);
    const store = editorStore.getState();
    let position = { x: Math.round(p.x + g.dx), y: Math.round(p.y + g.dy) };
    // Wall items always sit flush on a wall, so wall snapping would only fight them.
    if (store.snap && item.placement !== "wall") position = snapToWalls(store.plan, { ...item, position });
    store.setPreview(moveFurniture(store.plan, item.id, position));
  };

  const endDrag = (e: ThreeEvent<PointerEvent>) => {
    const g = grab.current;
    if (!g || g.pointerId !== e.pointerId) return;
    grab.current = null;
    (e.target as unknown as Element).releasePointerCapture?.(e.pointerId);
    const store = editorStore.getState();
    store.commitPreview();
    store.setDragging(false);
    setControls(true);
  };

  return (
    <group
      position={toWorld(item.position, item.elevation)}
      rotation-y={yawOf(item.rotationDeg)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClick={(e) => {
        if (canEdit && isClick(e)) e.stopPropagation();
      }}
    >
      {item.modelUrl ? (
        <ModelBoundary key={item.modelUrl} fallback={<Placeholder w={w} d={d} h={h} color={edgeColor} flat={flat} />}>
          <Suspense fallback={<Placeholder w={w} d={d} h={h} color={edgeColor} flat={flat} loading />}>
            <GlbModel url={item.modelUrl} w={w} d={d} h={h} />
            {(selected || severity) && (
              <mesh position={[0, h / 2, 0]}>
                <boxGeometry args={[w, h, d]} />
                <meshBasicMaterial transparent opacity={flat ? 0.18 : 0} depthWrite={false} color={edgeColor} />
                <Edges color={edgeColor} lineWidth={selected ? 2 : 1.5} />
              </mesh>
            )}
          </Suspense>
        </ModelBoundary>
      ) : (
        <Placeholder w={w} d={d} h={h} color={edgeColor} flat={flat} />
      )}
      {flat && (
        <Html center position={[0, h + 0.02, 0]} zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
          <span className={`scene-chip ${selected ? "scene-chip--selected" : ""}`}>{item.name}</span>
        </Html>
      )}
      {selected && !flat && (
        <Html center position={[0, h + 0.18, 0]} zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
          <span className="scene-chip scene-chip--selected">
            {item.name} · {formatDimensions(item.dims)}
          </span>
        </Html>
      )}
    </group>
  );
});

/** True-size dashed box shown until (or instead of) a 3D model. */
export function Placeholder({ w, d, h, color, flat, loading }: { w: number; d: number; h: number; color: string; flat: boolean; loading?: boolean }) {
  const edges = useMemo(() => new EdgesGeometry(new BoxGeometry(w, h, d)), [w, h, d]);
  const ref = useRef<LineSegments>(null);
  return (
    <group position={[0, h / 2, 0]}>
      <mesh>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={flat ? "#dfe7e4" : "#d6dfdc"} transparent opacity={loading ? 0.35 : 0.6} depthWrite={!flat} />
      </mesh>
      <lineSegments ref={ref} geometry={edges} onUpdate={(self) => self.computeLineDistances()}>
        <lineDashedMaterial color={color} dashSize={0.06} gapSize={0.04} linewidth={1} />
      </lineSegments>
    </group>
  );
}

/**
 * Loads the normalised GLB and stretches it to exactly W × D × H. Image-to-3D models have no real
 * scale, so the confirmed dimensions are the source of truth (glTF: x = width, y = height, z = depth).
 */
export function GlbModel({ url, w, d, h }: { url: string; w: number; d: number; h: number }) {
  const { scene } = useGLTF(url);
  const fitted = useMemo(() => {
    const object = scene.clone(true);
    const box = new Box3().setFromObject(object);
    const size = box.getSize(new Vector3());
    const centre = box.getCenter(new Vector3());
    const safe = (v: number) => (v > 1e-6 ? v : 1);
    return { object, size: new Vector3(safe(size.x), safe(size.y), safe(size.z)), centre, minY: box.min.y };
  }, [scene]);
  return (
    <group scale={[w / fitted.size.x, h / fitted.size.y, d / fitted.size.z]}>
      <group position={[-fitted.centre.x, -fitted.minY, -fitted.centre.z]}>
        <primitive object={fitted.object} />
      </group>
    </group>
  );
}

/** A model that fails to load falls back to its true-size box rather than breaking the scene. */
export class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("Could not load 3D model; showing its true-size box instead.", error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
