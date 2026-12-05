"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { ProductSidebar } from "../app-home/product-sidebar";
import { useT } from "../i18n/provider";
import { Icon } from "../ui/icon";
import { AppLogo } from "../ui/primitives";

type Quality = "cheapest" | "balanced" | "best";
type KeyStatus = { ok: true; secureStorage: boolean; hi3d: boolean; llm: boolean; share: boolean; webEmail: string | null; webUrl: string; quality: Quality; devServer: boolean };

const QUALITIES: { id: Quality; credits: number }[] = [
  { id: "cheapest", credits: 15 },
  { id: "balanced", credits: 20 },
  { id: "best", credits: 25 },
];
type Result = { ok: true; restarted?: boolean } | { ok: false; error: string };

/** Provided by electron/preload.cjs. Absent in a normal browser. */
type MuatDesktop = {
  getKeyStatus: () => Promise<KeyStatus | { ok: false; error: string }>;
  saveKeys: (keys: { HI3D_ACCESS_KEY?: string; HI3D_SECRET_KEY?: string; LLM_API_KEY?: string; HI3D_QUALITY?: Quality }) => Promise<Result>;
  clearKeys: () => Promise<Result>;
  saveWebAccount: (account: { token: string; email: string }) => Promise<Result>;
  forgetWebAccount: () => Promise<Result>;
};

const desktop = (): MuatDesktop | null => (window as unknown as { muatDesktop?: MuatDesktop }).muatDesktop ?? null;
const noSubscribe = () => () => {};
/** undefined while the server prerenders (window unknown), then the bridge or null in a plain browser. */
const useBridge = () => useSyncExternalStore(noSubscribe, desktop, () => undefined);

/** Where the desktop app keeps its third-party keys. They are encrypted by the main process and never sent through Muat's own API. */
export function SettingsPage() {
  const t = useT();
  const bridge = useBridge();
  const router = useRouter();
  const [status, setStatus] = useState<KeyStatus | null>(null);
  const [accessKey, setAccessKey] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [llmKey, setLlmKey] = useState("");
  const [webEmail, setWebEmail] = useState("");
  const [webPassword, setWebPassword] = useState("");
  const [webError, setWebError] = useState<string | null>(null);
  const [webBusy, setWebBusy] = useState(false);
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [quality, setQuality] = useState<Quality | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const refresh = useCallback(async (api: MuatDesktop) => {
    const result = await api.getKeyStatus();
    if (result.ok) setStatus(result);
    else setError(result.error);
  }, []);

  useEffect(() => {
    if (!bridge) return;
    let live = true;
    void bridge.getKeyStatus().then((result) => {
      if (!live) return;
      if (result.ok) setStatus(result);
      else setError(result.error);
    });
    return () => {
      live = false;
    };
  }, [bridge]);

  const finish = async (result: Result, message: string) => {
    if (!result.ok) {
      setError(result.error);
      setBusy(false);
      return;
    }
    setAccessKey("");
    setSecretKey("");
    setLlmKey("");
    setQuality(null);
    setSaved(message);
    if (bridge) await refresh(bridge);
    setBusy(false);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!bridge) return;
    setBusy(true);
    setError(null);
    setSaved(null);
    const result = await bridge.saveKeys({ HI3D_ACCESS_KEY: accessKey, HI3D_SECRET_KEY: secretKey, LLM_API_KEY: llmKey, HI3D_QUALITY: quality ?? undefined });
    await finish(result, result.ok && result.restarted === false ? t("settings.saved.restart") : t("settings.saved.applied"));
  };

  const clear = async () => {
    if (!bridge || !window.confirm(t("settings.confirmClear"))) return;
    setBusy(true);
    setError(null);
    setSaved(null);
    await finish(await bridge.clearKeys(), t("settings.saved.removed"));
  };

  const signInToWeb = async (e: FormEvent) => {
    e.preventDefault();
    if (!bridge) return;
    setWebBusy(true);
    setWebError(null);
    setSaved(null);
    try {
      const response = await fetch("/api/web/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: webEmail, password: webPassword }) });
      const body = (await response.json().catch(() => null)) as { token?: string; email?: string; error?: string } | null;
      if (!response.ok || !body?.token || !body.email) throw new Error(body?.error ?? t("settings.web.failed"));
      const result = await bridge.saveWebAccount({ token: body.token, email: body.email });
      if (!result.ok) throw new Error(result.error);
      setWebPassword("");
      setWebEmail("");
      setSaved(t("settings.web.done"));
      await refresh(bridge);
    } catch (err) {
      setWebError(err instanceof Error ? err.message : t("settings.web.failed"));
    }
    setWebBusy(false);
  };

  const signOutOfWeb = async () => {
    if (!bridge) return;
    setWebBusy(true);
    setWebError(null);
    const result = await bridge.forgetWebAccount();
    if (!result.ok) setWebError(result.error);
    else await refresh(bridge);
    setWebBusy(false);
  };

  const chosen = quality ?? status?.quality ?? "best";
  const dirty = Boolean(accessKey || secretKey || llmKey || (quality && quality !== status?.quality));

  return (
    <main className="product-home">
      <ProductSidebar active="settings" />
      <section className="home-main">
        <header className="home-topbar">
          <div className="home-mobile-brand">
            <AppLogo />
          </div>
        </header>
        <div className="home-content">
          <div className="settings">
            <span className="section-index">{t("settings.index")}</span>
            <h1>{t("settings.title")}</h1>
            <p className="settings__lead">
              {t("settings.lead")}
            </p>

            {bridge === undefined && <p className="settings__lead">{t("settings.loading")}</p>}

            {bridge === null && (
              <div className="settings__card" role="note">
                <b>{t("settings.desktopOnly")}</b>
                <p>
                  {t("settings.desktopOnly.body", { a: "HI3D_ACCESS_KEY", b: "HI3D_SECRET_KEY", c: "LLM_API_KEY", file: ".env.local" })}
                </p>
              </div>
            )}

            <div className="settings__card">
              <b>{t("settings.open.title")}</b>
              <p>{t("settings.open.body")}</p>
              <form
                className="settings__row"
                onSubmit={(e) => {
                  e.preventDefault();
                  const token = link.trim().match(/\/shared\/([A-Za-z0-9-]{8,80})\/?(?:[?#].*)?$/)?.[1];
                  if (!token) return setLinkError(t("settings.open.invalid"));
                  router.push(`/shared/${token}`);
                }}
              >
                <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://muat3d.vercel.app/shared/…" aria-label={t("settings.open.aria")} />
                <button className="app-button app-button--secondary" type="submit" disabled={!link.trim()}>
                  {t("settings.open.cta")}
                </button>
              </form>
              {linkError && <p className="form-error">{linkError}</p>}
            </div>

            {bridge && (
              <div className="settings__card">
                <b>{t("settings.web.title")}</b>
                {status?.share ? (
                  <>
                    <p>
                      {t("settings.web.signedIn", { url: status.webUrl, email: status.webEmail ?? "" })}
                    </p>
                    <div className="settings__actions">
                      <button className="app-button app-button--secondary" type="button" onClick={signOutOfWeb} disabled={webBusy}>
                        {t("settings.web.signOut")}
                      </button>
                    </div>
                  </>
                ) : (
                  <form onSubmit={signInToWeb} noValidate>
                    <p>
                      {t("settings.web.signIn.body", { url: status?.webUrl ?? t("settings.web.theWeb") })}{" "}
                      {status && (
                        <a href={`${status.webUrl}/signup`} target="_blank" rel="noreferrer">
                          {t("settings.web.create")}
                        </a>
                      )}
                    </p>
                    <label>
                      <span>{t("settings.web.email")}</span>
                      <input type="email" autoComplete="off" value={webEmail} onChange={(e) => setWebEmail(e.target.value)} />
                    </label>
                    <label>
                      <span>{t("settings.web.password")}</span>
                      <input type="password" autoComplete="off" value={webPassword} onChange={(e) => setWebPassword(e.target.value)} />
                      <small className="settings__hint">{t("settings.web.hint")}</small>
                    </label>
                    <div className="settings__actions">
                      <button className="app-button app-button--primary" type="submit" disabled={webBusy || !webEmail || !webPassword || status?.secureStorage === false}>
                        {webBusy ? t("settings.web.submitting") : t("settings.web.submit")}
                      </button>
                    </div>
                  </form>
                )}
                {webError && (
                  <p className="form-error" role="alert">
                    <span aria-hidden="true">×</span> {webError}
                  </p>
                )}
              </div>
            )}

            {bridge && (
              <form className="settings__card" onSubmit={save} noValidate>
                <div className="settings__status">
                  <span className={status?.hi3d ? "settings__dot settings__dot--on" : "settings__dot"} aria-hidden="true" />
                  {t("settings.status.hi3d")} <b>{status ? (status.hi3d ? t("settings.status.on") : t("settings.status.off")) : "…"}</b>
                  <span className={status?.llm ? "settings__dot settings__dot--on" : "settings__dot"} aria-hidden="true" />
                  {t("settings.status.llm")} <b>{status ? (status.llm ? t("settings.status.on") : t("settings.status.off")) : "…"}</b>
                </div>

                {status && !status.secureStorage && (
                  <p className="form-error" role="alert">
                    {t("settings.noSecure")}
                  </p>
                )}

                <label>
                  <span>{t("settings.key.access")}</span>
                  <input type="password" autoComplete="off" spellCheck={false} value={accessKey} onChange={(e) => setAccessKey(e.target.value)} placeholder={status?.hi3d ? t("settings.key.saved") : ""} />
                </label>
                <label>
                  <span>{t("settings.key.secret")}</span>
                  <input type="password" autoComplete="off" spellCheck={false} value={secretKey} onChange={(e) => setSecretKey(e.target.value)} placeholder={status?.hi3d ? t("settings.key.saved") : ""} />
                </label>
                <label>
                  <span>{t("settings.key.llm")}</span>
                  <input type="password" autoComplete="off" spellCheck={false} value={llmKey} onChange={(e) => setLlmKey(e.target.value)} placeholder={status?.llm ? t("settings.key.saved") : ""} />
                </label>

                <label>
                  <span>{t("settings.quality")}</span>
                  <select value={chosen} onChange={(e) => setQuality(e.target.value as Quality)}>
                    {QUALITIES.map((q) => (
                      <option key={q.id} value={q.id}>
                        {t("settings.quality.option", { label: t(`settings.quality.${q.id}`), credits: q.credits, usd: (q.credits * 0.02).toFixed(2) })}
                      </option>
                    ))}
                  </select>
                  <small className="settings__hint">{t("settings.quality.hint", { note: t(`settings.quality.${chosen}.note`) })}</small>
                </label>

                <p className="settings__hint">
                  {t("settings.privacy")}
                </p>

                {error && (
                  <p className="form-error" role="alert">
                    <span aria-hidden="true">×</span> {error}
                  </p>
                )}
                {saved && (
                  <p className="settings__saved" role="status">
                    <Icon name="check" size={14} /> {saved}
                  </p>
                )}

                <div className="settings__actions">
                  <button className="app-button app-button--primary" type="submit" disabled={busy || !dirty || status?.secureStorage === false}>
                    {busy ? t("settings.applying") : t("settings.save")}
                  </button>
                  <button className="app-button app-button--secondary" type="button" onClick={clear} disabled={busy || !(status?.hi3d || status?.llm)}>
                    {t("settings.clear")}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
