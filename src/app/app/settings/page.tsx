import type { Metadata } from "next";
import { SettingsPage } from "@/presentation/settings/settings-page";

export const metadata: Metadata = { title: "Settings · Muat" };

export default function Settings() {
  return <SettingsPage />;
}
