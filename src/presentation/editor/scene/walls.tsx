"use client";

import { Line } from "@react-three/drei";
import { type ThreeEvent, useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef } from "react";
import type { Group, Mesh, MeshStandardMaterial } from "three";
import type { Opening, Plan, Wall } from "@/domain/plan/plan";
import { wallDirection, wallLength } from "@/domain/plan/plan-geometry";
import { type Vec2, add, distance, dot, perpLeft, scale, sub } from "@/domain/shared/vec2";
import { planBounds } from "@/domain/plan/snapping";
import { GlbModel, ModelBoundary } from "./furniture";
import { wallRoomCentres } from "./rooms";
import { editorStore, selectsByClick, useEditor } from "../store";
import { useViewEvents } from "./view-events";
import { COLORS, m, toWorld } from "./units";

type Piece = { from: number; to: number; bottom: number; top: number };

/**
 * Half-thickness extension for `wall` at corner point `p`, or 0 if `wall` does not own that
 * corner. A single wall's extension already fills the whole corner square, so letting every wall
 * meeting there extend would stack identical, exactly-coplanar boxes on top of each other —
 * solid z-fighting, worst where the walls have different colours. Only the wall with the
 * lexicographically smallest id at that point extends; the rest stop exactly at the vertex.
 */
function cornerExtension(plan: Plan, wall: Wall, p: Vec2): number {
  const atPoint = plan.walls.filter((w) => distance(w.a, p) < 1 || distance(w.b, p) < 1);
  if (atPoint.length < 2) return 0;
  const owner = atPoint.reduce((a, b) => (a.id < b.id ? a : b));
  return owner.id === wall.id ? wall.thickness / 2 : 0;
}

/**
 * Solid boxes that make up a wall: full-height stretches between openings, plus a lintel above
 * each opening and a sill below windows. In 2D only the full-height stretches are drawn, so
 * openings read as gaps in the plan.
 */
function wallPieces(plan: Plan, wall: Wall, openings: readonly Opening[], flat: boolean): Piece[] {
  const len = wallLength(wall);
  const startExt = cornerExtension(plan, wall, wall.a);
  const endExt = cornerExtension(plan, wall, wall.b);
  const pieces: Piece[] = [];
  let cursor = -startExt;
  for (const o of [...openings].sort((x, y) => x.offset - y.offset)) {
    if (o.offset > cursor) pieces.push({ from: cursor, to: o.offset, bottom: 0, top: wall.height });
    if (!flat) {
      const top = o.sill + o.height;
      if (top < wall.height) pieces.push({ from: o.offset, to: o.offset + o.width, bottom: top, top: wall.height });
      if (o.sill > 0) pieces.push({ from: o.offset, to: o.offset + o.width, bottom: 0, top: o.sill });
    }
    cursor = Math.max(cursor, o.offset + o.width);
  }
  if (cursor < len + endExt) pieces.push({ from: cursor, to: len + endExt, bottom: 0, top: wall.height });
  return pieces;
}

/** Ignore clicks that ended a drag or pan. */
export const isClick = (e: ThreeEvent<MouseEvent>) => e.delta <= 4;

/*
 * Furniture selects on pointer-down; walls and openings select on click (pointer-up). When an item behind a
 * (faded) wall takes the press, the wall in front would still get the click and steal the selection.
 * Furniture claims the press, and wall/opening clicks from that same press are ignored.
 */
let pressClaimed = false;
if (typeof window !== "undefined") window.addEventListener("pointerdown", () => (pressClaimed = false), true);
export const claimPress = () => {
  pressClaimed = true;
};
const wallClick = (e: ThreeEvent<MouseEvent>) => isClick(e) && !pressClaimed;

export function Walls({
  plan,
  flat,
  interactive,
  cutaway = false,
  walk = false,
}: {
  plan: Plan;
  flat: boolean;
  interactive: boolean;
  cutaway?: boolean;
  /** Walk mode: doors are real leaves that open and shut (E), instead of plan markers. */
  walk?: boolean;
}) {
  const selection = useEditor((s) => s.selection);
  const tool = useEditor((s) => s.tool);
  const b = planBounds(plan);
  const planCentre = b ? { x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2 } : null;
  const roomCentres = useMemo(() => wallRoomCentres(plan), [plan]);
  return (
    <group>
      {plan.walls.map((wall) => {
        const openings = plan.openings.filter((o) => o.wallId === wall.id);
        // A selected room colours all of its walls, so it reads as one selection, not a single wall.
        const selected =
          (selection?.kind === "wall" && selection.id === wall.id) ||
          (selection?.kind === "room" && (plan.rooms ?? []).some((r) => r.id === selection.id && r.wallIds.includes(wall.id)));
        return (
          <WallMesh
            key={wall.id}
            plan={plan}
            wall={wall}
            openings={openings}
            flat={flat}
            selected={selected}
            cutawayFrom={cutaway ? (roomCentres.get(wall.id) ?? planCentre) : null}
            onSelect={
              interactive && selectsByClick(tool)
                ? (e) => {
                    if (!wallClick(e)) return;
                    e.stopPropagation();
                    editorStore.getState().select({ kind: "wall", id: wall.id });
                  }
                : undefined
            }
            onSelectRoom={
              interactive && selectsByClick(tool)
                ? (e) => {
                    // Double-click selects the whole room the wall belongs to (the first click already selected the wall).
                    const room = (plan.rooms ?? []).find((r) => r.wallIds.includes(wall.id));
                    if (!room || pressClaimed) return;
                    e.stopPropagation();
                    editorStore.getState().select({ kind: "room", id: room.id });
                  }
                : undefined
            }
          />
        );
      })}
      {plan.openings.map((o) => {
        const wall = plan.walls.find((w) => w.id === o.wallId);
        if (!wall) return null;
        const selected = selection?.kind === "opening" && selection.id === o.id;
        return (
          <OpeningMarker
            key={o.id}
            wall={wall}
            opening={o}
            flat={flat}
            walk={walk}
            selected={selected}
            onSelect={
              interactive && selectsByClick(tool)
                ? (e) => {
                    if (!wallClick(e)) return;
                    e.stopPropagation();
                    editorStore.getState().select({ kind: "opening", id: o.id });
                  }
                : undefined
            }
          />
        );
      })}
    </group>
  );
}

function WallMesh({
  plan,
  wall,
  openings,
  flat,
  selected,
  cutawayFrom,
  onSelect,
  onSelectRoom,
}: {
  plan: Plan;
  wall: Wall;
  openings: readonly Opening[];
  flat: boolean;
  selected: boolean;
  /** Room centre; when set, the wall fades out while the camera looks at it from outside. */
  cutawayFrom: Vec2 | null;
  onSelect?: (e: ThreeEvent<MouseEvent>) => void;
  onSelectRoom?: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const pieces = useMemo(() => wallPieces(plan, wall, openings, flat), [plan, wall, openings, flat]);
  const u = wallDirection(wall);
  const yaw = -Math.atan2(u.y, u.x);
  // 2D keeps the dark plan style for readability. In 3D the wall keeps its paint colour, and a
  // selection shows as a teal glow, so the colour stays visible while it is being picked.
  const color = flat ? (selected ? COLORS.teal : COLORS.wall2d) : (wall.color ?? COLORS.wall3d);
  const group = useRef<Group>(null);

  // Dollhouse view: a wall between the camera and the room would hide the whole interior, so it
  // turns see-through while the camera is on its outer side.
  useFrame(({ camera }) => {
    if (!cutawayFrom || !group.current) return;
    const mid = add(wall.a, scale(u, wallLength(wall) / 2));
    let outward = perpLeft(u);
    if (dot(sub(cutawayFrom, mid), outward) > 0) outward = scale(outward, -1);
    const toCamera = { x: camera.position.x / 0.01 - mid.x, y: camera.position.z / 0.01 - mid.y };
    const fade = dot(toCamera, outward) > wall.thickness;
    group.current.children.forEach((child) => {
      const material = (child as Mesh).material as MeshStandardMaterial;
      if (material.transparent === fade) return; // pieces rebuilt by React start opaque
      material.transparent = fade;
      material.opacity = fade ? 0.14 : 1;
      material.depthWrite = !fade;
      material.needsUpdate = true;
    });
  });

  return (
    <group ref={group} onClick={onSelect} onDoubleClick={onSelectRoom}>
      {pieces.map((p, i) => {
        const centre = add(wall.a, scale(u, (p.from + p.to) / 2));
        const [x, , z] = toWorld(centre);
        return (
          <mesh key={i} position={[x, m((p.bottom + p.top) / 2), z]} rotation-y={yaw}>
            <boxGeometry args={[m(p.to - p.from), m(p.top - p.bottom), m(wall.thickness)]} />
            {flat ? (
              <meshBasicMaterial color={color} />
            ) : (
              <meshStandardMaterial color={color} roughness={0.92} emissive={selected ? COLORS.teal : "#000000"} emissiveIntensity={selected ? 0.45 : 0} />
            )}
          </mesh>
        );
      })}
    </group>
  );
}

/** Door swing arc and leaf, window glass, and an invisible hit box for selecting the opening. */
function OpeningMarker({
  wall,
  opening,
  flat,
  walk,
  selected,
  onSelect,
}: {
  wall: Wall;
  opening: Opening;
  flat: boolean;
  walk: boolean;
  selected: boolean;
  onSelect?: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const u = wallDirection(wall);
  const yaw = -Math.atan2(u.y, u.x);
  const centre = add(wall.a, scale(u, opening.offset + opening.width / 2));
  const [cx, , cz] = toWorld(centre);
  const accent = selected ? COLORS.teal : flat ? "#5d6a66" : "#7c8a86";

  const swing = useMemo(() => {
    if (opening.kind !== "door" || !opening.swing || walk) return null;
    const side = opening.swing.side === "in" ? 1 : -1;
    const n = scale(perpLeft(u), side);
    const face = scale(n, wall.thickness / 2);
    const start = add(add(wall.a, scale(u, opening.offset)), face);
    const end = add(start, scale(u, opening.width));
    const hinge = opening.swing.hinge === "start" ? start : end;
    const closedDir = opening.swing.hinge === "start" ? u : scale(u, -1);
    const points: [number, number, number][] = [];
    for (let i = 0; i <= 24; i++) {
      const t = (i / 24) * (Math.PI / 2);
      const dir = add(scale(closedDir, Math.cos(t)), scale(n, Math.sin(t)));
      points.push(toWorld(add(hinge, scale(dir, opening.width)), 0.6));
    }
    const leaf: [number, number, number][] = [toWorld(hinge, 0.6), toWorld(add(hinge, scale(n, opening.width)), 0.6)];
    return { points, leaf };
  }, [opening, u, wall, walk]);

  return (
    <group>
      {swing && (
        <>
          <Line points={swing.points} color={accent} lineWidth={selected ? 2.5 : 1.5} dashed dashSize={0.05} gapSize={0.04} />
          <Line points={swing.leaf} color={accent} lineWidth={selected ? 3 : 2} />
        </>
      )}
      {/* The picked door or window model fills the hole: opening width × height × wall thickness. */}
      {/* Walk mode: the door is a leaf on its hinge that opens and shuts with E. */}
      {walk && opening.kind === "door" && <SwingingDoor wall={wall} opening={opening} />}
      {opening.model && !flat && !(walk && opening.kind === "door") && (
        <group position={[cx, m(opening.sill), cz]} rotation-y={yaw}>
          <ModelBoundary key={opening.model.modelUrl} fallback={null}>
            <Suspense fallback={null}>
              <GlbModel url={opening.model.modelUrl} w={m(opening.width)} d={m(wall.thickness)} h={m(opening.height)} />
            </Suspense>
          </ModelBoundary>
        </group>
      )}
      {opening.kind === "window" && !(opening.model && !flat) && (
        <mesh position={[cx, m(flat ? wall.height + 1 : opening.sill + opening.height / 2), cz]} rotation-y={yaw}>
          <boxGeometry args={[m(opening.width), m(flat ? 2 : opening.height), m(flat ? wall.thickness : 2)]} />
          <meshStandardMaterial color={selected ? COLORS.tealLight : COLORS.glass} transparent opacity={flat ? 0.95 : 0.35} />
        </mesh>
      )}
      <mesh
        position={[cx, m(opening.sill + opening.height / 2), cz]}
        rotation-y={yaw}
        onClick={onSelect}
      >
        <boxGeometry args={[m(opening.width), m(flat ? wall.height + 4 : opening.height), m(wall.thickness + 4)]} />
        <meshBasicMaterial color={COLORS.teal} transparent opacity={selected ? 0.25 : 0} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** Fraction of a right angle an open door swings to (stops just short of the wall). */
const DOOR_OPEN_ANGLE = (Math.PI / 2) * 0.95;
/** Swing speed, radians per second (a full open takes about half a second). */
const DOOR_SWING_SPEED = 3;
const LEAF_THICKNESS_CM = 4;

/**
 * Walk mode door: the picked door model (or a plain panel) turning on its hinge. The hinge is at
 * the opening's start or end on the wall's centreline; it swings to the side the door opens to.
 * Shut, it sits exactly where the model sits in the 3D view.
 */
function SwingingDoor({ wall, opening }: { wall: Wall; opening: Opening }) {
  const open = useViewEvents((s) => s.openDoors.has(opening.id));
  const pivot = useRef<Group>(null);
  const angle = useRef(0);

  const u = wallDirection(wall);
  const n = scale(perpLeft(u), opening.swing?.side === "out" ? -1 : 1);
  const hingeAtStart = (opening.swing?.hinge ?? "start") === "start";
  const closedDir = hingeAtStart ? u : scale(u, -1);
  const [hx, , hz] = toWorld(add(wall.a, scale(u, opening.offset + (hingeAtStart ? 0 : opening.width))));
  const yawFor = (a: number) => {
    const dir = add(scale(closedDir, Math.cos(a)), scale(n, Math.sin(a)));
    return -Math.atan2(dir.y, dir.x);
  };

  useFrame((_, dt) => {
    const target = open ? DOOR_OPEN_ANGLE : 0;
    const diff = target - angle.current;
    angle.current += Math.sign(diff) * Math.min(Math.abs(diff), DOOR_SWING_SPEED * Math.min(dt, 0.1));
    // Set every frame, so a re-render (which resets the prop below) never leaves it out of step.
    if (pivot.current) pivot.current.rotation.y = yawFor(angle.current);
  });

  const panel = (
    <mesh position={[0, m(opening.height / 2), 0]}>
      <boxGeometry args={[m(opening.width - 2), m(opening.height - 1), m(LEAF_THICKNESS_CM)]} />
      <meshStandardMaterial color="#b89a76" roughness={0.75} />
    </mesh>
  );

  return (
    <group position={[hx, m(opening.sill), hz]}>
      <group ref={pivot} rotation-y={yawFor(0)}>
        <group position={[m(opening.width / 2), 0, 0]}>
          {opening.model ? (
            <ModelBoundary key={opening.model.modelUrl} fallback={panel}>
              <Suspense fallback={panel}>
                <GlbModel url={opening.model.modelUrl} w={m(opening.width)} d={m(wall.thickness)} h={m(opening.height)} />
              </Suspense>
            </ModelBoundary>
          ) : (
            panel
          )}
        </group>
      </group>
    </group>
  );
}
