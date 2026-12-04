import type { Metadata } from "next";
import { SpaceBuilderClient } from "@/presentation/space-builder/space-builder-client";

export const metadata: Metadata = { title: "Space builder · Muat" };

export default function SpaceBuilderPage() {
  return <SpaceBuilderClient />;
}
