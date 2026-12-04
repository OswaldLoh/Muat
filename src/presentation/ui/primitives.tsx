import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./icon";

export type FitStatus = "fits" | "tight" | "fail";

export function Button({
  children,
  variant = "primary",
  href,
}: {
  children: ReactNode;
  variant?: "primary" | "secondary" | "light";
  href: string;
}) {
  return (
    <Link className={`button button--${variant}`} href={href}>
      <span>{children}</span>
      <Icon name="arrow" />
    </Link>
  );
}

/** Fit status chip: always icon + text, never colour alone. */
export function Status({ type, children }: { type: FitStatus; children: ReactNode }) {
  return (
    <span className={`status status--${type}`}>
      <span className="status__icon" aria-hidden="true">
        {type === "fits" ? "✓" : type === "tight" ? "!" : "×"}
      </span>
      {children}
    </span>
  );
}

export function Brand({ href = "/", inverse = false }: { href?: string; inverse?: boolean }) {
  return (
    <Link className={`brand ${inverse ? "brand--inverse" : ""}`} href={href} aria-label="Muat home">
      Muat<span className="brand__dot">.</span>
    </Link>
  );
}

export function AppLogo() {
  return (
    <Link className="app-logo" href="/" aria-label="Back to Muat homepage">
      M<span>.</span>
    </Link>
  );
}

export function LanguageSwitch() {
  return (
    <div className="language" aria-label="Select language">
      <button className="language__active" type="button">
        EN
      </button>
      <button type="button">BM</button>
      <button type="button">中文</button>
    </div>
  );
}

export function PoweredByHi3D({ className = "powered", size = 15 }: { className?: string; size?: number }) {
  return (
    <div className={className}>
      <Icon name="spark" size={size} /> Powered by <b>Hi3D</b>
    </div>
  );
}
