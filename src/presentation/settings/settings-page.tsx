"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { ProductSidebar } from "../app-home/product-sidebar";
import { Icon } from "../ui/icon";
import { AppLogo } from "../ui/primitives";

type Quality = "cheapest" | "balanced" | "best";
type KeyStatus = { ok: true; secureStorage: boolean; hi3d: boolean; llm: boolean; quality: Quality; devServer: boolean };

const QUALITIES: { id: Quality; label: string; credits: number; note: string }[] = [
  { id: "cheapest", label: "Cheapest", credits: 15, note: "Low-detail textures, flat materials. Fine for checking fit." },
  { id: "balanced", label: "Balanced", credits: 20, note: "Good textures, flat materials." },
  { id: "best", label: "Best", credits: 25, note: "Good textures with realistic materials." },
];
type Result = { ok: true; restarted?: boolean } | { ok: false; error: string };

/** Provided by electron/preload.cjs. Absent in a normal browser. */
type MuatDesktop = {
  getKeyStatus: () => Promise<KeyStatus | { ok: false; error: string }>;
  saveKeys: (keys: { HI3D_ACCESS_KEY?: string; HI3D_SECRET_KEY?: string; LLM_API_KEY?: string; HI3D_QUALITY?: Quality }) => Promise<Result>;
  clearKeys: () => Promise<Result>;
};

const desktop = (): MuatDesktop | null => (window as unknown as { muatDesktop?: MuatDesktop }).muatDesktop ?? null;
const noSubscribe = () => () => {};
/** undefined while the server prerenders (window unknown), then the bridge or null in a plain browser. */
const useBridge = () => useSyncExternalStore(noSubscribe, desktop, () => undefined);

/** Where the desktop app keeps its third-party keys. They are encrypted by the main process and never sent through Muat's own API. */
export function SettingsPage() {
  const bridge = useBridge();
  const [status, setStatus] = useState<KeyStatus | null>(null);
  const [accessKey, setAccessKey] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [llmKey, setLlmKey] = useState("");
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
    await finish(result, result.ok && result.restarted === false ? "Saved. Restart the app to use the new keys." : "Saved and applied.");
  };

  const clear = async () => {
    if (!bridge || !window.confirm("Remove all saved keys from this computer?")) return;
    setBusy(true);
    setError(null);
    setSaved(null);
    await finish(await bridge.clearKeys(), "All keys removed.");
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
            <span className="section-index">SETTINGS</span>
            <h1>Connections</h1>
            <p className="settings__lead">
              Keys for the services that build 3D models and read furniture sizes. They are encrypted on this computer and are not included in the installer.
            </p>

            {bridge === undefined && <p className="settings__lead">Loading…</p>}

            {bridge === null && (
              <div className="settings__card" role="note">
                <b>Available in the desktop app</b>
                <p>
                  In the browser version, set <code>HI3D_ACCESS_KEY</code>, <code>HI3D_SECRET_KEY</code> and <code>LLM_API_KEY</code> in <code>.env.local</code> and restart the dev
                  server.
                </p>
              </div>
            )}

            {bridge && (
              <form className="settings__card" onSubmit={save} noValidate>
                <div className="settings__status">
                  <span className={status?.hi3d ? "settings__dot settings__dot--on" : "settings__dot"} aria-hidden="true" />
                  Hi3D 3D generation: <b>{status ? (status.hi3d ? "connected" : "not set") : "…"}</b>
                  <span className={status?.llm ? "settings__dot settings__dot--on" : "settings__dot"} aria-hidden="true" />
                  Size reading (Anthropic): <b>{status ? (status.llm ? "connected" : "not set") : "…"}</b>
                </div>

                {status && !status.secureStorage && (
                  <p className="form-error" role="alert">
                    Secure storage is not available on this computer, so keys cannot be saved.
                  </p>
                )}

                <label>
                  <span>Hi3D access key</span>
                  <input type="password" autoComplete="off" spellCheck={false} value={accessKey} onChange={(e) => setAccessKey(e.target.value)} placeholder={status?.hi3d ? "Saved. Leave blank to keep" : ""} />
                </label>
                <label>
                  <span>Hi3D secret key</span>
                  <input type="password" autoComplete="off" spellCheck={false} value={secretKey} onChange={(e) => setSecretKey(e.target.value)} placeholder={status?.hi3d ? "Saved. Leave blank to keep" : ""} />
                </label>
                <label>
                  <span>Anthropic API key (optional)</span>
                  <input type="password" autoComplete="off" spellCheck={false} value={llmKey} onChange={(e) => setLlmKey(e.target.value)} placeholder={status?.llm ? "Saved. Leave blank to keep" : ""} />
                </label>

                <label>
                  <span>3D model quality</span>
                  <select value={chosen} onChange={(e) => setQuality(e.target.value as Quality)}>
                    {QUALITIES.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.label} · about {q.credits} credits (≈ US${(q.credits * 0.02).toFixed(2)}) per model
                      </option>
                    ))}
                  </select>
                  <small className="settings__hint">{QUALITIES.find((q) => q.id === chosen)?.note} Muat shrinks every model to 30,000 triangles and 1024 px textures, so this mostly changes cost.</small>
                </label>

                <p className="settings__hint">
                  Each Hi3D generation costs credits on your Hi3D account. The photo you upload is sent to Hi3D, and with an Anthropic key, listing photos are sent to Anthropic.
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
                    {busy ? "Applying…" : "Save settings"}
                  </button>
                  <button className="app-button app-button--secondary" type="button" onClick={clear} disabled={busy || !(status?.hi3d || status?.llm)}>
                    Remove saved keys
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
