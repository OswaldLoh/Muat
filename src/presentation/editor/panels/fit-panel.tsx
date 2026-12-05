"use client";

import type { FitIssue, FitRule } from "@/domain/fit-check/fit-check";
import { Icon } from "../../ui/icon";
import { Status } from "../../ui/primitives";
import { editorStore, useFit, usePlan } from "../store";

const ruleTitle: Record<FitRule, string> = {
  overlap: "Items overlap",
  wall: "Goes through a wall",
  "door-swing": "Blocks a door",
  doorway: "Won't fit through the door",
  walkway: "Tight walkway",
  mount: "Covers a door or window",
};

/** Live fit check: deterministic geometry from the domain, recomputed on every plan change. */
export function FitPanel() {
  const plan = usePlan();
  const report = useFit();
  const flagged = new Set(report.issues.flatMap((i) => i.furnitureIds));
  const clear = plan.furniture.filter((f) => !flagged.has(f.id));
  const failCount = report.issues.filter((i) => i.severity === "doesnt-fit").length;

  const show = (issue: FitIssue) => {
    const store = editorStore.getState();
    if (issue.furnitureIds[0]) store.select({ kind: "furniture", id: issue.furnitureIds[0] });
    store.focusOn(issue.location);
  };

  if (plan.walls.length === 0) {
    return (
      <div className="fit-panel">
        <EmptyNote title="No room yet" text="Draw the room or add one with exact dimensions, then add furniture to check the fit." />
      </div>
    );
  }
  if (plan.furniture.length === 0) {
    return (
      <div className="fit-panel">
        <EmptyNote title="Nothing to check yet" text="Add furniture and we'll check walls, doors, the doorway and walkways." />
      </div>
    );
  }

  return (
    <div className="fit-panel">
      <div className={`fit-summary fit-summary--${report.status}`} aria-live="polite">
        <span aria-hidden="true">{report.status === "fits" ? "✓" : report.status === "tight" ? "!" : "×"}</span>
        <div>
          <b>
            {report.status === "fits"
              ? "Everything fits"
              : `${report.issues.length} ${report.issues.length === 1 ? "issue" : "issues"} found`}
          </b>
          <p>
            {failCount > 0 ? `${failCount} won't fit as placed. ` : ""}We checked walls, overlaps, door swings, the doorway and 60 cm walkways.
          </p>
        </div>
      </div>
      {report.issues.map((issue, i) => (
        <article key={`${issue.rule}-${issue.furnitureIds.join("-")}-${i}`}>
          <Status type={issue.severity === "doesnt-fit" ? "fail" : "tight"}>
            {issue.severity === "doesnt-fit" ? "Doesn't fit" : "Tight"}
          </Status>
          <h3>{ruleTitle[issue.rule]}</h3>
          <p>{issue.message}</p>
          <button type="button" onClick={() => show(issue)}>
            Show in room <Icon name="arrow" size={14} />
          </button>
        </article>
      ))}
      {clear.length > 0 && (
        <div className="fit-clear">
          <span className="eyebrow">Fits as placed</span>
          {clear.map((f) => (
            <button
              type="button"
              key={f.id}
              onClick={() => {
                editorStore.getState().select({ kind: "furniture", id: f.id });
                editorStore.getState().focusOn(f.position);
              }}
            >
              <Status type="fits">Fits</Status>
              <span>{f.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyNote({ title, text }: { title: string; text: string }) {
  return (
    <div className="fit-empty">
      <Icon name="check" size={22} />
      <b>{title}</b>
      <p>{text}</p>
    </div>
  );
}
