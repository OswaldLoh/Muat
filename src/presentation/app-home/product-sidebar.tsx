"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { catalogueApi } from "../catalogue/catalogue-api";
import { resetCurrentUser, useCurrentUser } from "../auth/current-user";
import { useT } from "../i18n/provider";
import { api } from "../editor/api";
import { Icon } from "../ui/icon";
import { Brand, LanguageSwitch } from "../ui/primitives";
import styles from "./product-sidebar.module.css";

export function ProductSidebar({ active }: { active: "home" | "rooms" | "houses" | "imagine" | "catalogue" | "settings" }) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  // Only the administrator sees the catalogue tools; everyone else gets admin: false.
  const t = useT();
  const user = useCurrentUser();
  const [admin, setAdmin] = useState(false);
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
        <Link className={active === "home" ? "active" : ""} href="/app">
          <span>⌂</span>{t("app.nav.home")}
        </Link>
        <Link className={active === "rooms" ? "active" : ""} href="/app#rooms">
          <Icon name="layers" size={18} />
          {t("app.nav.rooms")}
        </Link>
        <Link className={active === "houses" ? "active" : ""} href="/app#houses">
          <Icon name="scan" size={18} />
          {t("app.nav.houses")}
        </Link>
        <Link href="/app#furniture">
          <Icon name="move" size={18} />
          {t("app.nav.furniture")}
        </Link>
        <Link className={active === "imagine" ? "active" : ""} href="/app/imagine">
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
          <Link className={active === "catalogue" ? "active" : ""} href="/app/catalogue">
            <Icon name="spark" size={18} />
            {t("app.nav.catalogue")}
          </Link>
        </nav>
      )}
      <div className="product-sidebar__bottom">
        <LanguageSwitch />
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
