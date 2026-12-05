"use client";

import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { checkFit } from "@/domain/fit-check/fit-check";
import { furnitureFootprint, wallPiecePolygon, wallPolygon } from "@/domain/plan/plan-geometry";
import { addFurniture } from "@/domain/plan/plan-operations";
import type { Furniture, Plan } from "@/domain/plan/plan";
import { rectangularRoom } from "@/domain/plan/room-templates";
import { planBounds } from "@/domain/plan/snapping";
import type { Polygon } from "@/domain/geometry/polygon";
import { Lines } from "../i18n/lines";
import { useT } from "../i18n/provider";
import { Icon } from "../ui/icon";
import { Button } from "../ui/primitives";
import { Reveal } from "./reveal";

const ITEMS = [
  { id: "sofa", w: 210, d: 90 },
  { id: "wardrobe", w: 180, d: 60 },
  { id: "bed", w: 160, d: 200 },
  { id: "table", w: 100, d: 60 },
] as const;
type ItemId = (typeof ITEMS)[number]["id"];

const GRID = 5;
const snap = (v: number) => Math.round(v / GRID) * GRID;
const points = (poly: Polygon) => poly.map((p) => `${p.x},${p.y}`).join(" ");

const furniture = (id: string, name: string, w: number, d: number, x: number, y: number, rotationDeg = 0, locked = false): Furniture => ({
  id,
  name,
  dims: { w, d, h: 80 },
  position: { x, y },
  rotationDeg,
  elevation: 0,
  locked,
  modelUrl: null,
  generationJobId: null,
  sourceImageUrl: null,
  priceRM: null,
  sellerUrl: null,
});

/** The sample room: 4.8 × 3.8 m with an 80 cm door in the top wall, a TV console and an armchair already in it. */
function sampleRoom(): Plan {
  let n = 0;
  let plan = rectangularRoom({ width: 480, depth: 380, height: 270, withDoor: true, name: "Living room" }, () => `demo-${n++}`);
  plan = addFurniture(plan, furniture("console", "TV console", 160, 40, 240, 358, 0, true));
  plan = addFurniture(plan, furniture("chair", "Armchair", 80, 80, 435, 45, 0, true));
  return plan;
}

const START: Record<ItemId, { x: number; y: number }> = {
  sofa: { x: 200, y: 200 },
  wardrobe: { x: 240, y: 170 },
  bed: { x: 235, y: 178 },
  table: { x: 240, y: 200 },
};

/**
 * Interactive fit check for the landing page: the visitor drags a piece around a sample room and the
 * real fit-check engine from the planner answers "fits / tight / doesn't fit" as they move it.
 */
export function FitDemo() {
  const t = useT();
  const base = useMemo(() => sampleRoom(), []);
  const bounds = useMemo(() => planBounds(base)!, [base]);
  const [itemId, setItemId] = useState<ItemId>("sofa");
  const [pos, setPos] = useState(START.sofa);
  const [rotated, setRotated] = useState(false);
  const [touched, setTouched] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  const spec = ITEMS.find((i) => i.id === itemId)!;
  const item = furniture("you", t(`demo.item.${itemId}`), spec.w, spec.d, pos.x, pos.y, rotated ? 90 : 0);
  const plan = useMemo(() => addFurniture(base, item), [base, item]);
  const report = useMemo(() => checkFit(plan), [plan]);
  const mine = report.issues.filter((i) => i.furnitureIds.includes("you"));
  const status = mine.some((i) => i.severity === "doesnt-fit") ? "fail" : mine.length ? "tight" : "fits";
  const rules = [...new Set(mine.map((i) => i.rule))];

  const pad = 40;
  const vb = `${bounds.min.x - pad} ${bounds.min.y - pad} ${bounds.max.x - bounds.min.x + pad * 2} ${bounds.max.y - bounds.min.y + pad * 2}`;
  const move = (x: number, y: number) => setPos({ x: snap(Math.min(bounds.max.x, Math.max(bounds.min.x, x))), y: snap(Math.min(bounds.max.y, Math.max(bounds.min.y, y))) });

  const toPlan = (e: PointerEvent) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  };
  const onDown = (e: PointerEvent<SVGGElement>) => {
    const p = toPlan(e);
    if (!p) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { dx: pos.x - p.x, dy: pos.y - p.y };
    setTouched(true);
  };
  const onMove = (e: PointerEvent<SVGGElement>) => {
    const p = toPlan(e);
    if (!drag.current || !p) return;
    move(p.x + drag.current.dx, p.y + drag.current.dy);
  };
  const onUp = () => (drag.current = null);
  const onKey = (e: KeyboardEvent<SVGGElement>) => {
    const step = e.shiftKey ? 25 : 10;
    const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (delta) {
      e.preventDefault();
      setTouched(true);
      move(pos.x + delta[0], pos.y + delta[1]);
    } else if (e.key.toLowerCase() === "r") {
      setRotated((r) => !r);
    }
  };

  const choose = (id: ItemId) => {
    setItemId(id);
    setPos(START[id]);
    setRotated(false);
  };
  const reset = () => {
    setPos(START[itemId]);
    setRotated(false);
  };

  const footprint = furnitureFootprint(item);
  const color = status === "fits" ? "#245F50" : status === "tight" ? "#B7791F" : "#A01F16";
  const fill = status === "fits" ? "#dcebe5" : status === "tight" ? "#fbefd5" : "#fdeae7";

  return (
    <section className="demo ruled" id="try">
      <div className="shell demo__inner">
        <Reveal className="demo__copy">
          <span className="section-index">{t("demo.index")}</span>
          <h2>
            <Lines text={t("demo.title")} />
          </h2>
          <p>{t("demo.lead")}</p>
          <div className="demo__items" role="radiogroup" aria-label={t("demo.pick")}>
            {ITEMS.map((i) => (
              <button key={i.id} type="button" role="radio" aria-checked={itemId === i.id} onClick={() => choose(i.id)}>
                <b>{t(`demo.item.${i.id}`)}</b>
                <small>
                  {i.w} × {i.d} cm
                </small>
              </button>
            ))}
          </div>
          <div className={`demo__verdict demo__verdict--${status}`} role="status" aria-live="polite">
            <span aria-hidden="true">{status === "fits" ? "✓" : status === "tight" ? "!" : "×"}</span>
            <div>
              <b>{t(`demo.verdict.${status}`)}</b>
              <p>{rules.length ? rules.map((r) => t(`fit.rule.${r}`)).join(" · ") : t("demo.verdict.fits.body")}</p>
            </div>
          </div>
          <div className="demo__actions">
            <button type="button" className="app-button app-button--secondary" onClick={() => setRotated((r) => !r)}>
              <Icon name="reset" size={16} /> {t("demo.rotate")}
            </button>
            <button type="button" className="app-button app-button--ghost" onClick={reset}>
              {t("demo.reset")}
            </button>
          </div>
          <div className="demo__cta">
            <Button href="/signup">{t("demo.cta")}</Button>
            <small>{t("hero.note")}</small>
          </div>
        </Reveal>

        <Reveal className="demo__stage" delay={100}>
          <svg ref={svgRef} className="demo__svg" viewBox={vb} role="group" aria-label={t("demo.svg")}>
            <rect x={bounds.min.x} y={bounds.min.y} width={bounds.max.x - bounds.min.x} height={bounds.max.y - bounds.min.y} fill="#fbfaf7" />
            {plan.furniture
              .filter((f) => f.id !== "you")
              .map((f) => (
                <polygon key={f.id} points={points(furnitureFootprint(f))} fill="#e8ece9" stroke="#8a9893" strokeWidth={2} />
              ))}
            {base.walls.map((w) => (
              <polygon key={w.id} points={points(wallPolygon(w))} fill="#323836" />
            ))}
            {base.openings.map((o) => {
              const w = base.walls.find((x) => x.id === o.wallId)!;
              return <polygon key={o.id} points={points(wallPiecePolygon(w, o.offset, o.offset + o.width))} fill="#fbfaf7" />;
            })}
            {/* The area the door needs to open: keep it clear. */}
            <path d="M 35 0 L 115 0 A 80 80 0 0 1 35 80 Z" fill="rgb(36 95 80 / 7%)" stroke="#245F50" strokeWidth={1.5} strokeDasharray="5 4" />
            <g
              className="demo__piece"
              tabIndex={0}
              role="img"
              aria-label={`${t(`demo.item.${itemId}`)}, ${spec.w} × ${spec.d} cm. ${t("demo.piece.help")}`}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onKeyDown={onKey}
            >
              <polygon points={points(footprint)} fill={fill} stroke={color} strokeWidth={4} />
              <text x={pos.x} y={pos.y} textAnchor="middle" dominantBaseline="middle" fontSize={18} fill={color} fontWeight={600}>
                {rotated ? `${spec.d} × ${spec.w}` : `${spec.w} × ${spec.d}`}
              </text>
            </g>
          </svg>
          <p className="demo__hint">
            <Icon name="move" size={14} /> {touched ? t("demo.hint.after") : t("demo.hint.start")}
          </p>
          <button
            type="button"
            className="demo__skip"
            onClick={() => document.getElementById("how")?.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            {t("demo.skip")} <Icon name="chevron" size={14} />
          </button>
        </Reveal>
      </div>
    </section>
  );
}
