"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DEMO_USER } from "../auth/demo-user";
import { api } from "../editor/api";
import { Icon } from "../ui/icon";
import { Brand } from "../ui/primitives";

export function ProductSidebar({ active }: { active: "home" | "rooms" | "houses" | "settings" }) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async () => {
    setSigningOut(true);
    await api.logout().catch(() => {});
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
        <Link className={active === "settings" ? "active" : ""} href="/app/settings">
          <Icon name="gear" size={18} />
          Settings
        </Link>
      </nav>
      <div className="product-sidebar__bottom">
        <Link href="/">
          <Icon name="chevron" size={18} />
          Back to website
        </Link>
        <div className="sidebar-profile">
          <span>{DEMO_USER.initials}</span>
          <div>
            <b>{DEMO_USER.name}</b>
            <small>Demo account</small>
          </div>
          <button type="button" onClick={signOut} disabled={signingOut} aria-label="Sign out" title="Sign out">
            <Icon name="arrow" size={16} />
          </button>
        </div>
      </div>
    </aside>
  );
}
