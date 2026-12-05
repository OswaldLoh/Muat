"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { checkFit } from "@/domain/fit-check/fit-check";
import { roomInterior } from "@/domain/plan/rooms";
import { planBounds } from "@/domain/plan/snapping";
import type { ProjectDto } from "../editor/api";
import { PlanSvg } from "../editor/panels/plan-svg";
import { Icon } from "../ui/icon";
import { Status } from "../ui/primitives";

export function edited(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "Edited just now";
  if (minutes < 60) return `Edited ${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Edited ${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "Edited yesterday" : `Edited ${days} days ago`;
}

export function sizeLabel(p: ProjectDto) {
  const rooms = p.plan.rooms ?? [];
  if (p.kind === "house") {
    const area = rooms.reduce((sum, r) => {
      const b = roomInterior(p.plan, r);
      return sum + ((b.max.x - b.min.x) * (b.max.y - b.min.y)) / 10000;
    }, 0);
    return rooms.length ? `${rooms.length} ${rooms.length === 1 ? "room" : "rooms"} · ${area.toFixed(1)} m²` : "No rooms yet";
  }
  const b = planBounds(p.plan);
  if (!b) return "No walls yet";
  const t = p.plan.walls[0]?.thickness ?? 0;
  return `${((b.max.x - b.min.x - t) / 100).toFixed(1)} × ${((b.max.y - b.min.y - t) / 100).toFixed(1)} m`;
}

function FitChip({ project }: { project: ProjectDto }) {
  if (project.plan.furniture.length === 0) return <Status type="tight">Empty</Status>;
  const report = checkFit(project.plan);
  if (report.status === "fits") return <Status type="fits">Fits</Status>;
  const n = report.issues.length;
  return <Status type={report.status === "tight" ? "tight" : "fail"}>{`${n} ${n === 1 ? "issue" : "issues"}`}</Status>;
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
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const href = `/planner/${project.id}`;
  const noun = nounOverride ?? (project.kind === "house" ? "house" : "room");

  return (
    <div className="project-card">
      <Link href={href} className="room-card">
        <div className="room-card__preview room-card__preview--plan">
          <PlanSvg plan={project.plan} className="room-card__svg" label={`Plan of ${project.name}`} />
          <small>{sizeLabel(project)}</small>
        </div>
        <div className="room-card__copy">
          <div>
            <h3>{project.name}</h3>
            <p>{detail ?? `${project.plan.furniture.length} items · ${edited(project.updatedAt)}`}</p>
          </div>
          {chip ?? <FitChip project={project} />}
        </div>
      </Link>

      <div className="card-menu" ref={menuRef}>
        <button
          type="button"
          className="card-menu__trigger"
          aria-label={`Options for ${project.name}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
        >
          •••
        </button>
        {menuOpen && (
          <div className="card-menu__list" role="menu">
            <Link role="menuitem" href={href}>
              Open
            </Link>
            <button role="menuitem" type="button" onClick={() => (setMenuOpen(false), setDialog("rename"))}>
              Rename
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
              Duplicate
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
              Delete {noun}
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
        <div className="flow-overlay" role="dialog" aria-modal="true" aria-label={`Delete ${project.name}`} onKeyDown={(e) => e.key === "Escape" && setDialog(null)}>
          <div className="confirm-panel">
            <span className="eyebrow">Delete {noun}</span>
            <h2>Delete “{project.name}”?</h2>
            <p>
              {deleteWarning ??
                `This removes the ${noun}, its furniture and its share link. Anyone with the link will no longer be able to open it. This can't be undone.`}
            </p>
            {error && <p className="form-error">{error}</p>}
            <div className="confirm-panel__actions">
              <button className="app-button app-button--secondary" type="button" onClick={() => setDialog(null)} autoFocus>
                Cancel
              </button>
              <button className="app-button app-button--danger" type="button" disabled={busy} onClick={() => run(onDelete)}>
                {busy ? "Deleting…" : `Delete ${noun}`}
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
  const [name, setName] = useState(initial);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) onSave(name.trim());
  };
  return (
    <div className="flow-overlay" role="dialog" aria-modal="true" aria-label={`Rename ${noun}`} onKeyDown={(e) => e.key === "Escape" && onCancel()}>
      <form className="confirm-panel" onSubmit={submit}>
        <span className="eyebrow">Rename {noun}</span>
        <h2>New name</h2>
        <label className="confirm-panel__field">
          <span>Name</span>
          <input value={name} maxLength={120} autoFocus onChange={(e) => setName(e.target.value)} />
        </label>
        {error && <p className="form-error">{error}</p>}
        <div className="confirm-panel__actions">
          <button className="app-button app-button--secondary" type="button" onClick={onCancel}>
            Cancel
          </button>
          <button className="app-button app-button--primary" type="submit" disabled={busy || !name.trim()}>
            {busy ? "Saving…" : "Save"} <Icon name="arrow" size={16} />
          </button>
        </div>
      </form>
    </div>
  );
}
