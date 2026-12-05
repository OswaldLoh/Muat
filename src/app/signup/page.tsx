import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/presentation/i18n/server";
import { SignupForm } from "@/presentation/login/login-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getT())("auth.signup.title")} · Muat` };
}

export default function SignupPage() {
  return (
    <Suspense>
      <SignupForm />
    </Suspense>
  );
}
