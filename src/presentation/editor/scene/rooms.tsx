"use client";

import { Html } from "@react-three/drei";
import { type ThreeEvent, useThree } from "@react-three/fiber";
import { useRef } from "react";
import { Plane, Vector3 } from "three";
import type { Plan, Room } from "@/domain/plan/plan";
import { roomInterior, snapRoomDelta } from "@/domain/plan/rooms";
import type { Vec2 } from "@/domain/shared/vec2";
import { editorStore, previewRoomMove, selectsByClick, useEditor } from "../store";
import { isClick } from "./walls";
import { COLORS, fromWorld, m } from "./units";

const floorPlane = new Plane(new Vector3(0, 1, 0), 0);
const hit = new Vector3();

/** Interior centre of the room that owns each wall, so labels and cutaways know which side is inside. */
export function wallRoomCentres(plan: Plan): Map<string, Vec2> {
  const centres = new Map<string, Vec2>();
  for (const room of plan.rooms ?? []) {
    const b = roomInterior(plan, room);
    const c = { x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2 };
    room.wallIds.forEach((id) => centres.set(id, c));
  }
  return centres;
}

/**
 * Floors of named rooms. In a house they are the handle for rooms: click to select, drag a
 * selected room to move it (snapping flush against its neighbours).
 */
export function RoomFloors({ plan, flat, interactive }: { plan: Plan; flat: boolean; interactive: boolean }) {
  const kind = useEditor((s) => s.kind);
  const selection = useEditor((s) => s.selection);
  return (
    <group>
      {(plan.rooms ?? []).map((room) => (
        <RoomFloor
          key={room.id}
          plan={plan}
          room={room}
          flat={flat}
          selected={selection?.kind === "room" && selection.id === room.id}
          interactive={interactive && kind === "house"}
          labelled={kind === "house" || (plan.rooms ?? []).length > 1}
        />
      ))}
    </group>
  );
}

function RoomFloor({
  plan,
  room,
  flat,
  selected,
  interactive,
  labelled,
}: {
  plan: Plan;
  room: Room;
  flat: boolean;
  selected: boolean;
  interactive: boolean;
  labelled: boolean;
}) {
  const tool = useEditor((s) => s.tool);
  const getThree = useThree((s) => s.get);
  const drag = useRef<{ start: Vec2; pointerId: number } | null>(null);
  const b = roomInterior(plan, room);
  const w = b.max.x - b.min.x;
  const d = b.max.y - b.min.y;
  const area = (w * d) / 10000;
  // Clicking selects the room with either select tool; only select-and-drag moves it.
  const active = interactive && selectsByClick(tool);
  const canDrag = interactive && tool === "select";

  const setControls = (enabled: boolean) => {
    const controls = getThree().controls as unknown as { enabled: boolean } | null;
    if (controls) controls.enabled = enabled;
  };

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (!canDrag || !selected || e.button !== 0 || editorStore.getState().readOnly) return;
    if (!e.ray.intersectPlane(floorPlane, hit)) return;
    e.stopPropagation();
    drag.current = { start: fromWorld(hit.x, hit.z), pointerId: e.pointerId };
    (e.target as unknown as Element).setPointerCapture(e.pointerId);
    setControls(false);
    editorStore.getState().setDragging(true);
  };

  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    const g = drag.current;
    if (!g || g.pointerId !== e.pointerId || !e.ray.intersectPlane(floorPlane, hit)) return;
    e.stopPropagation();
    const p = fromWorld(hit.x, hit.z);
    const raw = { x: p.x - g.start.x, y: p.y - g.start.y };
    const store = editorStore.getState();
    previewRoomMove(room.id, store.snap ? snapRoomDelta(store.plan, room.id, raw) : { x: Math.round(raw.x), y: Math.round(raw.y) });
  };

  const endDrag = (e: ThreeEvent<PointerEvent>) => {
    const g = drag.current;
    if (!g || g.pointerId !== e.pointerId) return;
    drag.current = null;
    (e.target as unknown as Element).releasePointerCapture?.(e.pointerId);
    const store = editorStore.getState();
    store.commitPreview();
    store.setDragging(false);
    setControls(true);
  };

  return (
    <group>
      <mesh
        rotation-x={-Math.PI / 2}
        position={[m(b.min.x + w / 2), 0, m(b.min.y + d / 2)]}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={(e) => {
          if (!active || !isClick(e)) return;
          e.stopPropagation();
          editorStore.getState().select({ kind: "room", id: room.id });
        }}
      >
        <planeGeometry args={[m(w), m(d)]} />
        {flat ? (
          <meshBasicMaterial color={selected ? "#cfe7e4" : "#fbfaf7"} />
        ) : (
          <meshStandardMaterial color={selected ? "#bfdcd5" : COLORS.floor} roughness={0.95} />
        )}
      </mesh>
      {labelled && flat && (
        <Html center position={[m(b.min.x + w / 2), 0.05, m(b.min.y + d / 2)]} zIndexRange={[15, 0]} style={{ pointerEvents: "none" }}>
          <span className={`room-chip ${selected ? "room-chip--selected" : ""}`}>
            <b>{room.name}</b>
            <small>{area.toFixed(1)} m²</small>
          </span>
        </Html>
      )}
    </group>
  );
}
