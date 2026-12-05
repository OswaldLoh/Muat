"use client";

import type { FitIssue, FitRule } from "@/domain/fit-check/fit-check";
import { useT } from "../../i18n/provider";
import { Icon } from "../../ui/icon";
import { Status } from "../../ui/primitives";
import { editorStore, useFit, usePlan } from "../store";

const ruleKey = (rule: FitRule) => `fit.rule.${rule}` as const;

/** Live fit check: deterministic geometry from the domain, recomputed on every plan change. */
export function FitPanel() {
  const t = useT();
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
        <EmptyNote title={t("fit.noRoom.title")} text={t("fit.noRoom.body")} />
      </div>
    );
  }
  if (plan.furniture.length === 0) {
    return (
      <div className="fit-panel">
        <EmptyNote title={t("fit.nothing.title")} text={t("fit.nothing.body")} />
      </div>
    );
  }

  return (
    <div className="fit-panel">
      <div className={`fit-summary fit-summary--${report.status}`} aria-live="polite">
        <span aria-hidden="true">{report.status === "fits" ? "✓" : report.status === "tight" ? "!" : "×"}</span>
        <div>
          <b>
            {report.status === "fits" ? t("fit.ok") : t(report.issues.length === 1 ? "fit.issues.one" : "fit.issues.many", { n: report.issues.length })}
          </b>
          <p>
            {failCount > 0 ? t("fit.fail", { n: failCount }) : ""}{t("fit.checked")}
          </p>
        </div>
      </div>
      {report.issues.map((issue, i) => (
        <article key={`${issue.rule}-${issue.furnitureIds.join("-")}-${i}`}>
          <Status type={issue.severity === "doesnt-fit" ? "fail" : "tight"}>
            {issue.severity === "doesnt-fit" ? t("fit.badge.fail") : t("fit.badge.tight")}
          </Status>
          <h3>{t(ruleKey(issue.rule))}</h3>
          <p>{issue.message}</p>
          <button type="button" onClick={() => show(issue)}>
            {t("fit.show")} <Icon name="arrow" size={14} />
          </button>
        </article>
      ))}
      {clear.length > 0 && (
        <div className="fit-clear">
          <span className="eyebrow">{t("fit.clear")}</span>
          {clear.map((f) => (
            <button
              type="button"
              key={f.id}
              onClick={() => {
                editorStore.getState().select({ kind: "furniture", id: f.id });
                editorStore.getState().focusOn(f.position);
              }}
            >
              <Status type="fits">{t("fit.badge.fits")}</Status>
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
