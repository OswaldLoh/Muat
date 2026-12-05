import type { Metadata } from "next";
import { Suspense } from "react";
import { LibraryItemRoute } from "@/presentation/editor/routes";

export const metadata: Metadata = { title: "Furniture editor · Muat" };

/** An item of "My furniture" that is in no room yet. */
export default function LibraryItemPage() {
  return (
    <Suspense>
      <LibraryItemRoute />
    </Suspense>
  );
}
