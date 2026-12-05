"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { rectangularRoom } from "@/domain/plan/room-templates";
import { api, ApiError } from "../editor/api";
import { newId } from "../editor/ids";
import { useT } from "../i18n/provider";
import { Lines } from "../i18n/lines";
import { Icon } from "../ui/icon";
import { AppLogo } from "../ui/primitives";
import {
  NewRoomDialog,
  QuickAddRoom,
  ROOM_TYPES,
  elevationLabel,
  roomArea,
  roomTypeLabel,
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
  const t = useT();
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
      setError(e instanceof Error ? e.message : t("sb.openFailed"));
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

  // "R" opens the add-room dialog when focus is not in a field.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key.toLowerCase() !== "r" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (target.closest("input, select, textarea, [contenteditable], [role=dialog]")) return;
      event.preventDefault();
      setShowAdd(true);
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
        <AppLogo />
        <div className="builder-title">
          <Link href="/app">
            <Icon name="chevron" size={16} />
            {t("sb.home")}
          </Link>
          <span />
          <div>
            <b>{t("sb.myHome")}</b>
            <small>{t("sb.savedOnDevice")}</small>
          </div>
        </div>
        <div className="builder-view">
          <button className="active" type="button">
            {t("sb.view2d")}
          </button>
          <button
            type="button"
            disabled={!activeRooms.length || opening !== null}
            title={activeRooms.length ? t("sb.view3d.open") : t("sb.view3d.first")}
            onClick={() => {
              const room = selectedRoom ?? activeRooms[0];
              if (room) void openRoom(room);
            }}
          >
            {t("sb.view3d")}
          </button>
        </div>
        <div className="builder-actions">
          <Link className="builder-actions__home" href="/app">
            {t("sb.myRooms")}
          </Link>
        </div>
      </header>
      <div className="builder-layout">
        <aside className="builder-left">
          <div className="builder-left__title">
            <span className="eyebrow">{t("sb.structure")}</span>
            <button type="button" aria-label={t("sb.structure.aria")}>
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
                  <b>{elevationLabel(level, t)}</b>
                  <small>
                    {t("sb.elevation.info", { n: rooms.filter((room) => room.elevation === level).length, cm: level * 300 })}
                  </small>
                </div>
                <Icon name="chevron" size={14} />
              </button>
            ))}
            <button className="add-elevation" type="button" onClick={addElevation}>
              <span>+</span>
              <div>
                <b>{t("sb.elevation.add")}</b>
                <small>{t("sb.elevation.addHint")}</small>
              </div>
            </button>
          </div>
          <div className="builder-room-list">
            <div>
              <span className="eyebrow">{t("sb.rooms.here")}</span>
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
            {!activeRooms.length && <p>{t("sb.rooms.none")}</p>}
          </div>
          <button className="builder-add-room" type="button" onClick={() => setShowAdd(true)}>
            <span>+</span>{t("sb.addRoom")}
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
            <button type="button" onClick={() => changeZoom(-ZOOM_STEP)} disabled={zoom <= ZOOM_MIN} aria-label={t("sb.zoomOut")}>
              −
            </button>
            <button className="zoom-value" type="button" onClick={() => setZoom(1)} title={t("sb.zoomReset")}>
              {Math.round(zoom * 100)}%
            </button>
            <button type="button" onClick={() => changeZoom(ZOOM_STEP)} disabled={zoom >= ZOOM_MAX} aria-label={t("sb.zoomIn")}>
              +
            </button>
            <span />
            <button className={snapOn ? "active" : ""} type="button" aria-pressed={snapOn} onClick={() => setSnapOn(!snapOn)}>
              <Icon name="move" size={15} />
              {snapOn ? t("sb.snap.on") : t("sb.snap.off")}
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
              <span className="eyebrow">{elevationLabel(activeElevation, t).toUpperCase()}</span>
              <h1>
                <Lines text={t("sb.blank.title")} />
              </h1>
              <p>{t("sb.blank.body")}</p>
              <button type="button" onClick={() => setShowAdd(true)}>
                {t("sb.blank.cta")}
              </button>
              <small>
                <kbd>R</kbd> {t("sb.blank.keys.add")} <kbd>⌘ / Ctrl + wheel</kbd> {t("sb.blank.keys.zoom")}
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
                    aria-label={t("sb.room.aria", { name: room.name, w: room.width, d: room.depth })}
                    aria-pressed={selected === room.id}
                    style={{ left: room.x, top: room.y, width: size.width, height: size.height }}
                    onClick={() => setSelected(room.id)}
                    onPointerDown={(event) => {
                      event.currentTarget.setPointerCapture(event.pointerId);
                      setSelected(room.id);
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
                        {roomTypeLabel(room.type, t)} · {roomArea(room)} m²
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
              {t("sb.addAnother")}
            </button>
          )}
          <div className="builder-scale">
            <span />
            <b>{t("sb.scale")}</b>
          </div>
        </section>

        <aside className="builder-right">
          {selectedRoom ? (
            <>
              <div className="builder-right__head">
                <div>
                  <span className="eyebrow">{t("sb.selected")}</span>
                  <h2>{selectedRoom.name}</h2>
                </div>
                <button type="button" aria-label={t("sb.roomOptions")}>
                  •••
                </button>
              </div>
              <div className="builder-property">
                <b>{t("sb.details")}</b>
                <label>
                  <span>{t("sb.nameShort")}</span>
                  <input
                    value={selectedRoom.name}
                    onChange={(event) => updateRoom(selectedRoom.id, { name: event.target.value })}
                  />
                </label>
                <label>
                  <span>{t("sb.type")}</span>
                  <select
                    value={selectedRoom.type}
                    onChange={(event) => updateRoom(selectedRoom.id, { type: event.target.value })}
                  >
                    {ROOM_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {roomTypeLabel(type, t)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="builder-property">
                <b>{t("sb.dimensions")}</b>
                <div className="builder-dimensions">
                  <label>
                    <span>{t("sb.widthCm")}</span>
                    <input
                      type="number"
                      min="100"
                      value={selectedRoom.width}
                      onChange={(event) => updateRoom(selectedRoom.id, { width: Number(event.target.value) })}
                    />
                  </label>
                  <label>
                    <span>{t("sb.depthCm")}</span>
                    <input
                      type="number"
                      min="100"
                      value={selectedRoom.depth}
                      onChange={(event) => updateRoom(selectedRoom.id, { depth: Number(event.target.value) })}
                    />
                  </label>
                </div>
                <label>
                  <span>{t("sb.heightCm")}</span>
                  <input
                    type="number"
                    min="180"
                    value={selectedRoom.height}
                    onChange={(event) => updateRoom(selectedRoom.id, { height: Number(event.target.value) })}
                  />
                </label>
              </div>
              <div className="builder-property">
                <b>{t("sb.extras")}</b>
                <p className="builder-note">{t("sb.extras.note")}</p>
                {error && <p className="form-error">{error}</p>}
              </div>
              <div className="builder-right__footer">
                <button className="app-button app-button--danger" type="button" onClick={() => deleteRoom(selectedRoom.id)}>
                  {t("sb.delete")}
                </button>
                <button
                  className="app-button app-button--primary"
                  type="button"
                  disabled={opening !== null}
                  onClick={() => openRoom(selectedRoom)}
                >
                  {opening === selectedRoom.id ? t("sb.opening") : selectedRoom.projectId ? t("sb.open3d") : t("sb.continue3d")}{" "}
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
