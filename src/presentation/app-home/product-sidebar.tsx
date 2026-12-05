"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { catalogueApi } from "../catalogue/catalogue-api";
import { resetCurrentUser, useCurrentUser } from "../auth/current-user";
import { api } from "../editor/api";
import { Icon } from "../ui/icon";
import { Brand } from "../ui/primitives";
import styles from "./product-sidebar.module.css";

export function ProductSidebar({ active }: { active: "home" | "rooms" | "houses" | "imagine" | "catalogue" | "settings" }) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  // Only the administrator sees the catalogue tools; everyone else gets admin: false.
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
      <nav aria-label="Muat application">
        <Link className={active === "home" ? "active" : ""} href="/app">
          <span>⌂</span>Home
        </Link>
        <Link className={active === "rooms" ? "active" : ""} href="/app#rooms">
          <Icon name="layers" size={18} />
          Rooms
        </Link>
        <Link className={active === "houses" ? "active" : ""} href="/app#houses">
          <Icon name="scan" size={18} />
          Houses
        </Link>
        <Link href="/app#furniture">
          <Icon name="move" size={18} />
          Furniture
        </Link>
        <Link className={active === "imagine" ? "active" : ""} href="/app/imagine">
          <Icon name="chat" size={18} />
          MuatImagine
        </Link>
        <Link className={active === "settings" ? "active" : ""} href="/app/settings">
          <Icon name="gear" size={18} />
          Settings
        </Link>
      </nav>
      {/* Administrator tools: their own subsection, shown only to the administrator. */}
      {admin && (
        <nav className={styles.adminNav} aria-label="Administrator">
          <span className={styles.adminLabel}>Administrator</span>
          <Link className={active === "catalogue" ? "active" : ""} href="/app/catalogue">
            <Icon name="spark" size={18} />
            Furniture catalogue
          </Link>
        </nav>
      )}
      <div className="product-sidebar__bottom">
        <Link href="/">
          <Icon name="chevron" size={18} />
          Back to website
        </Link>
        <div className="sidebar-profile">
          <span>{user?.initials ?? ""}</span>
          <div>
            <b>{user?.name ?? " "}</b>
            <small>{admin ? "Administrator" : (user?.email ?? " ")}</small>
          </div>
          <button type="button" onClick={signOut} disabled={signingOut} aria-label="Sign out" title="Sign out">
            <Icon name="arrow" size={16} />
          </button>
        </div>
      </div>
    </aside>
  );
}
