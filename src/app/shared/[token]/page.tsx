import type { Metadata } from "next";
import { Suspense } from "react";
import { SharedRoute } from "@/presentation/editor/routes";

export const metadata: Metadata = { title: "Shared room · Muat", robots: { index: false } };

export default function SharedRoomPage() {
  return (
    <Suspense>
      <SharedRoute />
    </Suspense>
  );
}
