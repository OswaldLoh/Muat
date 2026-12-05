"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { catalogueApi } from "../catalogue/catalogue-api";
import { resetCurrentUser, useCurrentUser } from "../auth/current-user";
import { api } from "../editor/api";
import { Icon } from "../ui/icon";
import { useT } from "../i18n/provider";
import { Brand } from "../ui/primitives";
import styles from "./product-sidebar.module.css";

type SidebarKey =
  | "home"
  | "rooms"
  | "houses"
  | "furniture"
  | "suggested"
  | "imagine"
  | "settings"
  | "catalogue-furniture"
  | "catalogue-rooms"
  | "catalogue-houses"
  | "categories";

export function ProductSidebar({ active }: { active: SidebarKey }) {
  const t = useT();
  const router = useRouter();
  const user = useCurrentUser();
  const [signingOut, setSigningOut] = useState(false);
  // Only the administrator sees the catalogue tools; everyone else gets admin: false.
  const [admin, setAdmin] = useState(false);
  // On the home page, which of the home/rooms/houses/furniture sections the viewport is centred on.
  // Pages that are not the home page (imagine, catalogue, categories) ignore this.
  const [scrollActive, setScrollActive] = useState<SidebarKey>(active);
  useEffect(() => {
    let live = true;
    catalogueApi
      .me()
      .then((me) => live && setAdmin(me.admin))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const isHomePage =
    active === "home" || active === "rooms" || active === "houses" || active === "furniture" || active === "suggested";
  useEffect(() => {
    if (!isHomePage) return;
    const ids: Array<{ id: string; key: SidebarKey }> = [
      { id: "suggested", key: "suggested" },
      { id: "rooms", key: "rooms" },
      { id: "houses", key: "houses" },
      { id: "furniture", key: "furniture" },
    ];
    const targets = ids.map(({ id, key }) => ({ el: document.getElementById(id), key })).filter((t): t is { el: HTMLElement; key: SidebarKey } => !!t.el);
    const update = () => {
      // The section whose head has crossed a line a quarter down the viewport is the current one.
      // Nothing above the line yet means we're still in the hero: "home".
      const line = window.innerHeight * 0.25;
      let current: SidebarKey = "home";
      for (const { el, key } of targets) {
        if (el.getBoundingClientRect().top <= line) current = key;
      }
      setScrollActive(current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [isHomePage]);

  const effective: SidebarKey = isHomePage ? scrollActive : active;

  // Catalogue starts expanded when one of its pages is open, collapsed elsewhere.
  const [catalogueOpen, setCatalogueOpen] = useState(active.startsWith("catalogue-"));

  const signOut = async () => {
    setSigningOut(true);
    await api.logout().catch(() => {});
    resetCurrentUser();
    router.replace("/login");
    router.refresh();
  };

  return (
    <aside className="product-sidebar">
      <Brand href="/app" />
      <nav aria-label={t("app.nav.aria")}>
        <Link className={effective === "home" ? "active" : ""} href="/app">
          <span>⌂</span>{t("app.nav.home")}
        </Link>
        <Link className={effective === "suggested" ? "active" : ""} href="/app#suggested">
          <Icon name="spark" size={18} />
          {t("app.nav.suggested")}
        </Link>
        <Link className={effective === "rooms" ? "active" : ""} href="/app#rooms">
          <Icon name="layers" size={18} />
          {t("app.nav.rooms")}
        </Link>
        <Link className={effective === "houses" ? "active" : ""} href="/app#houses">
          <Icon name="scan" size={18} />
          {t("app.nav.houses")}
        </Link>
        <Link className={effective === "furniture" ? "active" : ""} href="/app#furniture">
          <Icon name="move" size={18} />
          {t("app.nav.furniture")}
        </Link>
        <Link className={effective === "imagine" ? "active" : ""} href="/app/imagine">
          <Icon name="chat" size={18} />
          MuatImagine
        </Link>
        <Link className={active === "settings" ? "active" : ""} href="/app/settings">
          <Icon name="gear" size={18} />
          {t("app.nav.settings")}
        </Link>
      </nav>
      {/* Administrator tools: their own subsection, shown only to the administrator. */}
      {admin && (
        <nav className={styles.adminNav} aria-label={t("app.nav.admin")}>
          <span className={styles.adminLabel}>{t("app.nav.admin")}</span>
          <div className={styles.subNavGroup}>
            <button
              type="button"
              className={styles.subNavHeader}
              aria-expanded={catalogueOpen}
              aria-controls="catalogue-subnav"
              onClick={() => setCatalogueOpen((open) => !open)}
            >
              <Icon name="spark" size={18} />
              {t("app.nav.catalogueMenu")}
              <span className={`${styles.chevron} ${catalogueOpen ? styles.chevronOpen : ""}`} aria-hidden="true">
                <Icon name="chevron" size={14} />
              </span>
            </button>
            <div className={styles.subNavChildren} id="catalogue-subnav" hidden={!catalogueOpen}>
              <Link className={active === "catalogue-furniture" ? "active" : ""} href="/app/catalogue/furniture">
                {t("app.nav.catalogue")}
              </Link>
              <Link className={active === "catalogue-rooms" ? "active" : ""} href="/app/catalogue/rooms">
                {t("app.nav.rooms")}
              </Link>
              <Link className={active === "catalogue-houses" ? "active" : ""} href="/app/catalogue/houses">
                {t("app.nav.houses")}
              </Link>
            </div>
          </div>
          <Link className={active === "categories" ? "active" : ""} href="/app/categories">
            <Icon name="layers" size={18} />
            {t("app.nav.categories")}
          </Link>
        </nav>
      )}
      <div className="product-sidebar__bottom">
        <Link href="/">
          <Icon name="chevron" size={18} />
          {t("app.nav.back")}
        </Link>
        <div className="sidebar-profile">
          <span>{user?.initials ?? ""}</span>
          <div>
            <b>{user?.name ?? " "}</b>
            <small>{admin ? t("app.nav.admin") : (user?.email ?? " ")}</small>
          </div>
          <button type="button" onClick={signOut} disabled={signingOut} aria-label={t("app.nav.signOut")} title={t("app.nav.signOut")}>
            <Icon name="arrow" size={16} />
          </button>
        </div>
      </div>
    </aside>
  );
}
