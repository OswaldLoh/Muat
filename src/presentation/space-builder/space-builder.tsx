"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { rectangularRoom } from "@/domain/plan/room-templates";
import { api, ApiError } from "../editor/api";
import { newId } from "../editor/ids";
import { Icon } from "../ui/icon";
import { Brand } from "../ui/primitives";
import {
  NewRoomDialog,
  QuickAddRoom,
  ROOM_TYPES,
  elevationLabel,
  roomArea,
  type NewRoom,
  type PlanRoom,
} from "./room-forms";

type DragState = { id: number; startX: number; startY: number; roomX: number; roomY: number } | null;

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 1.5;
const ZOOM_STEP = 0.1;
/** Distance in canvas px within which a dragged room snaps to a neighbour's wall. */
const SNAP_EDGE = 28;
const SNAP_ALIGN = 18;
const GRID = 10;
const STORAGE_KEY = "muat.space-builder.v1";

type SavedLayout = { rooms: PlanRoom[]; elevations: number[] };

function loadLayout(): SavedLayout | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as SavedLayout) : null;
    return parsed && Array.isArray(parsed.rooms) && Array.isArray(parsed.elevations) && parsed.elevations.length ? parsed : null;
  } catch {
    return null;
  }
}

/** 1 px on the canvas = 2 cm, with a minimum size so labels stay legible. */
function roomPixels(room: Pick<PlanRoom, "width" | "depth">) {
  return { width: Math.max(110, room.width / 2), height: Math.max(90, room.depth / 2) };
}

function snapRoom(moving: PlanRoom, others: PlanRoom[]) {
  const size = roomPixels(moving);
  let x = Math.round(moving.x / GRID) * GRID;
  let y = Math.round(moving.y / GRID) * GRID;
  for (const room of others) {
    const other = roomPixels(room);
    if (Math.abs(x + size.width - room.x) < SNAP_EDGE) x = room.x - size.width;
    if (Math.abs(x - (room.x + other.width)) < SNAP_EDGE) x = room.x + other.width;
    if (Math.abs(y + size.height - room.y) < SNAP_EDGE) y = room.y - size.height;
    if (Math.abs(y - (room.y + other.height)) < SNAP_EDGE) y = room.y + other.height;
    if (Math.abs(y - room.y) < SNAP_ALIGN) y = room.y;
    if (Math.abs(x - room.x) < SNAP_ALIGN) x = room.x;
  }
  return { x: Math.max(0, x), y: Math.max(0, y) };
}

function clampZoom(value: number) {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(value * 10) / 10));
}

export function SpaceBuilder() {
  const router = useRouter();
  const canvasRef = useRef<HTMLElement>(null);
  // Rendered client-only (see space-builder-client.tsx), so the saved layout can seed state directly.
  const [saved] = useState(loadLayout);
  const [rooms, setRooms] = useState<PlanRoom[]>(saved?.rooms ?? []);
  const [elevations, setElevations] = useState(saved?.elevations ?? [0]);
  const [activeElevation, setActiveElevation] = useState(0);
  const [showAdd, setShowAdd] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [drag, setDrag] = useState<DragState>(null);
  // Same two tools as the editors: Select (default) only selects; Select and drag also moves rooms.
  const [tool, setTool] = useState<"pointer" | "drag">("pointer");
  const [snapOn, setSnapOn] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [opening, setOpening] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const activeRooms = rooms.filter((room) => room.elevation === activeElevation);
  const selectedRoom = rooms.find((room) => room.id === selected);

  // The layout is kept on this device (the room editor saves each room to the server).
  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ rooms, elevations }));
  }, [rooms, elevations]);

  /** Opens a room in the room editor, creating its project with the exact room shell the first time. */
  const openRoom = async (room: PlanRoom) => {
    setOpening(room.id);
    setError(null);
    try {
      if (room.projectId) {
        try {
          await api.getProject(room.projectId);
          router.push(`/planner/${room.projectId}`);
          return;
        } catch (e) {
          if (!(e instanceof ApiError && e.status === 404)) throw e;
        }
      }
      const project = await api.createProject(room.name.trim() || room.type);
      const plan = rectangularRoom(
        { width: Math.max(100, room.width), depth: Math.max(100, room.depth), height: Math.max(180, room.height), withDoor: true },
        newId,
      );
      await api.saveProject(project.id, project.name, plan);
      updateRoom(room.id, { projectId: project.id });
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ rooms: rooms.map((r) => (r.id === room.id ? { ...r, projectId: project.id } : r)), elevations }),
      );
      router.push(`/planner/${project.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't open this room");
      setOpening(null);
    }
  };

  const changeZoom = (amount: number) => setZoom((current) => clampZoom(current + amount));

  // Ctrl/Cmd + wheel zooms the canvas. React's onWheel is passive, so preventDefault needs a native listener.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      setZoom((current) => clampZoom(current + (event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP)));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  // "R" opens the add-room dialog, V picks Select and G Select and drag, when focus is not in a field.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const key = event.key.toLowerCase();
      if (!["r", "v", "g"].includes(key) || event.metaKey || event.ctrlKey || event.altKey) return;
      if (target.closest("input, select, textarea, [contenteditable], [role=dialog]")) return;
      event.preventDefault();
      if (key === "r") setShowAdd(true);
      else setTool(key === "v" ? "pointer" : "drag");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const updateRoom = (id: number, patch: Partial<PlanRoom>) =>
    setRooms((current) => current.map((room) => (room.id === id ? { ...room, ...patch } : room)));

  const updateDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    updateRoom(drag.id, {
      x: Math.max(10, drag.roomX + (event.clientX - drag.startX) / zoom),
      y: Math.max(10, drag.roomY + (event.clientY - drag.startY) / zoom),
    });
  };

  const finishDrag = () => {
    if (!drag) return;
    if (snapOn) {
      setRooms((current) => {
        const moving = current.find((room) => room.id === drag.id);
        if (!moving) return current;
        const others = current.filter((room) => room.id !== moving.id && room.elevation === moving.elevation);
        const snapped = snapRoom(moving, others);
        return current.map((room) => (room.id === moving.id ? { ...room, ...snapped } : room));
      });
    }
    setDrag(null);
  };

  const createRoom = (room: NewRoom) => {
    const previous = rooms.filter((item) => item.elevation === activeElevation).at(-1);
    const next: PlanRoom = {
      ...room,
      id: Date.now(),
      x: previous ? previous.x + roomPixels(previous).width : 180,
      y: previous ? previous.y : 160,
    };
    setRooms((current) => [...current, next]);
    setSelected(next.id);
    setShowAdd(false);
  };

  const deleteRoom = (id: number) => {
    setRooms((current) => current.filter((room) => room.id !== id));
    setSelected(null);
  };

  const selectElevation = (level: number) => {
    setActiveElevation(level);
    setSelected(null);
  };

  const addElevation = () => {
    const next = Math.max(...elevations) + 1;
    setElevations((current) => [...current, next]);
    selectElevation(next);
  };

  return (
    <main className="space-builder">
      <header className="builder-topbar">
        <Brand href="/app" />
        <div className="builder-title">
          <Link href="/app">
            <Icon name="chevron" size={16} />
            Home
          </Link>
          <span />
          <div>
            <b>My home</b>
            <small>Layout saved on this device</small>
          </div>
        </div>
        <div className="builder-view">
          <button className="active" type="button">
            2D plan
          </button>
          <button
            type="button"
            disabled={!activeRooms.length || opening !== null}
            title={activeRooms.length ? "Open the selected room in 3D" : "Add a room first"}
            onClick={() => {
              const room = selectedRoom ?? activeRooms[0];
              if (room) void openRoom(room);
            }}
          >
            3D preview
          </button>
        </div>
        <div className="builder-actions">
          <Link className="builder-actions__home" href="/app">
            My rooms
          </Link>
        </div>
      </header>
      <div className="builder-layout">
        <aside className="builder-left">
          <div className="builder-left__title">
            <span className="eyebrow">Building structure</span>
            <button type="button" aria-label="Structure options">
              •••
            </button>
          </div>
          <div className="elevation-list">
            {elevations.map((level) => (
              <button
                className={activeElevation === level ? "active" : ""}
                type="button"
                key={level}
                onClick={() => selectElevation(level)}
              >
                <span>{String(level + 1).padStart(2, "0")}</span>
                <div>
                  <b>{elevationLabel(level)}</b>
                  <small>
                    {rooms.filter((room) => room.elevation === level).length} rooms · {level * 300} cm elevation
                  </small>
                </div>
                <Icon name="chevron" size={14} />
              </button>
            ))}
            <button className="add-elevation" type="button" onClick={addElevation}>
              <span>+</span>
              <div>
                <b>Add elevation</b>
                <small>Create another storey</small>
              </div>
            </button>
          </div>
          <div className="builder-room-list">
            <div>
              <span className="eyebrow">Rooms on this elevation</span>
              <b>{activeRooms.length}</b>
            </div>
            {activeRooms.map((room, index) => (
              <button
                className={selected === room.id ? "active" : ""}
                type="button"
                key={room.id}
                onClick={() => setSelected(room.id)}
              >
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <b>{room.name}</b>
                  <small>
                    {room.width} × {room.depth} cm
                  </small>
                </div>
              </button>
            ))}
            {!activeRooms.length && <p>No rooms yet. Add your first room to begin this floor.</p>}
          </div>
          <button className="builder-add-room" type="button" onClick={() => setShowAdd(true)}>
            <span>+</span>Add room
          </button>
        </aside>

        <section
          ref={canvasRef}
          className="plan-canvas"
          style={{ "--canvas-zoom": zoom } as CSSProperties}
          onPointerDown={(event) => {
            const target = event.target as HTMLElement;
            if (!target.closest("button, input, select, a, .plan-room")) setSelected(null);
          }}
        >
          <div className="plan-canvas__tools">
            <button
              type="button"
              className={tool === "pointer" ? "active" : ""}
              aria-pressed={tool === "pointer"}
              aria-label="Select"
              title="Select — click a room to edit it, nothing moves (V)"
              onClick={() => setTool("pointer")}
            >
              <Icon name="cursor" size={16} />
            </button>
            <button
              type="button"
              className={tool === "drag" ? "active" : ""}
              aria-pressed={tool === "drag"}
              aria-label="Select and drag"
              title="Select and drag — drag rooms to move them (G)"
              onClick={() => setTool("drag")}
            >
              <Icon name="hand" size={16} />
            </button>
            <span />
            <button type="button" onClick={() => changeZoom(-ZOOM_STEP)} disabled={zoom <= ZOOM_MIN} aria-label="Zoom out">
              −
            </button>
            <button className="zoom-value" type="button" onClick={() => setZoom(1)} title="Reset zoom to 100%">
              {Math.round(zoom * 100)}%
            </button>
            <button type="button" onClick={() => changeZoom(ZOOM_STEP)} disabled={zoom >= ZOOM_MAX} aria-label="Zoom in">
              +
            </button>
            <span />
            <button className={snapOn ? "active" : ""} type="button" aria-pressed={snapOn} onClick={() => setSnapOn(!snapOn)}>
              <Icon name="move" size={15} />
              Snap {snapOn ? "on" : "off"}
            </button>
          </div>
          <div className="canvas-rulers canvas-rulers--top">
            <span>0</span>
            <span>1 m</span>
            <span>2 m</span>
            <span>3 m</span>
            <span>4 m</span>
            <span>5 m</span>
          </div>
          <div className="canvas-rulers canvas-rulers--left">
            <span>0</span>
            <span>1 m</span>
            <span>2 m</span>
            <span>3 m</span>
            <span>4 m</span>
          </div>
          {!activeRooms.length ? (
            <div className="blank-canvas">
              <div className="blank-canvas__mark">
                <span />
                <i />
              </div>
              <span className="eyebrow">{elevationLabel(activeElevation).toUpperCase()}</span>
              <h1>
                A blank canvas
                <br />
                for your space.
              </h1>
              <p>
                Add your first room with exact dimensions. With Select and drag (G), rooms can be dragged and will snap
                to adjoining walls.
              </p>
              <button type="button" onClick={() => setShowAdd(true)}>
                + Add your first room
              </button>
              <small>
                <kbd>R</kbd> Add room <kbd>G</kbd> Drag rooms <kbd>⌘ / Ctrl + wheel</kbd> Zoom
              </small>
            </div>
          ) : (
            <div className="room-plan-stage">
              {activeRooms.map((room) => {
                const size = roomPixels(room);
                return (
                  <button
                    className={`plan-room ${selected === room.id ? "plan-room--selected" : ""}`}
                    type="button"
                    key={room.id}
                    aria-label={`${room.name}, ${room.width} by ${room.depth} cm`}
                    aria-pressed={selected === room.id}
                    style={{ left: room.x, top: room.y, width: size.width, height: size.height }}
                    onClick={() => setSelected(room.id)}
                    onPointerDown={(event) => {
                      setSelected(room.id);
                      if (tool !== "drag") return;
                      event.currentTarget.setPointerCapture(event.pointerId);
                      setDrag({ id: room.id, startX: event.clientX, startY: event.clientY, roomX: room.x, roomY: room.y });
                    }}
                    onPointerMove={updateDrag}
                    onPointerUp={finishDrag}
                    onPointerCancel={finishDrag}
                  >
                    <span className="plan-room__width">{room.width} cm</span>
                    <span className="plan-room__depth">{room.depth} cm</span>
                    <div>
                      <b>{room.name}</b>
                      <small>
                        {room.type} · {roomArea(room)} m²
                      </small>
                    </div>
                    <i className="room-door-symbol" />
                    {selected === room.id && (
                      <span className="plan-room__move">
                        <Icon name="move" size={14} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          {activeRooms.length > 0 && (
            <button className="stage-add-room" type="button" onClick={() => setShowAdd(true)}>
              + Add another room
            </button>
          )}
          <div className="builder-scale">
            <span />
            <b>1 metre</b>
          </div>
        </section>

        <aside className="builder-right">
          {selectedRoom ? (
            <>
              <div className="builder-right__head">
                <div>
                  <span className="eyebrow">Selected room</span>
                  <h2>{selectedRoom.name}</h2>
                </div>
                <button type="button" aria-label="Room options">
                  •••
                </button>
              </div>
              <div className="builder-property">
                <b>Room details</b>
                <label>
                  <span>Name</span>
                  <input
                    value={selectedRoom.name}
                    onChange={(event) => updateRoom(selectedRoom.id, { name: event.target.value })}
                  />
                </label>
                <label>
                  <span>Room type</span>
                  <select
                    value={selectedRoom.type}
                    onChange={(event) => updateRoom(selectedRoom.id, { type: event.target.value })}
                  >
                    {ROOM_TYPES.map((type) => (
                      <option key={type}>{type}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="builder-property">
                <b>Dimensions</b>
                <div className="builder-dimensions">
                  <label>
                    <span>Width · cm</span>
                    <input
                      type="number"
                      min="100"
                      value={selectedRoom.width}
                      onChange={(event) => updateRoom(selectedRoom.id, { width: Number(event.target.value) })}
                    />
                  </label>
                  <label>
                    <span>Depth · cm</span>
                    <input
                      type="number"
                      min="100"
                      value={selectedRoom.depth}
                      onChange={(event) => updateRoom(selectedRoom.id, { depth: Number(event.target.value) })}
                    />
                  </label>
                </div>
                <label>
                  <span>Ceiling height · cm</span>
                  <input
                    type="number"
                    min="180"
                    value={selectedRoom.height}
                    onChange={(event) => updateRoom(selectedRoom.id, { height: Number(event.target.value) })}
                  />
                </label>
              </div>
              <div className="builder-property">
                <b>Doors, windows and furniture</b>
                <p className="builder-note">
                  Continue in 3D to add doors and windows, place furniture from photos and run the fit check. The room opens
                  with these exact inside measurements and an 80 cm door.
                </p>
                {error && <p className="form-error">{error}</p>}
              </div>
              <div className="builder-right__footer">
                <button className="app-button app-button--danger" type="button" onClick={() => deleteRoom(selectedRoom.id)}>
                  Delete room
                </button>
                <button
                  className="app-button app-button--primary"
                  type="button"
                  disabled={opening !== null}
                  onClick={() => openRoom(selectedRoom)}
                >
                  {opening === selectedRoom.id ? "Opening…" : selectedRoom.projectId ? "Open in 3D" : "Continue in 3D"}{" "}
                  <Icon name="arrow" size={16} />
                </button>
              </div>
            </>
          ) : (
            <QuickAddRoom key={activeElevation} elevation={activeElevation} onCreate={createRoom} />
          )}
        </aside>
      </div>
      {showAdd && <NewRoomDialog elevation={activeElevation} onClose={() => setShowAdd(false)} onCreate={createRoom} />}
    </main>
  );
}
