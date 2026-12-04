"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "../ui/icon";
import { Brand, Button, LanguageSwitch } from "../ui/primitives";

export function Header() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <header className="header">
      <div className="shell header__inner">
        <Brand href="#top" />
        <nav className="header__nav" aria-label="Primary navigation">
          <a href="#how">How it works</a>
          <a href="#sellers">For sellers</a>
          <a href="#pricing">Pricing</a>
        </nav>
        <div className="header__actions">
          <LanguageSwitch />
          <Link className="header__signin" href="/login">
            Sign in
          </Link>
          <Link className="header__cta" href="/app">
            Try Muat <Icon name="arrow" />
          </Link>
        </div>
        <button
          className="menu-button"
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <Icon name={open ? "x" : "menu"} size={22} />
        </button>
      </div>
      {open && (
        <div className="mobile-menu">
          <nav aria-label="Mobile navigation">
            <a href="#how" onClick={close}>
              How it works <span>01</span>
            </a>
            <a href="#sellers" onClick={close}>
              For sellers <span>02</span>
            </a>
            <a href="#pricing" onClick={close}>
              Pricing <span>03</span>
            </a>
          </nav>
          <LanguageSwitch />
          <Button href="/app">Try the room planner</Button>
          <Link className="header__signin header__signin--menu" href="/login" onClick={close}>
            Sign in
          </Link>
        </div>
      )}
    </header>
  );
}
