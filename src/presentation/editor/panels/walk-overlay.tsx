"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { usePlan } from "../store";
import { toggleDoorInReach, useViewEvents, walkInput } from "../scene/view-events";
import { PlanSvg } from "./plan-svg";

const isTouch = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

/** Controls and minimap drawn over the walk-mode canvas. */
export function WalkOverlay() {
  const plan = usePlan();
  const pose = useViewEvents((s) => s.walkPose);
  const door = useViewEvents((s) => s.doorPrompt);
  const [locked, setLocked] = useState(false);
  const [touch] = useState(isTouch);
  const joystickZone = useRef<HTMLDivElement>(null);
  const lastLook = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const onChange = () => setLocked(Boolean(document.pointerLockElement));
    document.addEventListener("pointerlockchange", onChange);
    return () => document.removeEventListener("pointerlockchange", onChange);
  }, []);

  // Touch joystick (nipplejs) for moving; loaded only on touch devices.
  useEffect(() => {
    if (!touch || !joystickZone.current) return;
    let manager: { destroy: () => void } | null = null;
    let cancelled = false;
    void import("nipplejs").then(({ create }) => {
      if (cancelled || !joystickZone.current) return;
      const m = create({ zone: joystickZone.current, mode: "static", position: { left: "50%", top: "50%" }, color: "#174D59", size: 110 });
      m.on("move", (evt) => {
        walkInput.forward = evt.data.vector.y;
        walkInput.right = evt.data.vector.x;
        walkInput.run = evt.data.force > 1.2;
      });
      m.on("end", () => {
        walkInput.forward = 0;
        walkInput.right = 0;
        walkInput.run = false;
      });
      manager = m;
    });
    return () => {
      cancelled = true;
      manager?.destroy();
      walkInput.forward = 0;
      walkInput.right = 0;
    };
  }, [touch]);

  const onLookDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    lastLook.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const onLookMove = (e: PointerEvent<HTMLDivElement>) => {
    const last = lastLook.current;
    if (!last || last.id !== e.pointerId) return;
    walkInput.lookDX += e.clientX - last.x;
    walkInput.lookDY += e.clientY - last.y;
    lastLook.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };

  return (
    <div className="walk-overlay">
      {touch && <div className="walk-look-zone" onPointerDown={onLookDown} onPointerMove={onLookMove} onPointerUp={() => (lastLook.current = null)} />}
      {/* No start dialog: clicking the view (the lock element in workspace.tsx) starts walking. */}
      {!touch && (
        <div className="walk-hint">
          {locked
            ? "W A S D to move · Shift to walk faster · E to open doors · Esc to release the mouse"
            : "Click the view to walk · W A S D to move · mouse to look · E to open doors"}
        </div>
      )}
      {touch && <div className="walk-joystick" ref={joystickZone} aria-label="Movement joystick" />}
      {touch && <div className="walk-hint walk-hint--touch">Drag to look · joystick to move</div>}
      <div className="walk-minimap" aria-label="Minimap">
        <PlanSvg plan={plan} pose={pose} />
      </div>
      <div className="walk-crosshair" aria-hidden="true" />
      {door &&
        (touch ? (
          <button type="button" className="walk-door-prompt" disabled={door.blocked} onClick={toggleDoorInReach}>
            {door.blocked ? "Step out of the doorway to close" : door.open ? "Close door" : "Open door"}
          </button>
        ) : (
          <div className="walk-door-prompt" role="status">
            {door.blocked ? (
              "Step out of the doorway to close the door"
            ) : (
              <>
                Press <kbd>E</kbd> to {door.open ? "close" : "open"} the door
              </>
            )}
          </div>
        ))}
    </div>
  );
}
