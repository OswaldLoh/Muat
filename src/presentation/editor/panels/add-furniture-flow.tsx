"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { Furniture, MountKind, Placement } from "@/domain/plan/plan";
import { PlacementPicker } from "./placement-picker";
import { formatDimensions } from "@/domain/shared/dimensions";
import { Icon } from "../../ui/icon";
import { PoweredByHi3D, Status } from "../../ui/primitives";
import { api, ApiError, type ConceptDto, type LibraryItemDto, type ServiceStatusDto } from "../api";
import { ModelPreview } from "../scene/model-preview";
import { CatalogueStep } from "./catalogue-step";
import { editorStore, useEditor, type ItemGen } from "../store";

type Step = "methods" | "upload" | "describe" | "details" | "glb" | "library" | "catalogue" | "generating" | "review";

const titles: Record<Step, string> = {
  methods: "Add furniture",
  upload: "Upload a photo or screenshot",
  describe: "Describe your furniture",
  details: "Check the item details",
  glb: "Upload a 3D model",
  library: "From your furniture",
  catalogue: "From the catalogue",
  generating: "Building your 3D model",
  review: "Your model is ready",
};

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

type Form = { name: string; price: string; w: string; d: string; h: string; placement: Placement; mountKind: MountKind };
const emptyForm: Form = { name: "", price: "", w: "", d: "", h: "", placement: "floor", mountKind: "picture" };

const DESCRIBE_EXAMPLES = [
  "Grey 3-seater fabric sofa with slim wooden legs, 210 cm wide",
  "Round walnut coffee table, 80 cm across",
  "Rattan accent armchair with a cream seat cushion",
  "White 2-door wardrobe with brass handles",
];
const DESCRIBE_MAX = 500;

const num = (v: string) => (v.trim() === "" ? NaN : Number(v));
const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/**
 * Add-furniture dialog: photo or screenshot → AI reads name, price and W × D × H → user confirms →
 * a true-size placeholder goes into the room at once → Hi3D builds the model in the background.
 */
export function AddFurnitureFlow({ status, onClose }: { status: ServiceStatusDto | null; onClose: () => void }) {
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
      setNote({ kind: "pending", text: "Uploading your photo…" });
      let url: string;
      try {
        url = (await api.uploadImage(file)).url;
      } catch (e) {
        setNote({ kind: "error", text: `${message(e, "Uploading the photo failed")}.` });
        return null;
      }
      setImageUrl(url);
      if (!status?.llm) {
        setNote({ kind: "warn", text: "Photo uploaded. Automatic size reading is off on this server: enter the size from the listing or tag." });
        return url;
      }
      setNote({ kind: "pending", text: "Photo uploaded. Reading name, price and size…" });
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
            ? { kind: "warn", text: "We couldn't read every measurement. Fill in the missing ones from the listing." }
            : { kind: "ai", text: "We found these details in your image. Confirm them to keep the model accurate." },
        );
      } catch (e) {
        setNote({ kind: "warn", text: `Photo uploaded, but ${message(e, "we couldn't read the listing").replace(/^\w/, (c) => c.toLowerCase())}. Enter the details below.` });
      }
      return url;
    })();
    uploadRef.current = { file, promise };
  };

  const readImage = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!IMAGE_TYPES.includes(file.type)) {
      setError("Use a JPEG, PNG or WebP image (iPhone HEIC photos: share them as JPEG).");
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
        ? { kind: "warn", text: "Generated images have no real size. Enter the item's width, depth and height so it fits your room exactly." }
        : { kind: "ai", text: "We took the name and size from your description. Check them before placing it." },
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
      store.setItemGen(id, { status: "error", reason: message(err, "Hi3D couldn't start") });
    }
  };

  const place = async (e: FormEvent) => {
    e.preventDefault();
    if (!dimsValid) {
      setError("Enter width, depth and height in centimetres.");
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
      name: form.name || "Furniture",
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
          ? "Placed a true-size box. The photo didn't upload, so Hi3D can't build a model; attach a GLB from the item's properties."
          : url && !status?.hi3d
            ? "Placed a true-size box. Hi3D isn't connected here: attach the GLB from Hi3D Agent in the item's properties."
            : "Placed a true-size box. Attach a 3D model any time from the item's properties.",
      );
      onClose();
      return;
    }
    setStep("generating");
    void startGeneration(id, url);
  };

  return (
    <div className="flow-overlay" role="dialog" aria-modal="true" aria-label={titles[step]}>
      <div className="flow-panel">
        <header className="flow-panel__header">
          <div>
            <span className="eyebrow">Add to your room</span>
            <h2>{titles[step]}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close">
            <Icon name="x" />
          </button>
        </header>

        {step === "methods" && (
          <div className={`method-grid method-grid--tiles${status?.imageGen ? " method-grid--five" : ""}`}>
            <button type="button" onClick={() => setStep("upload")}>
              <span>
                <Icon name="scan" size={25} />
              </span>
              <b>Photo or screenshot</b>
              <small>AI reads the size from a listing or tag</small>
            </button>
            {status?.imageGen && (
              <button type="button" onClick={() => setStep("describe")}>
                <span>
                  <Icon name="spark" size={25} />
                </span>
                <b>Describe it</b>
                <small>Type what it looks like; AI draws it for Hi3D</small>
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
              <b>Enter the size</b>
              <small>Type W × D × H for a true-size box</small>
            </button>
            <button type="button" onClick={() => setStep("glb")}>
              <span>
                <Icon name="spark" size={25} />
              </span>
              <b>Upload a 3D model</b>
              <small>A .glb file, scaled to your size</small>
            </button>
            <button type="button" onClick={() => setStep("library")}>
              <span>
                <Icon name="layers" size={25} />
              </span>
              <b>My furniture</b>
              <small>Reuse items from your other rooms</small>
            </button>
            <button type="button" onClick={() => setStep("catalogue")}>
              <span>
                <Icon name="move" size={25} />
              </span>
              <b>Catalogue</b>
              <small>Ready-made items, true to size</small>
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
              <b>Choose a furniture photo</b>
              <p>or a marketplace screenshot that shows the size</p>
              <small>JPG, PNG or WebP · up to 10 MB</small>
              {error && <p className="form-error">{error}</p>}
            </label>
            <div className="photo-tips">
              <b>For the best result</b>
              <span>01 · Keep the whole item in frame</span>
              <span>02 · A plain background helps Hi3D</span>
              <span>03 · Include the size on the tag or listing</span>
            </div>
          </div>
        )}

        {step === "describe" && <DescribeStep hi3d={Boolean(status?.hi3d)} onUse={pickConcept} />}

        {step === "details" && (
          <form className="details-step" onSubmit={place}>
            <div className="source-preview">
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt={source === "concept" ? "Generated furniture" : "Uploaded furniture"} />
              ) : (
                <div className="source-placeholder">
                  <Icon name="measure" size={30} />
                </div>
              )}
              <span>
                {!preview
                  ? "No photo: true-size box"
                  : source === "concept"
                    ? "Generated image ✓"
                    : note?.kind === "error"
                    ? "Upload failed"
                    : imageUrl
                      ? "Photo uploaded ✓"
                      : "Uploading…"}
              </span>
            </div>
            <div className="details-form">
              {note && (
                <div className={`ai-note ai-note--${note.kind}`} aria-live="polite">
                  {note.kind === "pending" ? <span className="spinner spinner--small" aria-hidden="true" /> : <Icon name={note.kind === "ai" ? "spark" : note.kind === "error" ? "x" : "measure"} size={17} />}
                  <div>
                    <b>
                      {note.kind === "ai"
                        ? "AI-filled — please check"
                        : note.kind === "pending"
                          ? "Working on your photo"
                          : note.kind === "error"
                            ? "Photo not uploaded"
                            : "Please fill in"}
                    </b>
                    <p>{note.text}</p>
                    {note.kind === "error" && preview && (
                      <button type="button" className="note-action" onClick={() => uploadRef.current && startUpload(uploadRef.current.file)}>
                        Retry upload
                      </button>
                    )}
                  </div>
                </div>
              )}
              <label>
                <span>Item name</span>
                <input value={form.name} onChange={set("name")} placeholder="3-seater fabric sofa" required />
              </label>
              <label>
                <span>Price (RM)</span>
                <input value={form.price} onChange={set("price")} inputMode="decimal" />
              </label>
              <div className="dimensions">
                <span>Dimensions (cm) · width × depth × height</span>
                <div>
                  <label>
                    <small>W</small>
                    <input value={form.w} onChange={set("w")} inputMode="decimal" aria-label="Width in cm" required />
                  </label>
                  <b>×</b>
                  <label>
                    <small>D</small>
                    <input value={form.d} onChange={set("d")} inputMode="decimal" aria-label="Depth in cm" required />
                  </label>
                  <b>×</b>
                  <label>
                    <small>H</small>
                    <input value={form.h} onChange={set("h")} inputMode="decimal" aria-label="Height in cm" required />
                  </label>
                </div>
              </div>
              <PlacementPicker placement={form.placement} kind={form.mountKind} onChange={(placement, mountKind) => setForm((f) => ({ ...f, placement, mountKind }))} />
              {error && <p className="form-error">{error}</p>}
              <button className="flow-primary" type="submit" disabled={busy}>
                {busy ? "Finishing upload…" : preview && note?.kind !== "error" && status?.hi3d ? "Place it and build the 3D model" : "Place true-size box"}{" "}
                <Icon name="arrow" />
              </button>
              {preview && !status?.hi3d && (
                <p className="flow-hint">Hi3D isn&apos;t connected on this server. Attach a GLB from Hi3D Agent later in the item&apos;s properties.</p>
              )}
              {preview && status?.hi3d && note?.kind !== "error" && <p className="flow-hint">The box appears right away; you can keep arranging while Hi3D works.</p>}
              <PoweredByHi3D className="flow-powered" size={14} />
            </div>
          </form>
        )}

        {step === "generating" && placed && (
          <GeneratingStep
            item={placed}
            preview={preview}
            sourceLabel={source === "concept" ? "Image generated" : "Photo uploaded"}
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
                <Icon name="check" size={13} /> Placed in your room
              </span>
              <ModelPreview url={placed.modelUrl} dims={placed.dims} />
              <small>Drag to rotate</small>
            </div>
            <div className="review-copy">
              <span className="eyebrow">Model review</span>
              <h3>{placed.name}</h3>
              <p>
                {placed.priceRM !== null ? `RM ${placed.priceRM.toLocaleString("en-MY")} · ` : ""}
                {formatDimensions(placed.dims)}
              </p>
              <div className="model-check">
                <Status type="fits">Dimensions matched</Status>
                <span>Stretched to exactly the size you confirmed</span>
              </div>
              <button className="flow-primary" type="button" onClick={onClose}>
                Looks right <Icon name="arrow" />
              </button>
              <button
                className="flow-secondary"
                type="button"
                onClick={() => {
                  editorStore.getState().select({ kind: "furniture", id: placed.id });
                  onClose();
                }}
              >
                Edit size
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
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, []);
  const failed = job?.status === "failed" || gen?.status === "error";
  const reason = gen?.status === "error" ? gen.reason : job?.status === "failed" ? job.reason : "";
  const stepText =
    gen?.status === "starting" ? "Sending the image to Hi3D" : job?.status === "pending" ? job.step ?? "Starting Hi3D" : failed ? "Generation failed" : "Starting Hi3D";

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
        <h3>{failed ? `Hi3D couldn't build ${item.name}` : `Hi3D is building ${item.name}`}</h3>
        <p>
          {failed
            ? `${reason} The true-size box is in your room, with its image.`
            : "The true-size box is already in your room. Keep arranging; we'll swap in the model when it's ready (usually 1–3 minutes)."}
        </p>
        {!failed && (
          <div className="progress-track progress-track--indeterminate">
            <span />
          </div>
        )}
        <ul>
          <li className="done">
            <span />
            {sourceLabel} <b>Done</b>
          </li>
          <li className="done">
            <span />
            Size confirmed: {formatDimensions(item.dims)} <b>Done</b>
          </li>
          <li className={failed ? "" : "active"}>
            <span />
            {stepText} <b>{failed ? "Failed" : "Working…"}</b>
          </li>
          <li>
            <span />
            Scale to {formatDimensions(item.dims)} <b>Waiting</b>
          </li>
        </ul>
        <div className="flow-actions">
          {failed && (
            <button className="flow-secondary" type="button" onClick={onAttachGlb}>
              Attach a GLB instead
            </button>
          )}
          {failed && onRetry && (
            <button className="flow-secondary" type="button" onClick={onRetry}>
              Retry Hi3D
            </button>
          )}
          <button className="flow-primary" type="button" onClick={onKeepWorking}>
            {failed ? "Keep the box" : "Keep designing"} <Icon name="arrow" />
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
  const [prompt, setPrompt] = useState("");
  const [concept, setConcept] = useState<ConceptDto | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!busy) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [busy]);

  const generate = async (e: FormEvent) => {
    e.preventDefault();
    if (prompt.trim().length < 3) return setError("Describe the item in a few words.");
    setError(null);
    setSeconds(0);
    setBusy(true);
    try {
      const result = await api.generateConcept(prompt);
      setConcept(result);
      setChosen(result.imageUrls[0] ?? null);
    } catch (err) {
      setError(message(err, "Generating the images failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="describe-step">
      <form className="describe-form" onSubmit={generate}>
        <label>
          <span>What does it look like?</span>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            maxLength={DESCRIBE_MAX}
            rows={5}
            placeholder="e.g. Grey 3-seater fabric sofa with slim wooden legs, 210 cm wide"
            disabled={busy}
          />
          <small className="describe-count">
            {prompt.length}/{DESCRIBE_MAX}
          </small>
        </label>
        <div className="describe-examples" aria-label="Examples">
          {DESCRIBE_EXAMPLES.map((example) => (
            <button type="button" key={example} onClick={() => setPrompt(example)} disabled={busy}>
              {example}
            </button>
          ))}
        </div>
        {error && <p className="form-error">{error}</p>}
        <button className="flow-primary" type="submit" disabled={busy || prompt.trim().length < 3}>
          {busy ? "Drawing 2 options…" : concept ? "Draw 2 new options" : "Draw 2 options"} <Icon name="spark" />
        </button>
        <p className="flow-hint">
          Mention the material, colour and style. Include the size (e.g. &quot;210 cm wide&quot;) and we&apos;ll fill it in. Each try counts toward today&apos;s
          limit; nothing goes to Hi3D until you pick an image.
        </p>
      </form>

      <div className="concept-panel" aria-live="polite">
        {busy ? (
          <div className="concept-empty">
            <span className="spinner" aria-hidden="true" />
            <b>Drawing your {concept ? "new " : ""}options · {seconds}s</b>
            <p>Usually 20–60 seconds.</p>
          </div>
        ) : concept && concept.imageUrls.length > 0 ? (
          <>
            <div className="concept-options" role="radiogroup" aria-label="Generated images">
              {concept.imageUrls.map((url, i) => (
                <button
                  type="button"
                  key={url}
                  role="radio"
                  aria-checked={chosen === url}
                  aria-label={`Option ${i + 1}`}
                  className="concept-option"
                  onClick={() => setChosen(url)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={`${concept.name}, option ${i + 1}`} />
                  <span>{chosen === url ? <Icon name="check" size={13} /> : i + 1}</span>
                </button>
              ))}
            </div>
            {concept.imageUrls.length === 1 && <p className="flow-hint">Only one image could be drawn this time. Draw again for more options.</p>}
            <button className="flow-primary" type="button" disabled={!chosen} onClick={() => chosen && onUse(concept, chosen)}>
              {hi3d ? "Use this image and confirm the size" : "Use this image"} <Icon name="arrow" />
            </button>
          </>
        ) : (
          <div className="concept-empty">
            <Icon name="spark" size={28} />
            <b>Your 2 options appear here</b>
            <p>Pick the one that looks right. Hi3D builds the 3D model from it.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/** Manual path for Hi3D Agent exports (or a seller's model): upload a .glb, scaled to the size given. */
function GlbStep({ attachTo, initial, onDone }: { attachTo: Furniture | null; initial: Form; onDone: () => void }) {
  const [form, setForm] = useState<Form>(initial);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof Form) => (e: ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const dims = { w: num(form.w), d: num(form.d), h: num(form.h) };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return setError("Choose a .glb file.");
    if (!attachTo && ![dims.w, dims.d, dims.h].every((v) => Number.isFinite(v) && v > 0)) {
      return setError("Enter the real width, depth and height: 3D models have no real-world scale.");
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
      store.notify("info", "3D model placed at its real size");
      onDone();
    } catch (err) {
      setError(message(err, "Uploading the model failed"));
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
        <b>{file ? file.name : "Choose a .glb file"}</b>
        <p>Export GLB from Hi3D Agent, up to 100 MB</p>
      </label>
      <div className="details-form">
        {attachTo ? (
          <p className="flow-hint">
            Replaces the box for <b>{attachTo.name}</b>. The model will be stretched to {formatDimensions(attachTo.dims)}.
          </p>
        ) : (
          <>
            <label>
              <span>Item name</span>
              <input value={form.name} onChange={set("name")} placeholder="Rattan armchair" />
            </label>
            <label>
              <span>Price (RM)</span>
              <input value={form.price} onChange={set("price")} inputMode="decimal" />
            </label>
            <div className="dimensions">
              <span>Real size (cm) · width × depth × height</span>
              <div>
                <label>
                  <small>W</small>
                  <input value={form.w} onChange={set("w")} inputMode="decimal" aria-label="Width in cm" required />
                </label>
                <b>×</b>
                <label>
                  <small>D</small>
                  <input value={form.d} onChange={set("d")} inputMode="decimal" aria-label="Depth in cm" required />
                </label>
                <b>×</b>
                <label>
                  <small>H</small>
                  <input value={form.h} onChange={set("h")} inputMode="decimal" aria-label="Height in cm" required />
                </label>
              </div>
            </div>
            <PlacementPicker placement={form.placement} kind={form.mountKind} onChange={(placement, mountKind) => setForm((f) => ({ ...f, placement, mountKind }))} />
          </>
        )}
        {error && <p className="form-error">{error}</p>}
        <button className="flow-primary" type="submit" disabled={busy}>
          {busy ? "Uploading…" : attachTo ? "Attach model" : "Place model"} <Icon name="arrow" />
        </button>
      </div>
    </form>
  );
}


/** The furniture library (items from all of the user's rooms), de-duplicated, ready to reuse. */
function LibraryStep({ onDone }: { onDone: () => void }) {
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
      .catch((e) => setError(message(e, "Couldn't load your furniture")));
  }, []);

  return (
    <div className="library-step">
      {error && <p className="form-error">{error}</p>}
      {!items && !error && <p className="flow-hint">Loading your furniture…</p>}
      {items && items.length === 0 && <p className="flow-hint">No furniture yet. Every item you add is saved here automatically.</p>}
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
            <Status type={item.modelUrl ? "fits" : "tight"}>{item.modelUrl ? "3D model" : "Box only"}</Status>
            {item.usedIn && <small className="library-room">From {item.usedIn}</small>}
          </button>
        ))}
      </div>
    </div>
  );
}
