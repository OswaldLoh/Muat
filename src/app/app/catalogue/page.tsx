import { redirect } from "next/navigation";

/** Catalogue index: the sidebar now points to subsections, so land on Furniture by default. */
export default function CatalogueIndex() {
  redirect("/app/catalogue/furniture");
}
