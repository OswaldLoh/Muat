"use client";

import { useState, type FormEvent } from "react";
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

export function elevationLabel(level: number) {
  return level === 0 ? "Ground floor" : `Level ${level}`;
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
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      {ROOM_TYPES.map((type) => (
        <option key={type}>{type}</option>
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
  const form = useNewRoomForm(elevation, onCreate);

  return (
    <div
      className="room-dialog-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Add a new room"
      onKeyDown={(event) => event.key === "Escape" && onClose()}
    >
      <form className="room-dialog" onSubmit={form.onSubmit}>
        <div className="room-dialog__head">
          <div>
            <span className="eyebrow">New space</span>
            <h2>Add a room</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close">
            <Icon name="x" />
          </button>
        </div>
        <div className="room-dialog__body">
          <label>
            <span>Room name</span>
            <input value={form.name} onChange={(event) => form.setName(event.target.value)} autoFocus />
          </label>
          <label>
            <span>Room type</span>
            <RoomTypeSelect value={form.type} onChange={form.setType} />
          </label>
          <div className="room-size-fields">
            <label>
              <span>Width</span>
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
              <span>Depth</span>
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
            <span>Ceiling height</span>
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
              <b>{form.name || "Room"}</b>
            </div>
            <p>
              This room will be added to <strong>{elevationLabel(elevation)}</strong>.
            </p>
          </div>
        </div>
        <div className="room-dialog__actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit">
            Add room to plan <Icon name="arrow" />
          </button>
        </div>
      </form>
    </div>
  );
}

/** Shown in the properties panel when nothing is selected, so the panel is never a dead end. */
export function QuickAddRoom({ elevation, onCreate }: { elevation: number; onCreate: (room: NewRoom) => void }) {
  const form = useNewRoomForm(elevation, onCreate);

  return (
    <form className="quick-room-form" onSubmit={form.onSubmit}>
      <div className="quick-room-form__head">
        <div className="quick-room-form__icon">+</div>
        <span className="eyebrow">Nothing selected</span>
        <h2>Add a new room</h2>
        <p>Set the room dimensions, then position it on the canvas. It will snap to adjoining walls automatically.</p>
      </div>
      <div className="quick-room-form__fields">
        <label>
          <span>Room name</span>
          <input value={form.name} onChange={(event) => form.setName(event.target.value)} />
        </label>
        <label>
          <span>Room type</span>
          <RoomTypeSelect value={form.type} onChange={form.setType} />
        </label>
        <div className="quick-dimensions">
          <label>
            <span>Width</span>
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
            <span>Depth</span>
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
          <span>Ceiling height</span>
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
          {elevationLabel(elevation)}
        </span>
        <span>{roomArea(form)} m²</span>
      </div>
      <button className="quick-room-submit" type="submit">
        Add room to canvas <Icon name="arrow" size={16} />
      </button>
      <div className="quick-snap-note">
        <Icon name="check" size={15} />
        Wall snapping is on by default
      </div>
    </form>
  );
}
