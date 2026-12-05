import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/presentation/i18n/server";
import { LoginForm } from "@/presentation/login/login-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getT())("auth.signin.title")} · Muat` };
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
