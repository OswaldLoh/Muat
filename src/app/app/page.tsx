import type { Metadata } from "next";
import { SignedInHome } from "@/presentation/app-home/signed-in-home";

export const metadata: Metadata = { title: "Home · Muat" };

export default function AppHomePage() {
  return <SignedInHome />;
}
