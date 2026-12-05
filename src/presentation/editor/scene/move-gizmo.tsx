"use client";

import { type ThreeEvent, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { type Intersection, type Ray, Vector3 } from "three";
import type { Furniture } from "@/domain/plan/plan";
import { moveFurniture, setFurnitureElevation } from "@/domain/plan/plan-operations";
import { snapToWalls } from "@/domain/plan/snapping";
import { editorStore } from "../store";
import { CM, m, toWorld } from "./units";

/**
 * Axes use the same names as the Position fields in the inspector: X and Y move the item across
 * the floor (plan x, plan y), Z lifts it off the floor (elevation). Colours follow the usual
 * red / green / blue convention for X / Y / Z.
 */
type Axis = "x" | "y" | "z";

const AXES: Record<Axis, { dir: Vector3; color: string; label: string }> = {
  x: { dir: new Vector3(1, 0, 0), color: "#d64545", label: "X" },
  y: { dir: new Vector3(0, 0, 1), color: "#3a9a4a", label: "Y" },
  z: { dir: new Vector3(0, 1, 0), color: "#3b6fd6", label: "Z" },
};
const HOVER = "#f2b705";
const GIZMO_TAG = "move-gizmo";

/** Puts gizmo hits ahead of everything else, so an arrow inside or behind furniture or walls can still be grabbed. */
export function gizmoFirst(items: Intersection[]): Intersection[] {
  const isGizmo = (i: Intersection) => i.object.userData[GIZMO_TAG] === true;
  if (!items.some(isGizmo)) return items;
  return [...items.filter(isGizmo), ...items.filter((i) => !isGizmo(i))];
}

/** Distance along the axis line (origin + s·dir) of the point closest to the pointer ray, or null when they are parallel. */
function alongAxis(ray: Ray, origin: Vector3, dir: Vector3): number | null {
  const w0 = origin.clone().sub(ray.origin);
  const b = dir.dot(ray.direction);
  const denom = 1 - b * b;
  if (Math.abs(denom) < 1e-4) return null;
  return (b * ray.direction.dot(w0) - dir.dot(w0)) / denom;
}

type Grab = { axis: Axis; pointerId: number; origin: Vector3; s0: number; start: Furniture };

/**
 * Arrows for moving the selected item along one axis at a time. Replaces dragging the item itself,
 * which caught stray clicks and pushed items into each other. Shown in the 3D view only.
 */
export function MoveGizmo({ item }: { item: Furniture }) {
  const getThree = useThree((s) => s.get);
  const grab = useRef<Grab | null>(null);
  const [hover, setHover] = useState<Axis | null>(null);
  const [active, setActive] = useState<Axis | null>(null);
  // Deselecting while the pointer is over an arrow would otherwise leave the grab cursor behind.
  useEffect(() => () => void (document.body.style.cursor = ""), []);

  const w = m(item.dims.w);
  const d = m(item.dims.d);
  const h = m(item.dims.h);
  // Long enough to clear the item, so each arrow head sits outside it.
  const floorLength = Math.max(w, d) / 2 + 0.35;
  const upLength = h / 2 + 0.35;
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
    const delta = (s - g.s0) / CM;
    const store = editorStore.getState();
    const { start } = g;
    if (g.axis === "z") {
      const elevation = Math.max(0, Math.round(start.elevation + delta));
      store.setPreview(setFurnitureElevation(store.plan, start.id, elevation));
      return;
    }
    const key = g.axis === "x" ? "x" : "y";
    let position = { ...start.position, [key]: Math.round(start.position[key] + delta) };
    // Wall snapping may pull on both axes; keep only the part along the dragged axis.
    if (store.snap) position = { ...start.position, [key]: snapToWalls(store.plan, { ...start, position })[key] };
    store.setPreview(moveFurniture(store.plan, start.id, position));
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
      <mesh renderOrder={1000}>
        <sphereGeometry args={[0.035, 16, 12]} />
        <meshBasicMaterial color="#ffffff" depthTest={false} />
      </mesh>
      {axes.map((axis) => {
        const length = axis === "z" ? upLength : floorLength;
        const lit = active === axis || (active === null && hover === axis);
        const color = lit ? HOVER : AXES[axis].color;
        // Arrows are built along +Y, then turned onto their axis.
        const rotation: [number, number, number] = axis === "x" ? [0, 0, -Math.PI / 2] : axis === "y" ? [Math.PI / 2, 0, 0] : [0, 0, 0];
        return (
          <group key={axis} rotation={rotation}>
            <mesh position={[0, length / 2, 0]} renderOrder={1000}>
              <cylinderGeometry args={[0.012, 0.012, length, 10]} />
              <meshBasicMaterial color={color} depthTest={false} transparent />
            </mesh>
            <mesh position={[0, length + 0.06, 0]} renderOrder={1000}>
              <coneGeometry args={[0.045, 0.12, 20]} />
              <meshBasicMaterial color={color} depthTest={false} transparent />
            </mesh>
            {/* Wider invisible handle that receives the pointer, so the thin arrow is easy to grab. */}
            <mesh
              position={[0, (length + 0.12) / 2 + 0.03, 0]}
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
              <cylinderGeometry args={[0.06, 0.06, length + 0.06, 8]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} depthTest={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
