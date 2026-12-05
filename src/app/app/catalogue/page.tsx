import type { Metadata } from "next";
import { CatalogueAdmin } from "@/presentation/catalogue/catalogue-admin";

export const metadata: Metadata = { title: "Catalogue · Muat" };

/** Administrators only (proxy.ts redirects everyone else to /app). */
export default function CatalogueAdminPage() {
  return <CatalogueAdmin />;
}
