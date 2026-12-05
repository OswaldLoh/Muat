"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { checkFit } from "@/domain/fit-check/fit-check";
import { roomInterior } from "@/domain/plan/rooms";
import { planBounds } from "@/domain/plan/snapping";
import type { ProjectDto } from "../editor/api";
import { useT } from "../i18n/provider";
import type { Translate } from "../i18n/translate";
import { PlanSvg } from "../editor/panels/plan-svg";
import { Icon } from "../ui/icon";
import { Status } from "../ui/primitives";

export function edited(iso: string, t: Translate) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return t("card.edited.now");
  if (minutes < 60) return t("card.edited.min", { n: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t("card.edited.hour", { n: hours });
  const days = Math.round(hours / 24);
  return days === 1 ? t("card.edited.yesterday") : t("card.edited.days", { n: days });
}

export function sizeLabel(p: ProjectDto, t: Translate) {
  const rooms = p.plan.rooms ?? [];
  if (p.kind === "house") {
    const area = rooms.reduce((sum, r) => {
      const b = roomInterior(p.plan, r);
      return sum + ((b.max.x - b.min.x) * (b.max.y - b.min.y)) / 10000;
    }, 0);
    return rooms.length ? `${t(rooms.length === 1 ? "card.rooms.one" : "card.rooms.many", { n: rooms.length })} · ${area.toFixed(1)} m²` : t("card.noRooms");
  }
  const b = planBounds(p.plan);
  if (!b) return t("card.noWalls");
  const th = p.plan.walls[0]?.thickness ?? 0;
  return `${((b.max.x - b.min.x - th) / 100).toFixed(1)} × ${((b.max.y - b.min.y - th) / 100).toFixed(1)} m`;
}

function FitChip({ project }: { project: ProjectDto }) {
  const t = useT();
  if (project.plan.furniture.length === 0) return <Status type="tight">{t("card.empty")}</Status>;
  const report = checkFit(project.plan);
  if (report.status === "fits") return <Status type="fits">{t("card.fits")}</Status>;
  const n = report.issues.length;
  return <Status type={report.status === "tight" ? "tight" : "fail"}>{t(n === 1 ? "card.issue.one" : "card.issue.many", { n })}</Status>;
}

/**
 * Project card with a ⋯ menu: open, rename, duplicate, delete. Preset admin pages pass `extraActions`
 * (publish / unpublish), their own `chip` and `detail` line, and a `noun` such as "preset room".
 */
export function ProjectCard({
  project,
  onRename,
  onDuplicate,
  onDelete,
  extraActions = [],
  chip,
  detail,
  noun: nounOverride,
  deleteWarning,
}: {
  project: ProjectDto;
  onRename: (name: string) => Promise<void>;
  onDuplicate: () => Promise<void>;
  onDelete: () => Promise<void>;
  extraActions?: { label: string; onSelect: () => Promise<void> }[];
  chip?: ReactNode;
  detail?: string;
  noun?: string;
  deleteWarning?: string;
}) {
  const t = useT();
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setDialog(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("card.error"));
    } finally {
      setBusy(false);
    }
  };

  const href = `/planner/${project.id}`;
  const noun = nounOverride ?? (project.kind === "house" ? t("card.noun.house") : t("card.noun.room"));

  return (
    <div className="project-card">
      <Link href={href} className="room-card">
        <div className="room-card__preview room-card__preview--plan">
          <PlanSvg plan={project.plan} className="room-card__svg" label={t("card.planOf", { name: project.name })} />
          <small>{sizeLabel(project, t)}</small>
        </div>
        <div className="room-card__copy">
          <div>
            <h3>{project.name}</h3>
            <p>{detail ?? `${t("card.items", { n: project.plan.furniture.length })} · ${edited(project.updatedAt, t)}`}</p>
          </div>
          {chip ?? <FitChip project={project} />}
        </div>
      </Link>

      <div className="card-menu" ref={menuRef}>
        <button
          type="button"
          className="card-menu__trigger"
          aria-label={t("card.options", { name: project.name })}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
        >
          •••
        </button>
        {menuOpen && (
          <div className="card-menu__list" role="menu">
            <Link role="menuitem" href={href}>
              {t("card.open")}
            </Link>
            <button role="menuitem" type="button" onClick={() => (setMenuOpen(false), setDialog("rename"))}>
              {t("card.rename")}
            </button>
            <button
              role="menuitem"
              type="button"
              disabled={busy}
              onClick={() => {
                setMenuOpen(false);
                void run(onDuplicate);
              }}
            >
              {t("card.duplicate")}
            </button>
            {extraActions.map((action) => (
              <button
                key={action.label}
                role="menuitem"
                type="button"
                disabled={busy}
                onClick={() => {
                  setMenuOpen(false);
                  void run(action.onSelect);
                }}
              >
                {action.label}
              </button>
            ))}
            <button role="menuitem" type="button" className="card-menu__danger" onClick={() => (setMenuOpen(false), setDialog("delete"))}>
              {t("card.delete", { noun })}
            </button>
          </div>
        )}
      </div>

      {dialog === "rename" && (
        <RenameDialog
          initial={project.name}
          noun={noun}
          busy={busy}
          error={error}
          onCancel={() => setDialog(null)}
          onSave={(name) => run(() => onRename(name))}
        />
      )}
      {dialog === "delete" && (
        <div className="flow-overlay" role="dialog" aria-modal="true" aria-label={t("card.delete", { noun })} onKeyDown={(e) => e.key === "Escape" && setDialog(null)}>
          <div className="confirm-panel">
            <span className="eyebrow">{t("card.delete", { noun })}</span>
            <h2>{t("card.delete.title", { name: project.name })}</h2>
            <p>{deleteWarning ?? t("card.delete.body", { noun })}</p>
            {error && <p className="form-error">{error}</p>}
            <div className="confirm-panel__actions">
              <button className="app-button app-button--secondary" type="button" onClick={() => setDialog(null)} autoFocus>
                {t("card.cancel")}
              </button>
              <button className="app-button app-button--danger" type="button" disabled={busy} onClick={() => run(onDelete)}>
                {busy ? t("card.deleting") : t("card.delete", { noun })}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RenameDialog({
  initial,
  noun,
  busy,
  error,
  onCancel,
  onSave,
}: {
  initial: string;
  noun: string;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onSave: (name: string) => void;
}) {
  const t = useT();
  const [name, setName] = useState(initial);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) onSave(name.trim());
  };
  return (
    <div className="flow-overlay" role="dialog" aria-modal="true" aria-label={t("card.rename.eyebrow", { noun })} onKeyDown={(e) => e.key === "Escape" && onCancel()}>
      <form className="confirm-panel" onSubmit={submit}>
        <span className="eyebrow">{t("card.rename.eyebrow", { noun })}</span>
        <h2>{t("card.rename.title")}</h2>
        <label className="confirm-panel__field">
          <span>{t("card.rename.field")}</span>
          <input value={name} maxLength={120} autoFocus onChange={(e) => setName(e.target.value)} />
        </label>
        {error && <p className="form-error">{error}</p>}
        <div className="confirm-panel__actions">
          <button className="app-button app-button--secondary" type="button" onClick={onCancel}>
            {t("card.cancel")}
          </button>
          <button className="app-button app-button--primary" type="submit" disabled={busy || !name.trim()}>
            {busy ? t("card.saving") : t("card.save")} <Icon name="arrow" size={16} />
          </button>
        </div>
      </form>
    </div>
  );
}
