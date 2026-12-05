import type { Metadata } from "next";
import { PresetProjectsAdmin } from "@/presentation/catalogue/preset-projects-admin";

export const metadata: Metadata = { title: "Houses catalogue · Muat" };

/** Administrators only (proxy.ts). Preset houses shown in the dashboard's Suggested section. */
export default function CatalogueHousesPage() {
  return (
    <PresetProjectsAdmin
      config={{
        kind: "house",
        title: "Preset houses",
        description: "Starter houses every user sees in Suggested. Build them with catalogue furniture only.",
        sidebarKey: "catalogue-houses",
      }}
    />
  );
}
