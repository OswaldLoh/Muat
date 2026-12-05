import type { Metadata } from "next";
import { PresetProjectsAdmin } from "@/presentation/catalogue/preset-projects-admin";
import { api } from "@/presentation/editor/api";

export const metadata: Metadata = { title: "Rooms catalogue · Muat" };

/** Administrators only (proxy.ts). Preset rooms shown in the dashboard's Suggested section. */
export default function CatalogueRoomsPage() {
  return (
    <PresetProjectsAdmin
      config={{
        kind: "room",
        title: "Preset rooms",
        description: "Starter rooms every user sees in Suggested. Build them with catalogue furniture only.",
        list: api.listPresetRooms,
        sidebarKey: "catalogue-rooms",
      }}
    />
  );
}
