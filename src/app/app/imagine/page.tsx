import type { Metadata } from "next";
import { ImagineChat } from "@/presentation/imagine/imagine-chat";

export const metadata: Metadata = { title: "MuatImagine · Muat" };

export default function ImaginePage() {
  return <ImagineChat />;
}
