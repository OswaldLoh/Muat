import type { Metadata } from "next";
import { Suspense } from "react";
import { PlannerRoute } from "@/presentation/editor/routes";

export const metadata: Metadata = { title: "Room editor · Muat" };

export default function PlannerPage() {
  return (
    <Suspense>
      <PlannerRoute />
    </Suspense>
  );
}
