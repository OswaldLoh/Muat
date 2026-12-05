"use client";

import { Grid } from "@react-three/drei";
import { Canvas, events } from "@react-three/fiber";
import { useMemo } from "react";
import type { Plan } from "@/domain/plan/plan";
import { planBounds } from "@/domain/plan/snapping";
import { fitFor, useEditor, usePlan } from "../store";
import { OrbitCamera, TopDownCamera } from "./cameras";
import { FurnitureLayer } from "./furniture";
import { InteractionLayer } from "./interaction";
import { gizmoFirst } from "./move-gizmo";
import { Labels } from "./labels";
import { RoomFloors } from "./rooms";
import { COLORS, m } from "./units";
import { WalkCamera } from "./walk";
import { Walls } from "./walls";

export type CanvasMode = "2d" | "3d" | "walk";

/** Room floor under the walls' bounds. */
function Floor({ plan, flat }: { plan: Plan; flat: boolean }) {
  const b = planBounds(plan);
  // Plans with named rooms draw one floor per room (RoomFloors) instead.
  if (!b || (plan.rooms ?? []).length > 0) return null;
  const w = m(b.max.x - b.min.x);
  const d = m(b.max.y - b.min.y);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[m(b.min.x) + w / 2, -0.004, m(b.min.y) + d / 2]}>
      <planeGeometry args={[w, d]} />
      {flat ? <meshBasicMaterial color="#fbfaf7" /> : <meshStandardMaterial color={COLORS.floor} roughness={0.95} />}
    </mesh>
  );
}

/**
 * One scene, three cameras: orthographic top-down (2D), orbit (3D) and first-person (walk).
 * The canvas keeps its drawing buffer so the share dialog can save a snapshot.
 */
export function PlanCanvas({
  mode,
  interactive,
  lockSelector = "#walk-lock",
  singleItem = false,
}: {
  mode: CanvasMode;
  interactive: boolean;
  lockSelector?: string;
  /** Furniture-only editor: the one item is editable (resize gizmo), but there's no room to draw in. */
  singleItem?: boolean;
}) {
  const plan = usePlan();
  const tool = useEditor((s) => s.tool);
  const flat = mode === "2d";
  const issues = useMemo(() => fitFor(plan).issues, [plan]);
  // Read-only (shared) views stay interactive for selecting and panning; the store refuses edits.
  const editable = interactive && mode !== "walk";
  // The single-item editor turns on the furniture layer so the resize gizmo works, but keeps the
  // wall/room drawing tools and the click-to-deselect of InteractionLayer off.
  const furnitureEditable = editable || singleItem;

  return (
    <Canvas
      className="plan-canvas-gl"
      gl={{ preserveDrawingBuffer: true, antialias: true, powerPreference: "high-performance" }}
      // Render only when something changes (camera, plan, model loaded). Walk mode moves every frame.
      frameloop={mode === "walk" ? "always" : "demand"}
      dpr={[1, 1.5]}
      // Move-arrow hits go first, so they stay grabbable through furniture and walls.
      events={(store) => ({ ...events(store), filter: gizmoFirst })}
      data-mode={mode}
    >
      <color attach="background" args={[flat ? "#f4f7f5" : mode === "walk" ? "#dfe5e2" : "#e6ebe9"]} />
      <hemisphereLight args={["#ffffff", "#c9c2b5", flat ? 1.6 : 1.1]} />
      {!flat && <directionalLight position={[4, 8, 5]} intensity={1.6} />}
      {!flat && <ambientLight intensity={0.35} />}

      {mode === "2d" && <TopDownCamera plan={plan} />}
      {mode === "3d" && <OrbitCamera plan={plan} />}
      {mode === "walk" && <WalkCamera plan={plan} lockSelector={lockSelector} />}

      {mode !== "walk" && (
        <Grid
          position={[0, -0.006, 0]}
          infiniteGrid
          cellSize={0.1}
          sectionSize={1}
          cellThickness={0.6}
          sectionThickness={1}
          cellColor={flat ? "#e1e7e4" : "#d5dcd9"}
          sectionColor={flat ? "#c3cfcb" : "#b9c4c0"}
          fadeDistance={flat ? 400 : 40}
          fadeStrength={flat ? 0 : 1.2}
        />
      )}
      <Floor plan={plan} flat={flat} />
      <RoomFloors plan={plan} flat={flat} interactive={editable} />
      <Walls plan={plan} flat={flat} interactive={editable} cutaway={mode === "3d"} />
      <FurnitureLayer plan={plan} issues={issues} interactive={furnitureEditable} flat={flat} onlyResize={singleItem} />
      {editable && <InteractionLayer key={tool} plan={plan} flat={flat} interactive={editable} />}
      {mode !== "walk" && <Labels plan={plan} flat={flat} />}
    </Canvas>
  );
}
