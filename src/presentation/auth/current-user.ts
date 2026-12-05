"use client";

import { useEffect, useState } from "react";
import { initialsOf } from "@/domain/user/user";

export type CurrentUser = { name: string; firstName: string; initials: string; email: string; admin: boolean };

let cached: Promise<CurrentUser | null> | null = null;

function load(): Promise<CurrentUser | null> {
  cached ??= fetch("/api/auth/me")
    .then(async (response) => {
      if (!response.ok) return null;
      const me = (await response.json()) as { name: string; email: string; admin: boolean };
      return { ...me, firstName: me.name.split(" ")[0], initials: initialsOf(me.name) };
    })
    .catch(() => null);
  return cached;
}

/** Forget the cached user, after signing in or out. */
export function resetCurrentUser() {
  cached = null;
}

/** The signed-in user, or null while loading / when not signed in. */
export function useCurrentUser(): CurrentUser | null {
  const [user, setUser] = useState<CurrentUser | null>(null);
  useEffect(() => {
    let live = true;
    void load().then((u) => live && setUser(u));
    return () => {
      live = false;
    };
  }, []);
  return user;
}
