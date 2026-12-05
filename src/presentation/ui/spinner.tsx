/**
 * Loading indicator for uploads and generation (photo upload, .glb upload, Hi3D building a model):
 * a looping arrow that turns in a circle. Use it inside a busy button or next to a status line.
 */
export function Spinner({ size = 18, label }: { size?: number; label?: string }) {
  return (
    <svg
      className="loop-spinner"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 12a8 8 0 1 1-2.34-5.66" />
        <path d="M20 4v4.5h-4.5" />
      </g>
    </svg>
  );
}

/** Button content: the looping spinner and the busy text while busy, else the idle label. */
export function BusyLabel({ busy, children }: { busy: string | null | false | undefined; children: React.ReactNode }) {
  if (!busy) return <>{children}</>;
  return (
    <span className="busy-button">
      <Spinner size={16} />
      {busy}
    </span>
  );
}
