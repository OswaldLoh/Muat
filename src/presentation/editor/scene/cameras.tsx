"use client";

import { OrbitControls, OrthographicCamera, PerspectiveCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import type { OrthographicCamera as OrthoCam, PerspectiveCamera as PerspCam } from "three";
import { Vector3 } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Plan } from "@/domain/plan/plan";
import { planBounds } from "@/domain/plan/snapping";
import { editorStore, useEditor } from "../store";
import { m } from "./units";
import { useViewEvents, viewEvents } from "./view-events";

/**
 * W A S D by physical key position (e.code), so movement works on any keyboard layout and while an
 * input method is active (e.key is then "Process" or a different letter). Falls back to e.key.
 */
const MOVE_CODES: Record<string, "w" | "a" | "s" | "d"> = { KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d" };
function moveKey(e: KeyboardEvent): "w" | "a" | "s" | "d" | null {
  if (MOVE_CODES[e.code]) return MOVE_CODES[e.code];
  const k = e.key.toLowerCase();
  return k === "w" || k === "a" || k === "s" || k === "d" ? k : null;
}

/** Whether W A S D drive this view: always in its own mode; in Split, only the pane last clicked into. */
function keysGoTo(view: "2d" | "3d"): boolean {
  const mode = editorStore.getState().viewMode;
  if (mode === view) return true;
  return mode === "split" && viewEvents.getState().keyView === view;
}

function roomFrame(plan: Plan) {
  const b = planBounds(plan);
  if (!b && plan.furniture.length > 0) {
    // No walls (the single-item editor): frame the furniture, with room to see it whole.
    const xs = plan.furniture.flatMap((f) => [f.position.x - Math.max(f.dims.w, f.dims.d) / 2, f.position.x + Math.max(f.dims.w, f.dims.d) / 2]);
    const ys = plan.furniture.flatMap((f) => [f.position.y - Math.max(f.dims.w, f.dims.d) / 2, f.position.y + Math.max(f.dims.w, f.dims.d) / 2]);
    const h = Math.max(...plan.furniture.map((f) => f.elevation + f.dims.h));
    const span = Math.max(m(Math.max(...xs) - Math.min(...xs)), m(h), 0.5) * 1.6;
    return { cx: m((Math.min(...xs) + Math.max(...xs)) / 2), cz: m((Math.min(...ys) + Math.max(...ys)) / 2), w: span, d: span };
  }
  if (!b) return { cx: 2.1, cz: 1.7, w: 4.2, d: 3.4 };
  return { cx: m((b.min.x + b.max.x) / 2), cz: m((b.min.y + b.max.y) / 2), w: Math.max(m(b.max.x - b.min.x), 1), d: Math.max(m(b.max.y - b.min.y), 1) };
}

/**
 * 2D plan view: the same scene seen through an orthographic camera looking straight down, with
 * "up" = -z so the plan matches the builder. Wheel zooms towards the cursor; drag on empty floor pans.
 */
export function TopDownCamera({ plan }: { plan: Plan }) {
  const ref = useRef<OrthoCam>(null);
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const fitId = useViewEvents((s) => s.fitId);
  const focus = useEditor((s) => s.focus);
  const hasWalls = plan.walls.length > 0;

  useEffect(() => {
    const cam = ref.current;
    if (!cam) return;
    const f = roomFrame(editorStore.getState().plan);
    cam.position.set(f.cx, 60, f.cz);
    cam.zoom = Math.max(12, Math.min(size.width / (f.w * 1.3), size.height / (f.d * 1.45)));
    cam.updateProjectionMatrix();
    invalidate();
  }, [fitId, hasWalls, size.width, size.height, invalidate]);

  useEffect(() => {
    const cam = ref.current;
    if (!cam || !focus) return;
    cam.position.x = m(focus.point.x);
    cam.position.z = m(focus.point.y);
    invalidate();
  }, [focus, invalidate]);

  useEffect(() => {
    const el = gl.domElement;
    const onWheel = (e: WheelEvent) => {
      const cam = ref.current;
      if (!cam) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const sx = e.clientX - rect.left - rect.width / 2;
      const sy = e.clientY - rect.top - rect.height / 2;
      const worldX = cam.position.x + sx / cam.zoom;
      const worldZ = cam.position.z + sy / cam.zoom;
      cam.zoom = Math.max(12, Math.min(800, cam.zoom * Math.exp(-e.deltaY * 0.0015)));
      cam.position.x = worldX - sx / cam.zoom;
      cam.position.z = worldZ - sy / cam.zoom;
      cam.updateProjectionMatrix();
      invalidate();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [gl, invalidate]);

  // W A S D (held) move the 2D view; speed is constant on screen, whatever the zoom.
  const held = useRef(new Set<string>());
  useEffect(() => {
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && Boolean(t.closest("input, textarea, select, [contenteditable], [role=dialog]"));
    const down = (e: KeyboardEvent) => {
      const key = moveKey(e);
      if (!key || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (!keysGoTo("2d")) return;
      e.preventDefault();
      held.current.add(key);
      invalidate();
    };
    const up = (e: KeyboardEvent) => {
      const key = moveKey(e);
      if (key) held.current.delete(key);
      if (e.key === "Shift") held.current.delete("shift");
    };
    const clear = () => held.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, [invalidate]);
  useFrame((_, delta) => {
    const cam = ref.current;
    const keys = held.current;
    if (!cam || keys.size === 0) return;
    const step = (600 * Math.min(delta, 0.05)) / cam.zoom; // 600 screen px per second
    cam.position.x += ((keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0)) * step;
    cam.position.z += ((keys.has("s") ? 1 : 0) - (keys.has("w") ? 1 : 0)) * step;
    cam.updateMatrixWorld();
    invalidate(); // on-demand rendering: keep drawing while a key is held
  });

  return <OrthographicCamera ref={ref} makeDefault rotation={[-Math.PI / 2, 0, 0]} near={0.1} far={200} position={[2, 60, 2]} zoom={80} />;
}

/**
 * 3D view: perspective camera orbiting the room. Furniture drags pause the orbit controls.
 * The controls are bound to this camera explicitly: the canvas is shared with the 2D view, and
 * controls created against the previous default camera would lose their target.
 */
export function OrbitCamera({ plan }: { plan: Plan }) {
  const [cam, setCam] = useState<PerspCam | null>(null);
  const controls = useRef<OrbitControlsImpl>(null);
  const dragging = useEditor((s) => s.dragging);
  const invalidate = useThree((s) => s.invalidate);
  const fitId = useViewEvents((s) => s.fitId);
  const focus = useEditor((s) => s.focus);
  const target = useRef<Vector3 | null>(null);
  const hasWalls = plan.walls.length > 0;

  useEffect(() => {
    const ctl = controls.current;
    if (!cam || !ctl) return;
    const f = roomFrame(editorStore.getState().plan);
    const span = Math.max(f.w, f.d);
    const plan = editorStore.getState().plan;
    if (plan.walls.length === 0 && plan.furniture.length > 0) {
      // A single item: a three-quarter view at eye level, aimed at its middle.
      const h = Math.max(...plan.furniture.map((i) => m(i.elevation + i.dims.h)));
      ctl.object.position.set(f.cx + span * 0.8, h * 0.5 + span * 0.6, f.cz + span * 1.1);
      ctl.target.set(f.cx, h * 0.45, f.cz);
    } else {
      ctl.object.position.set(f.cx + span * 0.5, span * 1.25 + 2, f.cz + span * 1.0);
      ctl.target.set(f.cx, 0.5, f.cz);
    }
    ctl.update();
  }, [cam, fitId, hasWalls]);

  useEffect(() => {
    if (!focus) return;
    target.current = new Vector3(m(focus.point.x), 0.5, m(focus.point.y));
    invalidate(); // on-demand rendering: start the glide
  }, [focus, invalidate]);

  // W A S D (held) move the camera and its orbit target together across the floor, relative to
  // where the camera faces; Shift moves faster. In Split only while the 3D pane has focus.
  const held = useRef(new Set<string>());
  useEffect(() => {
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && Boolean(t.closest("input, textarea, select, [contenteditable], [role=dialog]"));
    const down = (e: KeyboardEvent) => {
      if (e.key === "Shift") held.current.add("shift");
      const key = moveKey(e);
      if (!key || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (!keysGoTo("3d")) return;
      e.preventDefault();
      held.current.add(key);
      invalidate();
    };
    const up = (e: KeyboardEvent) => {
      const key = moveKey(e);
      if (key) held.current.delete(key);
      if (e.key === "Shift") held.current.delete("shift");
    };
    const clear = () => held.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, [invalidate]);
  const forward = useRef(new Vector3());
  const right = useRef(new Vector3());

  // Glide the orbit target to a focused issue.
  useFrame((_, delta) => {
    const ctl = controls.current;
    const keys = held.current;
    if (ctl && (keys.has("w") || keys.has("a") || keys.has("s") || keys.has("d"))) {
      const f = forward.current.subVectors(ctl.target, ctl.object.position).setY(0);
      if (f.lengthSq() < 1e-6) f.set(0, 0, -1);
      f.normalize();
      const r = right.current.set(-f.z, 0, f.x);
      // Faster when zoomed out, so a big house is as quick to cross as a small room.
      const speed = (1 + ctl.object.position.distanceTo(ctl.target) * 0.45) * (keys.has("shift") ? 2.5 : 1);
      const step = speed * Math.min(delta, 0.05);
      const move = f.multiplyScalar(((keys.has("w") ? 1 : 0) - (keys.has("s") ? 1 : 0)) * step).add(r.multiplyScalar(((keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0)) * step));
      ctl.object.position.add(move);
      ctl.target.add(move);
      ctl.update();
      invalidate(); // on-demand rendering: keep drawing while a key is held
    }
    if (!ctl || !target.current) return;
    ctl.target.lerp(target.current, 0.15);
    if (ctl.target.distanceTo(target.current) < 0.01) target.current = null;
    ctl.update();
  });

  return (
    <>
      <PerspectiveCamera ref={setCam} makeDefault fov={45} near={0.05} far={300} position={[6, 5, 7]} />
      <OrbitControls
        ref={controls}
        camera={cam ?? undefined}
        makeDefault
        enabled={!dragging}
        enableDamping
        dampingFactor={0.12}
        maxPolarAngle={Math.PI / 2 - 0.06}
        minDistance={1}
        maxDistance={45}
      />
    </>
  );
}
