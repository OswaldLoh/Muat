"use client";

import { Html } from "@react-three/drei";
import { type ThreeEvent, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import type { OrthographicCamera } from "three";
import type { Opening, Plan, Wall } from "@/domain/plan/plan";
import { wallDirection, wallLength } from "@/domain/plan/plan-geometry";
import { closestPointOnSegment } from "@/domain/geometry/polygon";
import { type Vec2, add, distance, dot, length, normalize, scale, sub } from "@/domain/shared/vec2";
import { editorStore, selectsByClick, useEditor } from "../store";
import { isClick } from "./walls";
import { COLORS, fromWorld, m, toWorld } from "./units";

const OPENING_WIDTH: Record<Opening["kind"], number> = { door: 80, window: 120, opening: 90 };
const GRID_CM = 5;
const ENDPOINT_SNAP_CM = 15;

function typingInField(target: EventTarget | null) {
  return target instanceof HTMLElement && Boolean(target.closest("input, textarea, select, [contenteditable], [role=dialog]"));
}

/** Snaps a cursor point to wall endpoints, then the grid; while drawing, also to 15° directions. */
function snapPoint(plan: Plan, p: Vec2, start: Vec2 | null, snap: boolean, free: boolean): Vec2 {
  if (!snap || free) return { x: Math.round(p.x), y: Math.round(p.y) };
  for (const w of plan.walls) {
    for (const end of [w.a, w.b]) if (distance(end, p) < ENDPOINT_SNAP_CM) return end;
  }
  if (start && distance(start, p) > 1) {
    const v = sub(p, start);
    const step = Math.PI / 12;
    const angle = Math.round(Math.atan2(v.y, v.x) / step) * step;
    const len = Math.round(length(v));
    return { x: Math.round(start.x + Math.cos(angle) * len), y: Math.round(start.y + Math.sin(angle) * len) };
  }
  return { x: Math.round(p.x / GRID_CM) * GRID_CM, y: Math.round(p.y / GRID_CM) * GRID_CM };
}

function nearestWall(plan: Plan, p: Vec2): Wall | null {
  let best: Wall | null = null;
  let bestDistance = Infinity;
  for (const w of plan.walls) {
    const d = distance(p, closestPointOnSegment(p, w.a, w.b));
    if (d < w.thickness / 2 + 30 && d < bestDistance) {
      best = w;
      bestDistance = d;
    }
  }
  return best;
}

function openingOffset(wall: Wall, p: Vec2, width: number) {
  const along = dot(sub(p, wall.a), wallDirection(wall));
  return Math.max(0, Math.min(wallLength(wall) - width, Math.round(along - width / 2)));
}

/**
 * Invisible floor that receives every pointer event on the canvas. The parent remounts it when the
 * tool changes, which ends any wall chain in progress. It drives the active tool
 * (draw walls, place doors/windows), panning in 2D, and clearing the selection.
 */
export function InteractionLayer({ plan, flat, interactive }: { plan: Plan; flat: boolean; interactive: boolean }) {
  const tool = useEditor((s) => s.tool);
  const snap = useEditor((s) => s.snap);
  const getThree = useThree((s) => s.get);
  const [cursor, setCursor] = useState<Vec2 | null>(null);
  const [start, setStart] = useState<Vec2 | null>(null);
  const [chainStart, setChainStart] = useState<Vec2 | null>(null);
  // Walls drawn in the current chain; closing the chain turns them into a room.
  const chainWalls = useRef<string[]>([]);
  const [typed, setTyped] = useState("");
  const pan = useRef<{ x: number; y: number; camX: number; camZ: number; active: boolean } | null>(null);
  const altRef = useRef(false);

  // Typed length for the wall being drawn: digits, Backspace, Enter to place, Esc to stop.
  useEffect(() => {
    if (!interactive) return;
    const onKey = (e: KeyboardEvent) => {
      altRef.current = e.altKey;
      if (tool !== "wall" || typingInField(e.target)) return;
      if (e.key === "Escape") {
        if (start) {
          e.stopPropagation();
          setStart(null);
          setChainStart(null);
          chainWalls.current = [];
          setTyped("");
        }
        return;
      }
      if (!start) return;
      if (/^[0-9]$/.test(e.key) || (e.key === "." && !typed.includes("."))) {
        e.preventDefault();
        setTyped((t) => (t + e.key).slice(0, 6));
      } else if (e.key === "Backspace") {
        e.preventDefault();
        setTyped((t) => t.slice(0, -1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const len = Number(typed);
        if (!typed || !(len > 0)) return;
        const dirSource = cursor && distance(cursor, start) > 1 ? sub(cursor, start) : { x: 1, y: 0 };
        const end = add(start, scale(normalize(dirSource), len));
        const rounded = { x: Math.round(end.x * 10) / 10, y: Math.round(end.y * 10) / 10 };
        const id = editorStore.getState().addWallSegment(start, rounded);
        if (id) {
          chainWalls.current.push(id);
          setStart(rounded);
        }
        setTyped("");
      }
    };
    const onKeyUp = (e: KeyboardEvent) => (altRef.current = e.altKey);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [interactive, tool, start, typed, cursor]);

  useEffect(() => {
    const stop = () => (pan.current = null);
    window.addEventListener("pointerup", stop);
    return () => window.removeEventListener("pointerup", stop);
  }, []);

  if (!interactive) return null;

  const floorPoint = (e: ThreeEvent<PointerEvent | MouseEvent>) => fromWorld(e.point.x, e.point.z);

  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    const p = floorPoint(e);
    if (flat && pan.current) {
      const camera = getThree().camera;
      const ortho = camera as OrthographicCamera;
      const dx = e.nativeEvent.clientX - pan.current.x;
      const dy = e.nativeEvent.clientY - pan.current.y;
      if (!pan.current.active && Math.hypot(dx, dy) > 3) pan.current.active = true;
      if (pan.current.active) {
        camera.position.x = pan.current.camX - dx / ortho.zoom;
        camera.position.z = pan.current.camZ - dy / ortho.zoom;
        camera.updateMatrixWorld();
        getThree().invalidate();
      }
      return;
    }
    if (tool === "wall") setCursor(snapPoint(plan, p, start, snap, altRef.current || e.nativeEvent.altKey));
    else if (!selectsByClick(tool)) setCursor(p);
  };

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (flat && selectsByClick(tool) && e.button === 0) {
      const camera = getThree().camera;
      pan.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, camX: camera.position.x, camZ: camera.position.z, active: false };
    }
  };

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (!isClick(e)) return;
    const store = editorStore.getState();
    const p = floorPoint(e);
    if (selectsByClick(tool)) {
      store.select(null);
      return;
    }
    if (tool === "wall") {
      const point = snapPoint(plan, p, start, snap, e.nativeEvent.altKey);
      if (!start) {
        setStart(point);
        setChainStart(point);
        chainWalls.current = [];
        return;
      }
      if (distance(point, start) < 10) return;
      const closed = Boolean(chainStart && distance(point, chainStart) < 1);
      // Back at the first point with at least two walls drawn: the loop becomes a room.
      if (closed && chainWalls.current.length >= 2) {
        if (store.closeWallChain(start, point, chainWalls.current)) {
          setStart(null);
          setChainStart(null);
          chainWalls.current = [];
          setTyped("");
        }
        return;
      }
      const id = store.addWallSegment(start, point);
      if (id) {
        chainWalls.current.push(id);
        setStart(closed ? null : point);
        if (closed) {
          setChainStart(null);
          chainWalls.current = [];
        }
        setTyped("");
      }
      return;
    }
    if (tool !== "door" && tool !== "window" && tool !== "opening") return;
    const wall = nearestWall(plan, p);
    if (!wall) {
      store.notify("info", "Click on a wall to place it");
      return;
    }
    // The tool stays on so several doors or windows can be placed; Esc or right-click ends it.
    store.placeOpening(tool, wall.id, openingOffset(wall, p, OPENING_WIDTH[tool]));
  };

  // Right-click leaves any drawing or placing tool and goes back to Select.
  const onContextMenu = (e: ThreeEvent<MouseEvent>) => {
    if (selectsByClick(tool)) return;
    e.stopPropagation();
    e.nativeEvent.preventDefault();
    editorStore.getState().setTool("pointer");
  };

  const onDoubleClick = () => {
    if (tool === "wall") {
      setStart(null);
      setChainStart(null);
      chainWalls.current = [];
      setTyped("");
    }
  };

  // Ghost previews for the active tool.
  let ghost: React.ReactNode = null;
  if (tool === "wall" && cursor) {
    const end = start && typed && Number(typed) > 0 && distance(cursor, start) > 1 ? add(start, scale(normalize(sub(cursor, start)), Number(typed))) : cursor;
    ghost = (
      <>
        <mesh position={toWorld(cursor, 1)}>
          <cylinderGeometry args={[0.06, 0.06, 0.01, 20]} />
          <meshBasicMaterial color={COLORS.teal} />
        </mesh>
        {start && distance(start, end) > 1 && <GhostWall a={start} b={end} label={typed ? `${typed} cm ↵` : `${Math.round(distance(start, end))} cm`} />}
      </>
    );
  } else if ((tool === "door" || tool === "window" || tool === "opening") && cursor) {
    const wall = nearestWall(plan, cursor);
    if (wall) {
      const width = OPENING_WIDTH[tool];
      const offset = openingOffset(wall, cursor, width);
      const u = wallDirection(wall);
      const a = add(wall.a, scale(u, offset));
      ghost = <GhostWall a={a} b={add(a, scale(u, width))} label={`${tool === "opening" ? "Opening" : tool === "door" ? "Door" : "Window"} · ${width} cm`} thickness={wall.thickness + 6} />;
    }
  }

  return (
    <group>
      <mesh
        rotation-x={-Math.PI / 2}
        position={[0, -0.001, 0]}
        onPointerMove={onPointerMove}
        onPointerDown={onPointerDown}
        onClick={onClick}
        onDoubleClick={onDoubleClick}
        onContextMenu={onContextMenu}
        onPointerLeave={() => setCursor(null)}
      >
        <planeGeometry args={[400, 400]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {ghost}
    </group>
  );
}

function GhostWall({ a, b, label, thickness = 10 }: { a: Vec2; b: Vec2; label: string; thickness?: number }) {
  const v = sub(b, a);
  const len = length(v);
  const mid = add(a, scale(v, 0.5));
  const [x, , z] = toWorld(mid);
  return (
    <group>
      <mesh position={[x, 0.02, z]} rotation-y={-Math.atan2(v.y, v.x)}>
        <boxGeometry args={[m(len), 0.04, m(thickness)]} />
        <meshBasicMaterial color={COLORS.teal} transparent opacity={0.55} />
      </mesh>
      <Html center position={[x, 0.1, z]} zIndexRange={[30, 0]} style={{ pointerEvents: "none" }}>
        <span className="scene-chip scene-chip--measure">{label}</span>
      </Html>
    </group>
  );
}
