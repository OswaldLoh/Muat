"use client";

import dynamic from "next/dynamic";

/** The builder reads its saved layout from localStorage, so it renders in the browser only. */
export const SpaceBuilderClient = dynamic(() => import("./space-builder").then((m) => m.SpaceBuilder), {
  ssr: false,
  loading: () => <main className="space-builder" aria-busy="true" />,
});
