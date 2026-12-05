"use client";

import { useState, type FormEvent } from "react";
import { useT } from "../i18n/provider";
import type { Translate } from "../i18n/translate";
import { Icon } from "../ui/icon";

export type PlanRoom = {
  id: number;
  name: string;
  type: string;
  /** Centimetres. */
  width: number;
  depth: number;
  height: number;
  /** Canvas pixels at 100% zoom. */
  x: number;
  y: number;
  elevation: number;
  /** The room-editor project opened from this room, once "Continue in 3D" has been used. */
  projectId?: string;
};

export type NewRoom = Omit<PlanRoom, "id" | "x" | "y" | "projectId">;

export const ROOM_TYPES = [
  "Living room",
  "Bedroom",
  "Dining room",
  "Study",
  "Kitchen",
  "Bathroom",
  "Hallway",
  "Other",
] as const;

export function elevationLabel(level: number, t: Translate) {
  return level === 0 ? t("sb.floor.ground") : t("sb.floor.level", { n: level });
}

/** Room types are stored in English; only the label shown is translated. */
export function roomTypeLabel(type: string, t: Translate) {
  const key = `sb.type.${type}`;
  return (ROOM_TYPES as readonly string[]).includes(type) ? t(key as Parameters<Translate>[0]) : type;
}

export function roomArea(room: Pick<PlanRoom, "width" | "depth">) {
  return ((room.width * room.depth) / 10000).toFixed(1);
}

/** Shared state and submit handling for both new-room forms. */
function useNewRoomForm(elevation: number, onCreate: (room: NewRoom) => void) {
  const [name, setName] = useState("Living room");
  const [type, setType] = useState<string>("Living room");
  const [width, setWidth] = useState(420);
  const [depth, setDepth] = useState(340);
  const [height, setHeight] = useState(270);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    onCreate({ name: name.trim() || type, type, width, depth, height, elevation });
  };

  return { name, setName, type, setType, width, setWidth, depth, setDepth, height, setHeight, onSubmit };
}

function RoomTypeSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const t = useT();
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      {ROOM_TYPES.map((type) => (
        <option key={type} value={type}>
          {roomTypeLabel(type, t)}
        </option>
      ))}
    </select>
  );
}

export function NewRoomDialog({
  elevation,
  onClose,
  onCreate,
}: {
  elevation: number;
  onClose: () => void;
  onCreate: (room: NewRoom) => void;
}) {
  const t = useT();
  const form = useNewRoomForm(elevation, onCreate);

  return (
    <div
      className="room-dialog-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t("sb.dialog.aria")}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
    >
      <form className="room-dialog" onSubmit={form.onSubmit}>
        <div className="room-dialog__head">
          <div>
            <span className="eyebrow">{t("sb.dialog.eyebrow")}</span>
            <h2>{t("sb.dialog.title")}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t("sb.close")}>
            <Icon name="x" />
          </button>
        </div>
        <div className="room-dialog__body">
          <label>
            <span>{t("sb.name")}</span>
            <input value={form.name} onChange={(event) => form.setName(event.target.value)} autoFocus />
          </label>
          <label>
            <span>{t("sb.type")}</span>
            <RoomTypeSelect value={form.type} onChange={form.setType} />
          </label>
          <div className="room-size-fields">
            <label>
              <span>{t("sb.width")}</span>
              <div>
                <input
                  type="number"
                  min="100"
                  value={form.width}
                  onChange={(event) => form.setWidth(Number(event.target.value))}
                />
                <b>cm</b>
              </div>
            </label>
            <b>×</b>
            <label>
              <span>{t("sb.depth")}</span>
              <div>
                <input
                  type="number"
                  min="100"
                  value={form.depth}
                  onChange={(event) => form.setDepth(Number(event.target.value))}
                />
                <b>cm</b>
              </div>
            </label>
          </div>
          <label>
            <span>{t("sb.height")}</span>
            <div className="room-field-unit">
              <input
                type="number"
                min="180"
                value={form.height}
                onChange={(event) => form.setHeight(Number(event.target.value))}
              />
              <b>cm</b>
            </div>
          </label>
          <div className="room-dialog__preview">
            <div style={{ aspectRatio: `${form.width || 1} / ${form.depth || 1}` }}>
              <span>{form.width} cm</span>
              <i>{form.depth} cm</i>
              <b>{form.name || t("sb.roomFallback")}</b>
            </div>
            <p>{t("sb.dialog.note", { floor: elevationLabel(elevation, t) })}</p>
          </div>
        </div>
        <div className="room-dialog__actions">
          <button type="button" onClick={onClose}>
            {t("sb.cancel")}
          </button>
          <button type="submit">
            {t("sb.dialog.submit")} <Icon name="arrow" />
          </button>
        </div>
      </form>
    </div>
  );
}

/** Shown in the properties panel when nothing is selected, so the panel is never a dead end. */
export function QuickAddRoom({ elevation, onCreate }: { elevation: number; onCreate: (room: NewRoom) => void }) {
  const t = useT();
  const form = useNewRoomForm(elevation, onCreate);

  return (
    <form className="quick-room-form" onSubmit={form.onSubmit}>
      <div className="quick-room-form__head">
        <div className="quick-room-form__icon">+</div>
        <span className="eyebrow">{t("sb.quick.eyebrow")}</span>
        <h2>{t("sb.quick.title")}</h2>
        <p>{t("sb.quick.body")}</p>
      </div>
      <div className="quick-room-form__fields">
        <label>
          <span>{t("sb.name")}</span>
          <input value={form.name} onChange={(event) => form.setName(event.target.value)} />
        </label>
        <label>
          <span>{t("sb.type")}</span>
          <RoomTypeSelect value={form.type} onChange={form.setType} />
        </label>
        <div className="quick-dimensions">
          <label>
            <span>{t("sb.width")}</span>
            <div>
              <input
                type="number"
                min="100"
                value={form.width}
                onChange={(event) => form.setWidth(Number(event.target.value))}
              />
              <b>cm</b>
            </div>
          </label>
          <label>
            <span>{t("sb.depth")}</span>
            <div>
              <input
                type="number"
                min="100"
                value={form.depth}
                onChange={(event) => form.setDepth(Number(event.target.value))}
              />
              <b>cm</b>
            </div>
          </label>
        </div>
        <label>
          <span>{t("sb.height")}</span>
          <div className="quick-field-unit">
            <input
              type="number"
              min="180"
              value={form.height}
              onChange={(event) => form.setHeight(Number(event.target.value))}
            />
            <b>cm</b>
          </div>
        </label>
      </div>
      <div className="quick-room-summary">
        <span>
          <Icon name="layers" size={16} />
          {elevationLabel(elevation, t)}
        </span>
        <span>{roomArea(form)} m²</span>
      </div>
      <button className="quick-room-submit" type="submit">
        {t("sb.quick.submit")} <Icon name="arrow" size={16} />
      </button>
      <div className="quick-snap-note">
        <Icon name="check" size={15} />
        {t("sb.quick.snap")}
      </div>
    </form>
  );
}
