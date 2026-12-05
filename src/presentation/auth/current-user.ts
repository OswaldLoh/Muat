"use client";

import { useSyncExternalStore } from "react";
import { initials } from "@/domain/user/user";
import { api, type CurrentUserDto } from "../editor/api";

/**
 * The signed-in user for the sidebar, greeting and avatars. Fetched once per page load from
 * /api/auth/me and shared by every component; null until it arrives (or when signed out).
 */
let current: CurrentUserDto | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load() {
  loading ??= api
    .me()
    .then((user) => {
      current = user;
      listeners.forEach((l) => l());
    })
    .catch(() => {
      loading = null;
    });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  load();
  return () => listeners.delete(listener);
}

export function useCurrentUser(): (CurrentUserDto & { initials: string; firstName: string }) | null {
  const user = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  if (!user) return null;
  return { ...user, initials: initials(user.name), firstName: user.name.trim().split(/\s+/)[0] ?? user.name };
}

/** Forget the cached user (after signing out), so the next account starts fresh. */
export function clearCurrentUser() {
  current = null;
  loading = null;
}
