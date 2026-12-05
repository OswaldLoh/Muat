import type { Metadata } from "next";
import { NewFurnitureRoute } from "@/presentation/editor/routes";

export const metadata: Metadata = { title: "New furniture · Muat" };

/** Add furniture: make an item for "My furniture" before choosing any room. */
export default function NewFurniturePage() {
  return <NewFurnitureRoute />;
}
