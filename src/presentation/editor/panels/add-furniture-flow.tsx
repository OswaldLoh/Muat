"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { Furniture, MountKind, Placement } from "@/domain/plan/plan";
import { PlacementPicker } from "./placement-picker";
import { formatDimensions } from "@/domain/shared/dimensions";
import { useI18n, useT } from "../../i18n/provider";
import { LOCALE_LABELS } from "../../i18n/locales";
import { Icon } from "../../ui/icon";
import { PoweredByHi3D, Status } from "../../ui/primitives";
import { api, ApiError, type ConceptDto, type LibraryItemDto, type ServiceStatusDto } from "../api";
import { ModelPreview } from "../scene/model-preview";
import { CatalogueStep } from "./catalogue-step";
import { editorStore, useEditor, type ItemGen } from "../store";

type Step = "methods" | "upload" | "describe" | "details" | "glb" | "library" | "catalogue" | "generating" | "review";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

type Form = { name: string; price: string; w: string; d: string; h: string; placement: Placement; mountKind: MountKind };
const emptyForm: Form = { name: "", price: "", w: "", d: "", h: "", placement: "floor", mountKind: "picture" };

const DESCRIBE_EXAMPLES = ["add.ex1", "add.ex2", "add.ex3", "add.ex4"] as const;
const DESCRIBE_MAX = 500;

const num = (v: string) => (v.trim() === "" ? NaN : Number(v));
const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/**
 * Add-furniture dialog: photo or screenshot → AI reads name, price and W × D × H → user confirms →
 * a true-size placeholder goes into the room at once → Hi3D builds the model in the background.
 */
export function AddFurnitureFlow({ status, onClose }: { status: ServiceStatusDto | null; onClose: () => void }) {
  const { t, locale } = useI18n();
  const projectId = useEditor((s) => s.projectId);
  const [chosenStep, setStep] = useState<Step>("methods");
  const [preview, setPreview] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  /** Where the item's image came from: an uploaded photo, or one generated from a description. */
  const [source, setSource] = useState<"photo" | "concept" | null>(null);
  const [note, setNote] = useState<{ kind: "ai" | "warn" | "pending" | "error"; text: string } | null>(null);
  const uploadRef = useRef<{ file: File; promise: Promise<string | null> } | null>(null);
  const [form, setForm] = useState<Form>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [placedId, setPlacedId] = useState<string | null>(null);
  const placed = useEditor((s) => (placedId ? s.plan.furniture.find((f) => f.id === placedId) : undefined));
  const job = useEditor((s) => (placed?.generationJobId ? s.jobs[placed.generationJobId] : undefined));
  const gen = useEditor((s) => (placedId ? s.itemGen[placedId] : undefined));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  // The placeholder turns into a model when the background poller attaches it.
  const step: Step = chosenStep === "generating" && placed?.modelUrl ? "review" : chosenStep;

  const dims = { w: num(form.w), d: num(form.d), h: num(form.h) };
  const dimsValid = [dims.w, dims.d, dims.h].every((v) => Number.isFinite(v) && v > 0);
  const set = (key: keyof Form) => (e: ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));

  /** Uploads (and reads) the photo in the background; the details form is usable meanwhile. */
  const startUpload = (file: File) => {
    const promise = (async (): Promise<string | null> => {
      setNote({ kind: "pending", text: t("add.up.uploading") });
      let url: string;
      try {
        url = (await api.uploadImage(file)).url;
      } catch (e) {
        setNote({ kind: "error", text: `${message(e, t("add.up.failed"))}.` });
        return null;
      }
      setImageUrl(url);
      if (!status?.llm) {
        setNote({ kind: "warn", text: t("add.up.noLlm") });
        return url;
      }
      setNote({ kind: "pending", text: t("add.up.reading") });
      try {
        const details = await api.extractListing(url);
        // Only fill fields the user hasn't typed into while we were reading.
        setForm((f) => ({
          ...f,
          name: f.name || details.name || "",
          price: f.price || (details.priceRM !== null ? String(details.priceRM) : ""),
          w: f.w || (details.dims.w !== null ? String(details.dims.w) : ""),
          d: f.d || (details.dims.d !== null ? String(details.dims.d) : ""),
          h: f.h || (details.dims.h !== null ? String(details.dims.h) : ""),
        }));
        const missing = [details.dims.w, details.dims.d, details.dims.h].some((v) => v === null);
        setNote(
          missing
            ? { kind: "warn", text: t("add.up.missing") }
            : { kind: "ai", text: t("add.up.found") },
        );
      } catch (e) {
        setNote({ kind: "warn", text: t("add.up.partial", { reason: message(e, t("add.up.readFailed")).replace(/^\w/, (c) => c.toLowerCase()) }) });
      }
      return url;
    })();
    uploadRef.current = { file, promise };
  };

  const readImage = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!IMAGE_TYPES.includes(file.type)) {
      setError(t("add.badType"));
      return;
    }
    setPreview(URL.createObjectURL(file));
    setImageUrl(null);
    setSource("photo");
    setForm(emptyForm);
    setStep("details");
    startUpload(file);
  };

  /** The shopper picked one of the generated images: continue exactly as with an uploaded photo. */
  const pickConcept = (concept: ConceptDto, url: string) => {
    const field = (v: number | null) => (v !== null ? String(v) : "");
    setPreview(url);
    setImageUrl(url);
    setSource("concept");
    uploadRef.current = null;
    setError(null);
    setForm((f) => ({ ...f, name: concept.name, price: "", w: field(concept.dims.w), d: field(concept.dims.d), h: field(concept.dims.h) }));
    const missing = [concept.dims.w, concept.dims.d, concept.dims.h].some((v) => v === null);
    setNote(
      missing
        ? { kind: "warn", text: t("add.concept.noSize") }
        : { kind: "ai", text: t("add.concept.found") },
    );
    setStep("details");
  };

  /** Asks Hi3D to build the model for a placed item; failures stay on the item with a reason. */
  const startGeneration = async (id: string, url: string) => {
    const store = editorStore.getState();
    if (!projectId) return;
    store.setItemGen(id, { status: "starting" });
    try {
      const started = await api.requestGeneration(projectId, [url]);
      store.setItemGen(id, null);
      store.setItemJob(id, started.id);
      store.setJob(started.id, { status: "pending", step: null });
    } catch (err) {
      store.setItemGen(id, { status: "error", reason: message(err, t("add.hi3dStartFailed")) });
    }
  };

  const place = async (e: FormEvent) => {
    e.preventDefault();
    if (!dimsValid) {
      setError(t("add.needDims"));
      return;
    }
    setError(null);
    // Usually done by now; if not, wait for the upload so the item keeps its photo.
    setBusy(true);
    const url = imageUrl ?? (uploadRef.current ? await uploadRef.current.promise : null);
    setBusy(false);
    const store = editorStore.getState();
    const price = num(form.price);
    const id = store.addItem({
      name: form.name || t("add.fallbackName"),
      dims,
      priceRM: Number.isFinite(price) && price >= 0 ? price : null,
      sourceImageUrl: url,
      placement: form.placement,
      mountKind: form.placement === "wall" ? form.mountKind : null,
    });
    if (!id) return;
    setPlacedId(id);

    if (!url || !status?.hi3d || !projectId) {
      store.notify(
        "info",
        uploadRef.current && !url
          ? t("add.placed.noUpload")
          : url && !status?.hi3d
            ? t("add.placed.noHi3d")
            : t("add.placed.box"),
      );
      onClose();
      return;
    }
    setStep("generating");
    void startGeneration(id, url);
  };

  return (
    <div className="flow-overlay" role="dialog" aria-modal="true" aria-label={t(`add.title.${step}`)}>
      <div className="flow-panel">
        <header className="flow-panel__header">
          <div>
            <span className="eyebrow">{t("add.eyebrow")}</span>
            <h2>{t(`add.title.${step}`)}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t("add.close")}>
            <Icon name="x" />
          </button>
        </header>

        {step === "methods" && (
          <div className={`method-grid method-grid--tiles${status?.imageGen ? " method-grid--five" : ""}`}>
            <button type="button" onClick={() => setStep("upload")}>
              <span>
                <Icon name="scan" size={25} />
              </span>
              <b>{t("add.m.photo")}</b>
              <small>{t("add.m.photo.sub")}</small>
            </button>
            {status?.imageGen && (
              <button type="button" onClick={() => setStep("describe")}>
                <span>
                  <Icon name="spark" size={25} />
                </span>
                <b>{t("add.m.describe")}</b>
                <small>{t("add.m.describe.sub")}</small>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setForm(emptyForm);
                setNote(null);
                setImageUrl(null);
                setPreview(null);
                setSource(null);
                setStep("details");
              }}
            >
              <span>
                <Icon name="measure" size={25} />
              </span>
              <b>{t("add.m.size")}</b>
              <small>{t("add.m.size.sub")}</small>
            </button>
            <button type="button" onClick={() => setStep("glb")}>
              <span>
                <Icon name="spark" size={25} />
              </span>
              <b>{t("add.m.glb")}</b>
              <small>{t("add.m.glb.sub")}</small>
            </button>
            <button type="button" onClick={() => setStep("library")}>
              <span>
                <Icon name="layers" size={25} />
              </span>
              <b>{t("add.m.library")}</b>
              <small>{t("add.m.library.sub")}</small>
            </button>
            <button type="button" onClick={() => setStep("catalogue")}>
              <span>
                <Icon name="move" size={25} />
              </span>
              <b>{t("add.m.catalogue")}</b>
              <small>{t("add.m.catalogue.sub")}</small>
            </button>
          </div>
        )}

        {step === "upload" && (
          <div className="upload-step">
            <label className="upload-drop">
              <input type="file" accept={IMAGE_TYPES.join(",")} onChange={(e) => readImage(e.target.files?.[0])} />
              <span>
                <Icon name="scan" size={30} />
              </span>
              <b>{t("add.drop.title")}</b>
              <p>{t("add.drop.sub")}</p>
              <small>{t("add.drop.types")}</small>
              {error && <p className="form-error">{error}</p>}
            </label>
            <div className="photo-tips">
              <b>{t("add.tips")}</b>
              <span>{t("add.tip1")}</span>
              <span>{t("add.tip2")}</span>
              <span>{t("add.tip3")}</span>
            </div>
          </div>
        )}

        {step === "describe" && <DescribeStep hi3d={Boolean(status?.hi3d)} onUse={pickConcept} />}

        {step === "details" && (
          <form className="details-step" onSubmit={place}>
            <div className="source-preview">
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt={source === "concept" ? t("add.alt.concept") : t("add.alt.photo")} />
              ) : (
                <div className="source-placeholder">
                  <Icon name="measure" size={30} />
                </div>
              )}
              <span>
                {!preview
                  ? t("add.src.none")
                  : source === "concept"
                    ? t("add.src.concept")
                    : note?.kind === "error"
                    ? t("add.src.failed")
                    : imageUrl
                      ? t("add.src.done")
                      : t("add.src.uploading")}
              </span>
            </div>
            <div className="details-form">
              {note && (
                <div className={`ai-note ai-note--${note.kind}`} aria-live="polite">
                  {note.kind === "pending" ? <span className="spinner spinner--small" aria-hidden="true" /> : <Icon name={note.kind === "ai" ? "spark" : note.kind === "error" ? "x" : "measure"} size={17} />}
                  <div>
                    <b>
                      {note.kind === "ai"
                        ? t("add.note.ai")
                        : note.kind === "pending"
                          ? t("add.note.pending")
                          : note.kind === "error"
                            ? t("add.note.error")
                            : t("add.note.warn")}
                    </b>
                    <p>{note.text}</p>
                    {note.kind === "error" && preview && (
                      <button type="button" className="note-action" onClick={() => uploadRef.current && startUpload(uploadRef.current.file)}>
                        {t("add.note.retry")}
                      </button>
                    )}
                  </div>
                </div>
              )}
              <label>
                <span>{t("add.f.name")}</span>
                <input value={form.name} onChange={set("name")} placeholder={t("add.f.namePh")} required />
              </label>
              <label>
                <span>{t("add.f.price")}</span>
                <input value={form.price} onChange={set("price")} inputMode="decimal" />
              </label>
              <div className="dimensions">
                <span>{t("add.f.dims")}</span>
                <div>
                  <label>
                    <small>W</small>
                    <input value={form.w} onChange={set("w")} inputMode="decimal" aria-label={t("add.f.w")} required />
                  </label>
                  <b>×</b>
                  <label>
                    <small>D</small>
                    <input value={form.d} onChange={set("d")} inputMode="decimal" aria-label={t("add.f.d")} required />
                  </label>
                  <b>×</b>
                  <label>
                    <small>H</small>
                    <input value={form.h} onChange={set("h")} inputMode="decimal" aria-label={t("add.f.h")} required />
                  </label>
                </div>
              </div>
              <PlacementPicker placement={form.placement} kind={form.mountKind} onChange={(placement, mountKind) => setForm((f) => ({ ...f, placement, mountKind }))} />
              {error && <p className="form-error">{error}</p>}
              <button className="flow-primary" type="submit" disabled={busy}>
                {busy ? t("add.f.finishing") : preview && note?.kind !== "error" && status?.hi3d ? t("add.f.placeBuild") : t("add.f.placeBox")}{" "}
                <Icon name="arrow" />
              </button>
              {preview && !status?.hi3d && (
                <p className="flow-hint">{t("add.f.noHi3d")}</p>
              )}
              {preview && status?.hi3d && note?.kind !== "error" && <p className="flow-hint">{t("add.f.boxNow")}</p>}
              <PoweredByHi3D className="flow-powered" size={14} />
            </div>
          </form>
        )}

        {step === "generating" && placed && (
          <GeneratingStep
            item={placed}
            preview={preview}
            sourceLabel={source === "concept" ? t("add.srcLabel.concept") : t("add.srcLabel.photo")}
            job={job}
            gen={gen}
            onRetry={placed.sourceImageUrl ? () => startGeneration(placed.id, placed.sourceImageUrl!) : undefined}
            onKeepWorking={onClose}
            onAttachGlb={() => setStep("glb")}
          />
        )}

        {step === "review" && placed && (
          <div className="review-step">
            <div className="review-model review-model--live">
              <span className="review-badge">
                <Icon name="check" size={13} /> {t("add.rev.placed")}
              </span>
              <ModelPreview url={placed.modelUrl} dims={placed.dims} />
              <small>{t("add.rev.drag")}</small>
            </div>
            <div className="review-copy">
              <span className="eyebrow">{t("add.rev.eyebrow")}</span>
              <h3>{placed.name}</h3>
              <p>
                {placed.priceRM !== null ? `RM ${placed.priceRM.toLocaleString(LOCALE_LABELS[locale].dateLocale)} · ` : ""}
                {formatDimensions(placed.dims)}
              </p>
              <div className="model-check">
                <Status type="fits">{t("add.rev.matched")}</Status>
                <span>{t("add.rev.stretched")}</span>
              </div>
              <button className="flow-primary" type="button" onClick={onClose}>
                {t("add.rev.ok")} <Icon name="arrow" />
              </button>
              <button
                className="flow-secondary"
                type="button"
                onClick={() => {
                  editorStore.getState().select({ kind: "furniture", id: placed.id });
                  onClose();
                }}
              >
                {t("add.rev.edit")}
              </button>
            </div>
          </div>
        )}

        {step === "glb" && <GlbStep attachTo={placed ?? null} initial={form} onDone={onClose} />}

        {step === "library" && <LibraryStep onDone={onClose} />}
        {step === "catalogue" && <CatalogueStep onDone={onClose} />}
      </div>
    </div>
  );
}

function GeneratingStep({
  item,
  preview,
  sourceLabel,
  job,
  gen,
  onRetry,
  onKeepWorking,
  onAttachGlb,
}: {
  item: Furniture;
  preview: string | null;
  sourceLabel: string;
  job: ReturnType<typeof editorStore.getState>["jobs"][string] | undefined;
  gen: ItemGen | undefined;
  onRetry?: () => void;
  onKeepWorking: () => void;
  onAttachGlb: () => void;
}) {
  const t = useT();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const failed = job?.status === "failed" || gen?.status === "error";
  const reason = gen?.status === "error" ? gen.reason : job?.status === "failed" ? job.reason : "";
  const stepText =
    gen?.status === "starting" ? t("add.gen.sending") : job?.status === "pending" ? job.step ?? t("add.gen.starting") : failed ? t("add.gen.failedStep") : t("add.gen.starting");

  return (
    <div className="generation-step">
      <div className="generation-visual">
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" />
        )}
        <div className="generation-wire">
          <span />
          <i />
          <i />
        </div>
        {!failed && <div className="generation-scanline generation-scanline--loop" />}
      </div>
      <div className="generation-copy">
        <div className="generation-count" aria-live="polite">
          {seconds}
          <small>s</small>
        </div>
        <h3>{failed ? t("add.gen.failedTitle", { name: item.name }) : t("add.gen.workingTitle", { name: item.name })}</h3>
        <p>
          {failed
            ? t("add.gen.failedBody", { reason })
            : t("add.gen.body")}
        </p>
        {!failed && (
          <div className="progress-track progress-track--indeterminate">
            <span />
          </div>
        )}
        <ul>
          <li className="done">
            <span />
            {sourceLabel} <b>{t("add.gen.done")}</b>
          </li>
          <li className="done">
            <span />
            {t("add.gen.sizeOk", { dims: formatDimensions(item.dims) })} <b>{t("add.gen.done")}</b>
          </li>
          <li className={failed ? "" : "active"}>
            <span />
            {stepText} <b>{failed ? t("add.gen.failed") : t("add.gen.working")}</b>
          </li>
          <li>
            <span />
            {t("add.gen.scale", { dims: formatDimensions(item.dims) })} <b>{t("add.gen.waiting")}</b>
          </li>
        </ul>
        <div className="flow-actions">
          {failed && (
            <button className="flow-secondary" type="button" onClick={onAttachGlb}>
              {t("add.gen.attachGlb")}
            </button>
          )}
          {failed && onRetry && (
            <button className="flow-secondary" type="button" onClick={onRetry}>
              {t("add.gen.retry")}
            </button>
          )}
          <button className="flow-primary" type="button" onClick={onKeepWorking}>
            {failed ? t("add.gen.keepBox") : t("add.gen.keep")} <Icon name="arrow" />
          </button>
        </div>
        <PoweredByHi3D className="flow-powered" size={14} />
      </div>
    </div>
  );
}

/**
 * Text to image: the shopper describes the item, the server draws 2 product shots (Nano Banana),
 * and the chosen one continues like an uploaded photo. Nothing goes to Hi3D until one is picked.
 */
function DescribeStep({ hi3d, onUse }: { hi3d: boolean; onUse: (concept: ConceptDto, imageUrl: string) => void }) {
  const t = useT();
  const [prompt, setPrompt] = useState("");
  const [concept, setConcept] = useState<ConceptDto | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!busy) return;
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [busy]);

  const generate = async (e: FormEvent) => {
    e.preventDefault();
    if (prompt.trim().length < 3) return setError(t("add.d.short"));
    setError(null);
    setSeconds(0);
    setBusy(true);
    try {
      const result = await api.generateConcept(prompt);
      setConcept(result);
      setChosen(result.imageUrls[0] ?? null);
    } catch (err) {
      setError(message(err, t("add.d.failed")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="describe-step">
      <form className="describe-form" onSubmit={generate}>
        <label>
          <span>{t("add.d.q")}</span>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            maxLength={DESCRIBE_MAX}
            rows={5}
            placeholder={t("add.d.ph")}
            disabled={busy}
          />
          <small className="describe-count">
            {prompt.length}/{DESCRIBE_MAX}
          </small>
        </label>
        <div className="describe-examples" aria-label={t("add.d.examples")}>
          {DESCRIBE_EXAMPLES.map((example) => (
            <button type="button" key={example} onClick={() => setPrompt(t(example))} disabled={busy}>
              {t(example)}
            </button>
          ))}
        </div>
        {error && <p className="form-error">{error}</p>}
        <button className="flow-primary" type="submit" disabled={busy || prompt.trim().length < 3}>
          {busy ? t("add.d.drawing") : concept ? t("add.d.again") : t("add.d.draw")} <Icon name="spark" />
        </button>
        <p className="flow-hint">{t("add.d.hint")}</p>
      </form>

      <div className="concept-panel" aria-live="polite">
        {busy ? (
          <div className="concept-empty">
            <span className="spinner" aria-hidden="true" />
            <b>{t(concept ? "add.d.busyNew" : "add.d.busy", { n: seconds })}</b>
            <p>{t("add.d.usually")}</p>
          </div>
        ) : concept && concept.imageUrls.length > 0 ? (
          <>
            <div className="concept-options" role="radiogroup" aria-label={t("add.d.generated")}>
              {concept.imageUrls.map((url, i) => (
                <button
                  type="button"
                  key={url}
                  role="radio"
                  aria-checked={chosen === url}
                  aria-label={t("add.d.option", { n: i + 1 })}
                  className="concept-option"
                  onClick={() => setChosen(url)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={t("add.d.optionAlt", { name: concept.name, n: i + 1 })} />
                  <span>{chosen === url ? <Icon name="check" size={13} /> : i + 1}</span>
                </button>
              ))}
            </div>
            {concept.imageUrls.length === 1 && <p className="flow-hint">{t("add.d.one")}</p>}
            <button className="flow-primary" type="button" disabled={!chosen} onClick={() => chosen && onUse(concept, chosen)}>
              {hi3d ? t("add.d.useConfirm") : t("add.d.use")} <Icon name="arrow" />
            </button>
          </>
        ) : (
          <div className="concept-empty">
            <Icon name="spark" size={28} />
            <b>{t("add.d.empty")}</b>
            <p>{t("add.d.emptyBody")}</p>
          </div>
        )}
      </div>
    </div>
  );
}

/** Manual path for Hi3D Agent exports (or a seller's model): upload a .glb, scaled to the size given. */
function GlbStep({ attachTo, initial, onDone }: { attachTo: Furniture | null; initial: Form; onDone: () => void }) {
  const t = useT();
  const [form, setForm] = useState<Form>(initial);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof Form) => (e: ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const dims = { w: num(form.w), d: num(form.d), h: num(form.h) };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return setError(t("add.g.choose"));
    if (!attachTo && ![dims.w, dims.d, dims.h].every((v) => Number.isFinite(v) && v > 0)) {
      return setError(t("add.g.needDims"));
    }
    setBusy(true);
    setError(null);
    try {
      const { modelUrl } = await api.uploadModel(file);
      const store = editorStore.getState();
      if (attachTo) store.attachItemModel(attachTo.id, modelUrl);
      else {
        const price = num(form.price);
        store.addItem({
          name: form.name || file.name.replace(/\.glb$/i, ""),
          dims,
          modelUrl,
          priceRM: Number.isFinite(price) ? price : null,
          placement: form.placement,
          mountKind: form.placement === "wall" ? form.mountKind : null,
            });
      }
      store.notify("info", t("add.g.placed"));
      onDone();
    } catch (err) {
      setError(message(err, t("insp.uploadFailed")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="glb-step" onSubmit={submit}>
      <label className="upload-drop upload-drop--compact">
        <input type="file" accept=".glb,model/gltf-binary" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <span>
          <Icon name="spark" size={26} />
        </span>
        <b>{file ? file.name : t("add.g.chooseLabel")}</b>
        <p>{t("add.g.export")}</p>
      </label>
      <div className="details-form">
        {attachTo ? (
          <p className="flow-hint">
            {t("add.g.replaces", { name: attachTo.name, dims: formatDimensions(attachTo.dims) })}
          </p>
        ) : (
          <>
            <label>
              <span>{t("add.f.name")}</span>
              <input value={form.name} onChange={set("name")} placeholder={t("add.g.namePh")} />
            </label>
            <label>
              <span>{t("add.f.price")}</span>
              <input value={form.price} onChange={set("price")} inputMode="decimal" />
            </label>
            <div className="dimensions">
              <span>{t("add.g.realSize")}</span>
              <div>
                <label>
                  <small>W</small>
                  <input value={form.w} onChange={set("w")} inputMode="decimal" aria-label={t("add.f.w")} required />
                </label>
                <b>×</b>
                <label>
                  <small>D</small>
                  <input value={form.d} onChange={set("d")} inputMode="decimal" aria-label={t("add.f.d")} required />
                </label>
                <b>×</b>
                <label>
                  <small>H</small>
                  <input value={form.h} onChange={set("h")} inputMode="decimal" aria-label={t("add.f.h")} required />
                </label>
              </div>
            </div>
            <PlacementPicker placement={form.placement} kind={form.mountKind} onChange={(placement, mountKind) => setForm((f) => ({ ...f, placement, mountKind }))} />
          </>
        )}
        {error && <p className="form-error">{error}</p>}
        <button className="flow-primary" type="submit" disabled={busy}>
          {busy ? t("add.g.uploading") : attachTo ? t("add.g.attach") : t("add.g.place")} <Icon name="arrow" />
        </button>
      </div>
    </form>
  );
}


/** The furniture library (items from all of the user's rooms), de-duplicated, ready to reuse. */
function LibraryStep({ onDone }: { onDone: () => void }) {
  const t = useT();
  const [items, setItems] = useState<LibraryItemDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    api
      .listFurniture()
      .then((library) => {
        // Older copies of one product (same model, or same name and size) show once.
        const seen = new Map<string, LibraryItemDto>();
        for (const item of library) {
          const key = item.modelUrl ?? `${item.name}|${item.dims.w}|${item.dims.d}|${item.dims.h}`;
          if (!seen.has(key)) seen.set(key, item);
        }
        setItems([...seen.values()].sort((a, b) => Number(Boolean(b.modelUrl)) - Number(Boolean(a.modelUrl))));
      })
      .catch((e) => setError(message(e, t("add.l.failed"))));
  }, [t]);

  return (
    <div className="library-step">
      {error && <p className="form-error">{error}</p>}
      {!items && !error && <p className="flow-hint">{t("add.l.loading")}</p>}
      {items && items.length === 0 && <p className="flow-hint">{t("add.l.empty")}</p>}
      <div className="library-grid">
        {(items ?? []).map((item) => (
          <button
            type="button"
            key={item.id}
            onClick={() => {
              const { name, dims, modelUrl, sourceImageUrl, sellerUrl, priceRM } = item;
              // itemId links the new placement to this library entry, so the 3D model is shared, not copied.
              // The Hi3D job id is left out on purpose: without a model it would show as "generating".
              editorStore.getState().addItem({ name, dims, modelUrl, sourceImageUrl, sellerUrl, priceRM, itemId: item.id });
              onDone();
            }}
          >
            <div className="library-thumb">
              {item.sourceImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.sourceImageUrl} alt="" />
              ) : (
                <Icon name="layers" size={22} />
              )}
            </div>
            <b>{item.name}</b>
            <small>{formatDimensions(item.dims)}</small>
            <Status type={item.modelUrl ? "fits" : "tight"}>{item.modelUrl ? t("add.l.model") : t("add.l.box")}</Status>
            {item.usedIn && <small className="library-room">{t("add.l.from", { room: item.usedIn })}</small>}
          </button>
        ))}
      </div>
    </div>
  );
}
