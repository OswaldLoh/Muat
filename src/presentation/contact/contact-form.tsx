"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Lines } from "../i18n/lines";
import { useT } from "../i18n/provider";
import { Brand, LanguageSwitch } from "../ui/primitives";

const TOPICS = ["showroom", "seller", "other"] as const;
type Topic = (typeof TOPICS)[number];

/** Contact form for the showroom plan and sales questions. Design stage: it shows the confirmation but sends nothing yet. */
export function ContactForm() {
  const t = useT();
  const asked = useSearchParams().get("topic");
  const [topic, setTopic] = useState<Topic>(TOPICS.includes(asked as Topic) ? (asked as Topic) : "showroom");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !/^\S+@\S+\.\S+$/.test(email.trim()) || message.trim().length < 5) return setError(t("contact.invalid"));
    setError(null);
    setSent(true);
  };

  return (
    <main className="login">
      <section className="login__aside" aria-hidden="true">
        <Brand inverse />
        <div className="login__quote">
          <span className="section-index">{t("contact.aside.index")}</span>
          <p>{t("contact.aside.body")}</p>
        </div>
      </section>
      <section className="login__main">
        {sent ? (
          <div className="login__form" role="status">
            <div className="login__lang">
              <LanguageSwitch />
            </div>
            <span className="eyebrow">{t("contact.eyebrow")}</span>
            <h1>{t("contact.sent.title")}</h1>
            <p className="login__lead">{t("contact.sent.body", { email: email.trim() })}</p>
            <Link className="app-button app-button--primary" href="/">
              {t("contact.back")}
            </Link>
          </div>
        ) : (
          <form className="login__form" onSubmit={submit} noValidate>
            <div className="login__lang">
              <LanguageSwitch />
            </div>
            <span className="eyebrow">{t("contact.eyebrow")}</span>
            <h1>
              <Lines text={t("contact.title")} />
            </h1>
            <p className="login__lead">{t("contact.lead")}</p>
            <label>
              <span>{t("contact.topic")}</span>
              <select value={topic} onChange={(e) => setTopic(e.target.value as Topic)}>
                {TOPICS.map((k) => (
                  <option key={k} value={k}>
                    {t(`contact.topic.${k}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{t("auth.name")}</span>
              <input type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required autoFocus />
            </label>
            <label>
              <span>{t("auth.email")}</span>
              <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} required />
            </label>
            <label>
              <span>{t("contact.message")}</span>
              <textarea rows={5} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} required />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="app-button app-button--primary" type="submit">
              {t("contact.submit")}
            </button>
            <p className="login__fineprint">
              <Link href="/">{t("contact.back")}</Link>
            </p>
          </form>
        )}
      </section>
    </main>
  );
}
