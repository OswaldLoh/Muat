"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { DEMO_USER } from "../auth/demo-user";
import { api, ApiError } from "../editor/api";
import { Icon } from "../ui/icon";
import { Brand } from "../ui/primitives";

/** Only same-site paths, so ?next= can't send people to another site after sign-in. */
export function safeNext(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/login") && !value.startsWith("/signup") ? value : "/app";
}

/** The illustrated left half shared by the sign-in and sign-up pages. */
export function AuthAside() {
  return (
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
  );
}

/** Sign in with an account (Supabase Auth). The demo account is offered for judges and visitors. */
export function LoginForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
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
      await api.login(email, password);
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sign-in failed. Try again.");
      setBusy(false);
    }
  };

  const useDemo = () => {
    setEmail(DEMO_USER.email);
    setPassword(DEMO_USER.demoPassword);
    setError(null);
  };

  return (
    <main className="login">
      <AuthAside />

      <section className="login__main">
        <form className="login__form" onSubmit={submit} noValidate>
          <span className="eyebrow">Welcome back</span>
          <h1>Sign in to Muat</h1>
          <p className="login__lead">Pick up your rooms where you left off.</p>

          <div className="login__demo" role="note">
            <div>
              <b>Just looking? Use the demo account</b>
              <span>
                {DEMO_USER.email} · {DEMO_USER.demoPassword}
              </span>
            </div>
            <button type="button" className="app-button app-button--secondary" onClick={useDemo}>
              Fill in
            </button>
          </div>

          <label>
            <span>Email</span>
            <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </label>
          <label>
            <span>Password</span>
            <div className="login__password">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button type="button" onClick={() => setShowPassword((s) => !s)} aria-pressed={showPassword}>
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </label>

          {error && (
            <p className="form-error" role="alert">
              <span aria-hidden="true">×</span> {error}
            </p>
          )}

          <button className="app-button app-button--primary login__submit" type="submit" disabled={busy || !email || !password}>
            {busy ? "Signing in…" : "Sign in"} <Icon name="arrow" size={16} />
          </button>

          <p className="login__fineprint">
            New to Muat? <Link href={next === "/app" ? "/signup" : `/signup?next=${encodeURIComponent(next)}`}>Create an account</Link> ·{" "}
            <Link href="/">Back to the website</Link>
          </p>
        </form>
      </section>
    </main>
  );
}
