import type { ReactNode } from "react";

export type IconName =
  | "arrow"
  | "chat"
  | "check"
  | "chevron"
  | "door"
  | "gear"
  | "layers"
  | "measure"
  | "menu"
  | "move"
  | "reset"
  | "scan"
  | "spark"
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
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
      <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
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
