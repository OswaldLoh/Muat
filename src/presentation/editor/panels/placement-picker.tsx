"use client";

import type { MountKind, Placement } from "@/domain/plan/plan";
import { MOUNT_KINDS, MOUNT_PRESETS } from "@/domain/plan/wall-mount";

/** Ground or wall, plus what kind of wall item it is (which sets its usual hanging height). */
export function PlacementPicker({
  placement,
  kind,
  disabled,
  onChange,
}: {
  placement: Placement;
  kind: MountKind;
  disabled?: boolean;
  onChange: (placement: Placement, kind: MountKind) => void;
}) {
  return (
    <div className="placement-picker">
      <span>Where does it go?</span>
      <div className="placement-picker__toggle" role="group" aria-label="Placement">
        <button type="button" aria-pressed={placement === "floor"} disabled={disabled} onClick={() => onChange("floor", kind)}>
          On the ground
        </button>
        <button type="button" aria-pressed={placement === "wall"} disabled={disabled} onClick={() => onChange("wall", kind)}>
          On the wall
        </button>
      </div>
      {placement === "wall" ? (
        <label>
          <small>Kind of wall item</small>
          <select value={kind} disabled={disabled} onChange={(e) => onChange("wall", e.target.value as MountKind)}>
            {MOUNT_KINDS.map((k) => (
              <option key={k} value={k}>
                {MOUNT_PRESETS[k].label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <small className="placement-picker__hint">
        {placement === "wall"
          ? "It sticks to the nearest wall at the usual height for its kind. You can change the height afterwards."
          : "Sofas, chairs, tables and anything that stands on the floor."}
      </small>
    </div>
  );
}
