"use client";

import { type ReactNode, useState } from "react";
import { Icon } from "./icon";

/**
 * A panel section whose title row opens and closes it: grey hover on the row, an optional count,
 * and a grey chevron at the right that points down when open and right when closed.
 * Used for the editor's layer groups and the Properties panel sections (see design.md, Components).
 */
export function CollapsibleSection({
  title,
  count,
  className = "",
  defaultOpen = true,
  children,
}: {
  title: ReactNode;
  count?: number;
  className?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`${className} collapsible ${open ? "" : "collapsible--closed"}`}>
      <button type="button" className="section-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="section-toggle__title">{title}</span>
        {count !== undefined && <small>{count}</small>}
        <span className="section-toggle__chevron">
          <Icon name="chevron" size={16} />
        </span>
      </button>
      {open && <div className="collapsible__body">{children}</div>}
    </section>
  );
}
