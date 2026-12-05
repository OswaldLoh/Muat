import type { Metadata } from "next";
import { Suspense } from "react";
import { SignupForm } from "@/presentation/login/login-form";

export const metadata: Metadata = { title: "Create account · Muat" };

export default function SignupPage() {
  return (
    <Suspense>
      <SignupForm />
    </Suspense>
  );
}
