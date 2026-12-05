"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./catalogue-admin.module.css";

export type RowMenuItem = { label: string; onSelect: () => void; danger?: boolean; disabled?: boolean };

/**
 * "⋯" actions button at the end of a report-table row (design.md §9 "Table report").
 * The list is fixed-positioned from the button, so the table's scroll box cannot clip it.
 */
export function RowMenu({ name, items, note }: { name: string; items: RowMenuItem[]; note?: string }) {
  const [open, setOpen] = useState<{ top: number; right: number; up: boolean } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (open) return setOpen(null);
    const r = e.currentTarget.getBoundingClientRect();
    const up = window.innerHeight - r.bottom < 150;
    setOpen({ top: up ? r.top - 4 : r.bottom + 4, right: window.innerWidth - r.right, up });
  };
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(null);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    const dismiss = () => setOpen(null);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [open]);
  return (
    <div className={styles.menu} ref={ref}>
      <button type="button" className={styles.menuButton} aria-label={`Actions for ${name}`} aria-haspopup="menu" aria-expanded={Boolean(open)} onClick={toggle}>
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <div
          className={styles.menuList}
          role="menu"
          style={{ top: open.top, right: open.right, transform: open.up ? "translateY(-100%)" : undefined }}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={item.danger ? styles.menuDanger : undefined}
              disabled={item.disabled}
              onClick={() => {
                setOpen(null);
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          ))}
          {note && <p className={styles.menuNote}>{note}</p>}
        </div>
      )}
    </div>
  );
}
