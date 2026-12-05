import type { Metadata } from "next";
import { Suspense } from "react";
import { PresetRoute } from "@/presentation/editor/routes";

export const metadata: Metadata = { title: "Catalogue item · Muat" };

/** Administrators only (proxy.ts): one catalogue preset in the focused furniture editor. */
export default function CatalogueItemPage() {
  return (
    <Suspense>
      <PresetRoute />
    </Suspense>
  );
}
