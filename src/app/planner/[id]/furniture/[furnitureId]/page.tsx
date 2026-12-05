import type { Metadata } from "next";
import { Suspense } from "react";
import { FurnitureRoute } from "@/presentation/editor/routes";

export const metadata: Metadata = { title: "Furniture editor · Muat" };

export default function FurniturePage() {
  return (
    <Suspense>
      <FurnitureRoute />
    </Suspense>
  );
}
