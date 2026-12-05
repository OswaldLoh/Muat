"use client";

import { type ThreeEvent, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { type Ray, Vector3 } from "three";
import type { Furniture } from "@/domain/plan/plan";
import { resizeFurniture } from "@/domain/plan/plan-operations";
import { editorStore } from "../store";
import { CM, m, toWorld } from "./units";

/**
 * Stretch gizmo: three coloured sphere handles at +X, +Y and +Z of the selected item's bounding box,
 * matching the move gizmo's layout but with dots (not arrows) in red / green / blue for X / Y / Z.
 * Dragging a dot stretches the item along that axis (width, depth, or height in centimetres).
 */
type Axis = "x" | "y" | "z";

const AXES: Record<Axis, { dir: Vector3; color: string; label: string; dim: "w" | "d" | "h" }> = {
  x: { dir: new Vector3(1, 0, 0), color: "#d64545", label: "X", dim: "w" },
  y: { dir: new Vector3(0, 0, 1), color: "#3a9a4a", label: "Y", dim: "d" },
  z: { dir: new Vector3(0, 1, 0), color: "#3b6fd6", label: "Z", dim: "h" },
};
const HOVER = "#f2b705";
const GIZMO_TAG = "move-gizmo"; // shared tag so the existing gizmoFirst() picks resize handles up too
const MIN_SIZE_CM = 1;

function alongAxis(ray: Ray, origin: Vector3, dir: Vector3): number | null {
  const w0 = origin.clone().sub(ray.origin);
  const b = dir.dot(ray.direction);
  const denom = 1 - b * b;
  if (Math.abs(denom) < 1e-4) return null;
  return (b * ray.direction.dot(w0) - dir.dot(w0)) / denom;
}

type Grab = { axis: Axis; pointerId: number; origin: Vector3; s0: number; start: Furniture };

export function ResizeGizmo({ item }: { item: Furniture }) {
  const getThree = useThree((s) => s.get);
  const grab = useRef<Grab | null>(null);
  const [hover, setHover] = useState<Axis | null>(null);
  const [active, setActive] = useState<Axis | null>(null);
  useEffect(() => () => void (document.body.style.cursor = ""), []);

  const w = m(item.dims.w);
  const d = m(item.dims.d);
  const h = m(item.dims.h);
  // Each handle sits just outside the face it stretches, in the +axis direction.
  const offX = w / 2 + 0.12;
  const offY = d / 2 + 0.12;
  const offZ = h / 2 + 0.12;
  const [x, y, z] = toWorld(item.position, item.elevation);
  const originY = y + h / 2;
  const axes: Axis[] = ["x", "y", "z"];

  const setControls = (enabled: boolean) => {
    const controls = getThree().controls as unknown as { enabled: boolean } | null;
    if (controls) controls.enabled = enabled;
  };

  const onPointerDown = (axis: Axis) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const origin = new Vector3(x, originY, z);
    const s0 = alongAxis(e.ray, origin, AXES[axis].dir);
    if (s0 === null) return;
    grab.current = { axis, pointerId: e.pointerId, origin, s0, start: item };
    (e.target as unknown as Element).setPointerCapture(e.pointerId);
    setControls(false);
    setActive(axis);
    editorStore.getState().setDragging(true);
  };

  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    const g = grab.current;
    if (!g || g.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const s = alongAxis(e.ray, g.origin, AXES[g.axis].dir);
    if (s === null) return;
    // The gain of 2 lets the +axis handle grow the dimension symmetrically about the item's centre,
    // so the item's position (its centre) stays put as it stretches.
    const delta = ((s - g.s0) / CM) * 2;
    const dim = AXES[g.axis].dim;
    const base = g.start.dims[dim];
    const next = Math.max(MIN_SIZE_CM, Math.round(base + delta));
    const store = editorStore.getState();
    try {
      store.setPreview(resizeFurniture(store.plan, g.start.id, { ...g.start.dims, [dim]: next }));
    } catch {
      // Ignore transient invalid sizes (e.g. a zero crossing); the last valid preview stays visible.
    }
  };

  const endDrag = (e: ThreeEvent<PointerEvent>) => {
    const g = grab.current;
    if (!g || g.pointerId !== e.pointerId) return;
    e.stopPropagation();
    grab.current = null;
    (e.target as unknown as Element).releasePointerCapture?.(e.pointerId);
    const store = editorStore.getState();
    if (e.type === "pointercancel") store.setPreview(null);
    else store.commitPreview();
    store.setDragging(false);
    setControls(true);
    setActive(null);
  };

  return (
    <group position={[x, originY, z]}>
      {/* Centre dot so the item's origin is always visible when the resize tool is active. */}
      <mesh renderOrder={1000}>
        <sphereGeometry args={[0.035, 16, 12]} />
        <meshBasicMaterial color="#ffffff" depthTest={false} />
      </mesh>
      {axes.map((axis) => {
        const offset = axis === "x" ? offX : axis === "y" ? offY : offZ;
        const pos: [number, number, number] =
          axis === "x" ? [offset, 0, 0] : axis === "y" ? [0, 0, offset] : [0, offset, 0];
        const lit = active === axis || (active === null && hover === axis);
        const color = lit ? HOVER : AXES[axis].color;
        return (
          <group key={axis} position={pos}>
            {/* The visible dot. */}
            <mesh renderOrder={1000}>
              <sphereGeometry args={[0.06, 20, 16]} />
              <meshBasicMaterial color={color} depthTest={false} transparent />
            </mesh>
            {/* Wider invisible handle so the dot is easy to grab. */}
            <mesh
              userData={{ [GIZMO_TAG]: true }}
              onPointerDown={onPointerDown(axis)}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHover(axis);
                document.body.style.cursor = "grab";
              }}
              onPointerOut={() => {
                setHover((current) => (current === axis ? null : current));
                document.body.style.cursor = "";
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <sphereGeometry args={[0.11, 12, 10]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} depthTest={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
