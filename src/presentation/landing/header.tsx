"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useT } from "../i18n/provider";
import { Icon } from "../ui/icon";
import { Brand, Button, LanguageSwitch } from "../ui/primitives";

export function Header() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const close = () => setOpen(false);

  // A soft shadow once the page has scrolled, so the sticky bar reads as floating above the content.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`header ${scrolled ? "header--scrolled" : ""}`}>
      <div className="shell header__inner">
        <Brand href="#top" />
        <nav className="header__nav" aria-label={t("nav.primary")}>
          <a href="#how">{t("nav.how")}</a>
          <a href="#sellers">{t("nav.sellers")}</a>
          <a href="#pricing">{t("nav.pricing")}</a>
        </nav>
        <div className="header__actions">
          <LanguageSwitch />
          <Link className="header__signin" href="/login">
            {t("nav.signin")}
          </Link>
          <Link className="header__cta" href="/signup">
            {t("nav.try")} <Icon name="arrow" />
          </Link>
        </div>
        <button
          className="menu-button"
          type="button"
          aria-label={open ? t("nav.menuClose") : t("nav.menuOpen")}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <Icon name={open ? "x" : "menu"} size={22} />
        </button>
      </div>
      {open && (
        <div className="mobile-menu">
          <nav aria-label={t("nav.mobile")}>
            <a href="#how" onClick={close}>
              {t("nav.how")} <span>01</span>
            </a>
            <a href="#sellers" onClick={close}>
              {t("nav.sellers")} <span>02</span>
            </a>
            <a href="#pricing" onClick={close}>
              {t("nav.pricing")} <span>03</span>
            </a>
          </nav>
          <LanguageSwitch />
          <Button href="/signup">{t("nav.mobileCta")}</Button>
          <Link className="header__signin header__signin--menu" href="/login" onClick={close}>
            {t("nav.signin")}
          </Link>
        </div>
      )}
    </header>
  );
}
