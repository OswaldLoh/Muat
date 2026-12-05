import type { Metadata } from "next";
import { Suspense } from "react";
import { SignUpForm } from "@/presentation/login/signup-form";

export const metadata: Metadata = { title: "Create an account · Muat" };

export default function SignUpPage() {
  return (
    <Suspense>
      <SignUpForm />
    </Suspense>
  );
}
