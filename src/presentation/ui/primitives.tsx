"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { LOCALES, LOCALE_LABELS } from "../i18n/locales";
import { useI18n } from "../i18n/provider";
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
  const { t } = useI18n();
  return (
    <Link className={`brand ${inverse ? "brand--inverse" : ""}`} href={href} aria-label={t("brand.home")}>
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
  const { locale, setLocale, t } = useI18n();
  return (
    <div className="language" role="group" aria-label={t("lang.label")}>
      {LOCALES.map((code) => (
        <button
          key={code}
          className={code === locale ? "language__active" : undefined}
          type="button"
          lang={LOCALE_LABELS[code].htmlLang}
          title={LOCALE_LABELS[code].name}
          aria-pressed={code === locale}
          onClick={() => code !== locale && setLocale(code)}
        >
          {LOCALE_LABELS[code].short}
        </button>
      ))}
    </div>
  );
}

export function PoweredByHi3D({ className = "powered", size = 15 }: { className?: string; size?: number }) {
  const { t } = useI18n();
  return (
    <div className={className}>
      <Icon name="spark" size={size} /> {t("hero.powered")} <b>Hi3D</b>
    </div>
  );
}
