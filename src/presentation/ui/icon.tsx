import type { ReactNode } from "react";

export type IconName =
  | "arrow"
  | "chat"
  | "check"
  | "chevron"
  | "cursor"
  | "door"
  | "hand"
  | "layers"
  | "logout"
  | "measure"
  | "menu"
  | "move"
  | "opening"
  | "redo"
  | "reset"
  | "rotate"
  | "scan"
  | "spark"
  | "trash"
  | "undo"
  | "wall"
  | "window"
  | "x";

const paths: Record<IconName, ReactNode> = {
  arrow: <path d="M5 12h14M14 7l5 5-5 5" />,
  check: <path d="m5 12 4 4L19 7" />,
  chat: (
    <>
      <path d="M4 5h16v11H9l-5 4V5Z" />
      <path d="M8 9.5h8M8 12.5h5" />
    </>
  ),
  chevron: <path d="m7 10 5 5 5-5" />,
  // Editor toolbar set: same 24px grid and stroke as the rest, so the toolbar reads as one family.
  cursor: <path d="M6 3.5 18.5 12l-5.6 1.3 3.2 6.2-2.4 1.2-3.2-6.2L6 18.5V3.5Z" />,
  hand: (
    <>
      <path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11" />
      <path d="M11 10V4.5a1.5 1.5 0 0 1 3 0V11" />
      <path d="M14 10.5V6a1.5 1.5 0 0 1 3 0v7.5c0 4-2.5 7-6 7-2.6 0-4-1.2-5.3-3.2L3.6 14a1.5 1.5 0 0 1 2.5-1.6L8 15" />
    </>
  ),
  wall: (
    <>
      <path d="M3 9h18v6H3z" />
      <path d="M9 9v6M15 9v6" />
    </>
  ),
  window: (
    <>
      <path d="M4 6h16v12H4z" />
      <path d="M12 6v12M4 12h16" />
    </>
  ),
  opening: (
    <>
      <path d="M3 12h5M16 12h5" />
      <path d="M8 7v10M16 7v10" />
    </>
  ),
  undo: (
    <>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
    </>
  ),
  redo: (
    <>
      <path d="m15 14 5-5-5-5" />
      <path d="M20 9H10a6 6 0 0 0 0 12h3" />
    </>
  ),
  rotate: (
    <>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.5 3.5v4h-4" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16M9 7V4h6v3" />
      <path d="M6 7l1 13h10l1-13M10 11v5M14 11v5" />
    </>
  ),
  reset: (
    <>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
      <path d="M4.5 3.5v4h4" />
    </>
  ),
  door: (
    <>
      <path d="M5 20V4h11v16" />
      <path d="M16 5c3 2 4 6 4 10" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
      <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
    </>
  ),
  logout: (
    <>
      <path d="M14 4H5v16h9" />
      <path d="M10 12h10M16 8l4 4-4 4" />
    </>
  ),
  measure: (
    <>
      <path d="m4 17 13-13 3 3L7 20l-3-3Z" />
      <path d="m10 10 2 2m1-5 2 2M7 13l2 2" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  move: (
    <>
      <path d="M12 2v20M2 12h20" />
      <path d="m9 5 3-3 3 3M19 9l3 3-3 3M9 19l3 3 3-3M5 9l-3 3 3 3" />
    </>
  ),
  scan: (
    <>
      <path d="M4 8V4h4m8 0h4v4M4 16v4h4m8 0h4v-4" />
      <path d="M7 12h10" />
    </>
  ),
  spark: (
    <>
      <path d="m12 2 1.4 5.1L18 9l-4.6 1.9L12 16l-1.4-5.1L6 9l4.6-1.9L12 2Z" />
      <path d="m19 15 .7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7L19 15Z" />
    </>
  ),
  x: <path d="m6 6 12 12M18 6 6 18" />,
};

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.7" strokeLinecap="square" strokeLinejoin="miter">
        {paths[name]}
      </g>
    </svg>
  );
}
