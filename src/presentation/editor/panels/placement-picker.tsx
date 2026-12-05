"use client";

import type { MountKind, Placement } from "@/domain/plan/plan";
import { MOUNT_KINDS } from "@/domain/plan/wall-mount";
import { useT } from "../../i18n/provider";
import { mountLabel } from "../../i18n/labels";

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
  const t = useT();
  return (
    <div className="placement-picker">
      <span>{t("place.q")}</span>
      <div className="placement-picker__toggle" role="group" aria-label={t("place.aria")}>
        <button type="button" aria-pressed={placement === "floor"} disabled={disabled} onClick={() => onChange("floor", kind)}>
          {t("place.floor")}
        </button>
        <button type="button" aria-pressed={placement === "wall"} disabled={disabled} onClick={() => onChange("wall", kind)}>
          {t("place.wall")}
        </button>
      </div>
      {placement === "wall" ? (
        <label>
          <small>{t("place.kind")}</small>
          <select value={kind} disabled={disabled} onChange={(e) => onChange("wall", e.target.value as MountKind)}>
            {MOUNT_KINDS.map((k) => (
              <option key={k} value={k}>
                {mountLabel(k, t)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <small className="placement-picker__hint">
        {placement === "wall" ? t("place.hint.wall") : t("place.hint.floor")}
      </small>
    </div>
  );
}
