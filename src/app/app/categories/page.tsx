import type { Metadata } from "next";
import { CategoriesAdmin } from "@/presentation/catalogue/categories-admin";

export const metadata: Metadata = { title: "Categories · Muat" };

/** Administrators only (proxy.ts redirects everyone else to /app). */
export default function CategoriesAdminPage() {
  return <CategoriesAdmin />;
}
