"use client";

import { PerspectiveCamera, PointerLockControls } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Euler, type PerspectiveCamera as PerspCam, Vector3 } from "three";
import { isInDoorway, reachableDoor, resolveWalkMove, walkObstacles } from "@/domain/geometry/walk-collision";
import type { Plan } from "@/domain/plan/plan";
import { findFreeSpot, planBounds } from "@/domain/plan/snapping";
import { dimensions } from "@/domain/shared/dimensions";
import { editorStore } from "../store";
import { fromWorld, m } from "./units";
import { toggleDoorInReach, useViewEvents, viewEvents, walkInput } from "./view-events";

export const EYE_HEIGHT_CM = 160;
const WALKER_RADIUS_CM = 20;
const WALK_SPEED = 1.4; // m/s
const RUN_SPEED = 2.8;
/** How far away (cm) a door can be opened or shut with E. */
const DOOR_REACH_CM = 160;

const forward = new Vector3();
const euler = new Euler(0, 0, 0, "YXZ");

/**
 * First-person walk-through at eye height. Movement is resolved against the plan with the
 * domain's walk collision (walls, furniture below eye height, and doors that are shut).
 * E opens or shuts the door ahead; every door starts shut when walking starts.
 */
export function WalkCamera({ plan, lockSelector }: { plan: Plan; lockSelector: string }) {
  const camera = useRef<PerspCam>(null);
  const keys = useRef({ f: 0, b: 0, l: 0, r: 0, run: false });
  const openDoors = useViewEvents((s) => s.openDoors);
  const obstacles = useMemo(() => {
    const shut = new Set(plan.openings.filter((o) => o.kind === "door" && !openDoors.has(o.id)).map((o) => o.id));
    return walkObstacles(plan, EYE_HEIGHT_CM, shut);
  }, [plan, openDoors]);

  // Doors start shut each time walking starts, and nothing is left open for the other views.
  useEffect(() => {
    viewEvents.getState().resetDoors();
    return () => viewEvents.getState().resetDoors();
  }, []);
  const lastPose = useRef(0);

  // Start in a free spot, looking towards the middle of the room.
  useEffect(() => {
    const cam = camera.current;
    if (!cam) return;
    const p = editorStore.getState().plan;
    const spot = findFreeSpot(p, dimensions(2 * WALKER_RADIUS_CM + 10, 2 * WALKER_RADIUS_CM + 10, EYE_HEIGHT_CM));
    const b = planBounds(p);
    const start = b ? { x: spot.x, y: Math.min(spot.y + (b.max.y - spot.y) * 0.6, b.max.y - 60) } : spot;
    const safe = resolveWalkMove(spot, start, WALKER_RADIUS_CM, walkObstacles(p, EYE_HEIGHT_CM));
    cam.position.set(m(safe.x), m(EYE_HEIGHT_CM), m(safe.y));
    cam.rotation.set(0, 0, 0, "YXZ");
  }, []);

  useEffect(() => {
    const set = (e: KeyboardEvent, down: boolean) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
      const k = keys.current;
      if (e.key.toLowerCase() === "e") {
        if (down && !e.repeat) toggleDoorInReach();
        e.preventDefault();
        return;
      }
      switch (e.key.toLowerCase()) {
        case "w":
        case "arrowup":
          k.f = down ? 1 : 0;
          break;
        case "s":
        case "arrowdown":
          k.b = down ? 1 : 0;
          break;
        case "a":
        case "arrowleft":
          k.l = down ? 1 : 0;
          break;
        case "d":
        case "arrowright":
          k.r = down ? 1 : 0;
          break;
        case "shift":
          k.run = down;
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    const down = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      viewEvents.getState().setWalkPose(null);
    };
  }, []);

  useFrame((_, dt) => {
    const cam = camera.current;
    if (!cam) return;

    // Touch look (drag on the canvas) — mouse look is handled by pointer lock.
    if (walkInput.lookDX || walkInput.lookDY) {
      euler.setFromQuaternion(cam.quaternion);
      euler.y -= walkInput.lookDX * 0.005;
      euler.x = Math.max(-1.3, Math.min(1.3, euler.x - walkInput.lookDY * 0.005));
      cam.quaternion.setFromEuler(euler);
      walkInput.lookDX = 0;
      walkInput.lookDY = 0;
    }

    const k = keys.current;
    const ahead = Math.max(-1, Math.min(1, k.f - k.b + walkInput.forward));
    const side = Math.max(-1, Math.min(1, k.r - k.l + walkInput.right));
    cam.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1);
    forward.normalize();

    if (ahead || side) {
      const speed = (k.run || walkInput.run ? RUN_SPEED : WALK_SPEED) * Math.min(dt, 0.1);
      const dx = (forward.x * ahead - forward.z * side) * speed;
      const dz = (forward.z * ahead + forward.x * side) * speed;
      const from = fromWorld(cam.position.x, cam.position.z);
      const to = fromWorld(cam.position.x + dx, cam.position.z + dz);
      const next = resolveWalkMove(from, to, WALKER_RADIUS_CM, obstacles);
      cam.position.set(m(next.x), m(EYE_HEIGHT_CM), m(next.y));
    }

    const now = performance.now();
    if (now - lastPose.current > 100) {
      lastPose.current = now;
      const p = fromWorld(cam.position.x, cam.position.z);
      viewEvents.getState().setWalkPose({ x: p.x, y: p.y, yaw: Math.atan2(forward.z, forward.x) });
      // The door within reach, for the "Press E" prompt (and whether the walker is in its doorway).
      const current = editorStore.getState().plan;
      const door = reachableDoor(current, p, { x: forward.x, y: forward.z }, DOOR_REACH_CM);
      const events = viewEvents.getState();
      events.setDoorPrompt(
        door ? { id: door.id, open: events.openDoors.has(door.id), blocked: events.openDoors.has(door.id) && isInDoorway(current, door, p, WALKER_RADIUS_CM) } : null,
      );
    }
  });

  return (
    <>
      <PerspectiveCamera ref={camera} makeDefault fov={70} near={0.05} far={200} position={[0, m(EYE_HEIGHT_CM), 0]} />
      <PointerLockControls selector={lockSelector} />
    </>
  );
}
