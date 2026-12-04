import type { Plan } from "@/domain/plan/plan";
import { furnitureFootprint, wallPiecePolygon, wallPolygon } from "@/domain/plan/plan-geometry";
import { planBounds } from "@/domain/plan/snapping";
import type { Polygon } from "@/domain/geometry/polygon";

const points = (poly: Polygon) => poly.map((p) => `${p.x},${p.y}`).join(" ");

/** Flat SVG drawing of a plan for thumbnails and the walk-mode minimap (plan cm, y down). */
export function PlanSvg({
  plan,
  pose,
  className,
  issueIds = [],
  label,
}: {
  plan: Plan;
  pose?: { x: number; y: number; yaw: number } | null;
  className?: string;
  issueIds?: readonly string[];
  label?: string;
}) {
  const b = planBounds(plan);
  if (!b) {
    return (
      <svg className={className} viewBox="0 0 100 70" role="img" aria-label={label ?? "Empty plan"}>
        <rect x="10" y="10" width="80" height="50" fill="none" stroke="#c3cfcb" strokeDasharray="4 3" />
      </svg>
    );
  }
  const pad = 30;
  const vb = `${b.min.x - pad} ${b.min.y - pad} ${b.max.x - b.min.x + pad * 2} ${b.max.y - b.min.y + pad * 2}`;
  return (
    <svg className={className} viewBox={vb} role="img" aria-label={label ?? "Floor plan"}>
      <rect x={b.min.x} y={b.min.y} width={b.max.x - b.min.x} height={b.max.y - b.min.y} fill="#fbfaf7" />
      {plan.furniture.map((f) => (
        <polygon
          key={f.id}
          points={points(furnitureFootprint(f))}
          fill={issueIds.includes(f.id) ? "#FDEAE7" : "#dfe7e4"}
          stroke={issueIds.includes(f.id) ? "#A01F16" : "#5b6b66"}
          strokeWidth={3}
        />
      ))}
      {plan.walls.map((w) => (
        <polygon key={w.id} points={points(wallPolygon(w))} fill="#323836" />
      ))}
      {plan.openings.map((o) => {
        const w = plan.walls.find((x) => x.id === o.wallId);
        if (!w) return null;
        return (
          <polygon
            key={o.id}
            points={points(wallPiecePolygon(w, o.offset, o.offset + o.width))}
            fill={o.kind === "window" ? "#9fc6d6" : "#fbfaf7"}
          />
        );
      })}
      {pose && (
        <g>
          <line
            x1={pose.x}
            y1={pose.y}
            x2={pose.x + Math.cos(pose.yaw) * 60}
            y2={pose.y + Math.sin(pose.yaw) * 60}
            stroke="#245F50"
            strokeWidth={8}
            strokeLinecap="round"
          />
          <circle cx={pose.x} cy={pose.y} r={20} fill="#245F50" stroke="#fff" strokeWidth={6} />
        </g>
      )}
    </svg>
  );
}
