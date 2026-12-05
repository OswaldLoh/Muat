"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { MIN_PASSWORD_LENGTH } from "@/domain/user/user";
import { resetCurrentUser } from "../auth/current-user";
import { useT } from "../i18n/provider";
import { api, ApiError } from "../editor/api";
import { Icon } from "../ui/icon";
import { Brand, LanguageSwitch } from "../ui/primitives";

/** Only same-site paths, so ?next= can't send people to another site after sign-in. */
function safeNext(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/login") && !value.startsWith("/signup") ? value : "/app";
}

/** Sign in, or create an account, with email and password. */
function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const t = useT();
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
      setError(err instanceof ApiError ? err.message : signup ? t("auth.signup.failed") : t("auth.signin.failed"));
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
          <p>{t("auth.tagline")}</p>
        </div>
      </section>

      <section className="login__main">
        <form className="login__form" onSubmit={submit} noValidate>
          <div className="login__lang">
            <LanguageSwitch />
          </div>
          <span className="eyebrow">{signup ? t("auth.signup.eyebrow") : t("auth.welcome")}</span>
          <h1>{signup ? t("auth.signup.title") : t("auth.signin.title")}</h1>
          <p className="login__lead">{signup ? t("auth.signup.lead") : t("auth.signin.lead")}</p>

          {signup && (
            <label>
              <span>{t("auth.name")}</span>
              <input type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required autoFocus />
            </label>
          )}
          <label>
            <span>{t("auth.email")}</span>
            <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus={!signup} />
          </label>
          <label>
            <span>{t("auth.password")}</span>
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
                {showPassword ? t("auth.hide") : t("auth.show")}
              </button>
            </div>
            {signup && <small className="login__fineprint">{t("auth.passwordHint", { n: MIN_PASSWORD_LENGTH })}</small>}
          </label>

          {error && (
            <p className="form-error" role="alert">
              <span aria-hidden="true">×</span> {error}
            </p>
          )}

          <button className="app-button app-button--primary login__submit" type="submit" disabled={busy || !email || !password || (signup && !name.trim())}>
            {busy ? (signup ? t("auth.signup.busy") : t("auth.signin.busy")) : signup ? t("auth.signup.submit") : t("auth.signin.submit")} <Icon name="arrow" size={16} />
          </button>

          <p className="login__fineprint">
            {signup ? t("auth.haveAccount") : t("auth.newHere")}{" "}
            <Link href={other}>{signup ? t("auth.signin.submit") : t("auth.createLink")}</Link> · <Link href="/">{t("auth.backToSite")}</Link>
          </p>
        </form>
      </section>
    </main>
  );
}

export const LoginForm = () => <AuthForm mode="login" />;
export const SignupForm = () => <AuthForm mode="signup" />;
