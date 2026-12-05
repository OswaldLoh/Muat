"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { MIN_PASSWORD_LENGTH } from "@/domain/user/user";
import { resetCurrentUser } from "../auth/current-user";
import { api, ApiError } from "../editor/api";
import { Icon } from "../ui/icon";
import { Brand } from "../ui/primitives";

/** Only same-site paths, so ?next= can't send people to another site after sign-in. */
function safeNext(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/login") && !value.startsWith("/signup") ? value : "/app";
}

/** Sign in, or create an account, with email and password. */
function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const nextParam = useSearchParams().get("next");
  const next = safeNext(nextParam);
  const signup = mode === "signup";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const other = `${signup ? "/login" : "/signup"}${nextParam ? `?next=${encodeURIComponent(nextParam)}` : ""}`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (signup) await api.signup(name, email, password);
      else await api.login(email, password);
      resetCurrentUser();
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : signup ? "Sign-up failed. Try again." : "Sign-in failed. Try again.");
      setBusy(false);
    }
  };

  return (
    <main className="login">
      <section className="login__aside" aria-hidden="true">
        <Brand inverse />
        <div className="login__diagram">
          <div className="login__room">
            <span className="login__dim login__dim--w">420 cm</span>
            <span className="login__dim login__dim--d">340 cm</span>
            <i className="login__sofa">
              <b>200 × 88 × 82 cm</b>
            </i>
            <i className="login__door" />
          </div>
        </div>
        <div className="login__quote">
          <span className="section-index">MUAT TAK?</span>
          <p>See it fit before you buy it.</p>
        </div>
      </section>

      <section className="login__main">
        <form className="login__form" onSubmit={submit} noValidate>
          <span className="eyebrow">{signup ? "Get started" : "Welcome back"}</span>
          <h1>{signup ? "Create your Muat account" : "Sign in to Muat"}</h1>
          <p className="login__lead">{signup ? "Your rooms stay private to your account." : "Pick up your rooms where you left off."}</p>

          {signup && (
            <label>
              <span>Name</span>
              <input type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required autoFocus />
            </label>
          )}
          <label>
            <span>Email</span>
            <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus={!signup} />
          </label>
          <label>
            <span>Password</span>
            <div className="login__password">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete={signup ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={signup ? MIN_PASSWORD_LENGTH : undefined}
                required
              />
              <button type="button" onClick={() => setShowPassword((s) => !s)} aria-pressed={showPassword}>
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            {signup && <small className="login__fineprint">At least {MIN_PASSWORD_LENGTH} characters.</small>}
          </label>

          {error && (
            <p className="form-error" role="alert">
              <span aria-hidden="true">×</span> {error}
            </p>
          )}

          <button className="app-button app-button--primary login__submit" type="submit" disabled={busy || !email || !password || (signup && !name.trim())}>
            {busy ? (signup ? "Creating account…" : "Signing in…") : signup ? "Create account" : "Sign in"} <Icon name="arrow" size={16} />
          </button>

          <p className="login__fineprint">
            {signup ? "Already have an account? " : "New to Muat? "}
            <Link href={other}>{signup ? "Sign in" : "Create an account"}</Link> · <Link href="/">Back to the website</Link>
          </p>
        </form>
      </section>
    </main>
  );
}

export const LoginForm = () => <AuthForm mode="login" />;
export const SignupForm = () => <AuthForm mode="signup" />;
