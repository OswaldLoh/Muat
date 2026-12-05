import type { Metadata } from "next";
import { Suspense } from "react";
import { ContactForm } from "@/presentation/contact/contact-form";
import { getT } from "@/presentation/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getT())("contact.title").replace("\n", " ")} · Muat` };
}

export default function ContactPage() {
  return (
    <Suspense>
      <ContactForm />
    </Suspense>
  );
}
