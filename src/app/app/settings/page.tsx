import type { Metadata } from "next";
import { getT } from "@/presentation/i18n/server";
import { SettingsPage } from "@/presentation/settings/settings-page";

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getT())("settings.title")} · Muat` };
}

export default function Settings() {
  return <SettingsPage />;
}
