"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PASSWORD_MIN } from "@/domain/user/user";
import { api, ApiError } from "../editor/api";
import { Icon } from "../ui/icon";
import { AuthAside, safeNext } from "./login-form";

/** Create an account: name, email and password. Signs the new user straight in. */
export function SignUpForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.signUp({ name, email, password });
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't create the account. Try again.");
      setBusy(false);
    }
  };

  const tooShort = password.length > 0 && password.length < PASSWORD_MIN;

  return (
    <main className="login">
      <AuthAside />

      <section className="login__main">
        <form className="login__form" onSubmit={submit} noValidate>
          <span className="eyebrow">Get started</span>
          <h1>Create your Muat account</h1>
          <p className="login__lead">Your rooms, houses and furniture are saved to your account and only you can see them.</p>

          <label>
            <span>Name</span>
            <input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required autoFocus />
          </label>
          <label>
            <span>Email</span>
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label>
            <span>Password</span>
            <div className="login__password">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={PASSWORD_MIN}
                required
                aria-describedby="password-hint"
              />
              <button type="button" onClick={() => setShowPassword((s) => !s)} aria-pressed={showPassword}>
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            <small id="password-hint" className={tooShort ? "form-error" : "login__hint"}>
              At least {PASSWORD_MIN} characters
            </small>
          </label>

          {error && (
            <p className="form-error" role="alert">
              <span aria-hidden="true">×</span> {error}
            </p>
          )}

          <button
            className="app-button app-button--primary login__submit"
            type="submit"
            disabled={busy || !name.trim() || !email || password.length < PASSWORD_MIN}
          >
            {busy ? "Creating your account…" : "Create account"} <Icon name="arrow" size={16} />
          </button>

          <p className="login__fineprint">
            Already have an account? <Link href={next === "/app" ? "/login" : `/login?next=${encodeURIComponent(next)}`}>Sign in</Link> ·{" "}
            <Link href="/">Back to the website</Link>
          </p>
        </form>
      </section>
    </main>
  );
}
