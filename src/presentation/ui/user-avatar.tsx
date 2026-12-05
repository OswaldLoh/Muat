"use client";

import { useCurrentUser } from "../auth/current-user";

/** The signed-in user's initials in the top bar's round avatar. */
export function UserAvatar() {
  const user = useCurrentUser();
  return (
    <span className="app-avatar" title={user?.name ?? ""}>
      {user?.initials ?? ""}
    </span>
  );
}
