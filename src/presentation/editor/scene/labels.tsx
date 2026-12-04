"use client";

import { Html, Line } from "@react-three/drei";
import type { Plan, Wall } from "@/domain/plan/plan";
import { wallDirection, wallLength } from "@/domain/plan/plan-geometry";
import { planBounds, wallClearances } from "@/domain/plan/snapping";
import { type Vec2, add, distance, dot, perpLeft, scale, sub } from "@/domain/shared/vec2";
import { useEditor } from "../store";
import { wallRoomCentres } from "./rooms";
import { toWorld } from "./units";

/** Length of the wall's inside face: the centreline minus half a thickness at each joined corner. */
export function innerLength(plan: Plan, wall: Wall): number {
  const joined = (p: Vec2) => plan.walls.some((w) => w.id !== wall.id && (distance(w.a, p) < 1 || distance(w.b, p) < 1));
  return wallLength(wall) - (joined(wall.a) ? wall.thickness / 2 : 0) - (joined(wall.b) ? wall.thickness / 2 : 0);
}

function Chip({ at, children, tone = "measure" }: { at: [number, number, number]; children: React.ReactNode; tone?: string }) {
  return (
    <Html center position={at} zIndexRange={[25, 0]} style={{ pointerEvents: "none" }}>
      <span className={`scene-chip scene-chip--${tone}`}>{children}</span>
    </Html>
  );
}

/**
 * Automatic dimensions: inside length of every wall (2D) or the selected wall (3D), and the gaps
 * from the selected item to the nearest walls.
 */
export function Labels({ plan, flat }: { plan: Plan; flat: boolean }) {
  const selection = useEditor((s) => s.selection);
  const bounds = planBounds(plan);
  const planCentre = bounds ? { x: (bounds.min.x + bounds.max.x) / 2, y: (bounds.min.y + bounds.max.y) / 2 } : { x: 0, y: 0 };
  const roomCentres = wallRoomCentres(plan);

  const walls = plan.walls.filter((w) => flat || (selection?.kind === "wall" && selection.id === w.id));
  const selectedItem = selection?.kind === "furniture" ? plan.furniture.find((f) => f.id === selection.id) : undefined;

  // The two nearest walls in different directions (e.g. back and side), within 3 m.
  const clearances = selectedItem
    ? wallClearances(plan, selectedItem)
        .filter((c) => c.gap > 0.5 && c.gap < 300)
        .reduce<ReturnType<typeof wallClearances>>((picked, c) => {
          if (picked.length < 2 && picked.every((p) => Math.abs(dot(p.normal, c.normal)) < 0.9)) picked.push(c);
          return picked;
        }, [])
    : [];

  return (
    <group>
      {walls.map((wall) => {
        const u = wallDirection(wall);
        const mid = add(wall.a, scale(u, wallLength(wall) / 2));
        let n = perpLeft(u);
        if (dot(sub(roomCentres.get(wall.id) ?? planCentre, mid), n) < 0) n = scale(n, -1);
        const at = add(mid, scale(n, wall.thickness / 2 + 22));
        return (
          <Chip key={wall.id} at={toWorld(at, flat ? wall.height + 5 : wall.height + 15)}>
            {Math.round(innerLength(plan, wall))} cm
          </Chip>
        );
      })}
      {selectedItem &&
        clearances.map((c) => {
          const y = flat ? selectedItem.elevation + selectedItem.dims.h + 2 : 3;
          return (
            <group key={c.wallId}>
              <Line points={[toWorld(c.from, y), toWorld(c.to, y)]} color="#174D59" lineWidth={1.5} dashed dashSize={0.04} gapSize={0.03} />
              <Chip at={toWorld(add(c.from, scale(sub(c.to, c.from), 0.5)), y + 2)} tone="gap">
                {Math.round(c.gap)} cm
              </Chip>
            </group>
          );
        })}
    </group>
  );
}
