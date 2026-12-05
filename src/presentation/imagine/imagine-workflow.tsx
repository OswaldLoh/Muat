"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ChatMessage, ImagineDims, ImagineOffer, ImagineWorkflow } from "@/domain/imagine/chat";
import { formatDimensions } from "@/domain/shared/dimensions";
import { api, ApiError } from "../editor/api";
import { Icon } from "../ui/icon";
import { Spinner } from "../ui/spinner";

// WebGL only runs in the browser.
const ModelPreview = dynamic(() => import("../editor/scene/model-preview").then((m) => m.ModelPreview), { ssr: false });

const POLL_MS = 4000;

/** A workflow step as the chat shows it: the server's steps, plus the finished model (browser-side). */
export type CardState =
  | ImagineWorkflow
  | { kind: "ready"; name: string; dims: ImagineDims; imageUrl: string; modelUrl: string; itemId: string | null; saveError: string | null }
  /** A building card whose finished model was announced in a newer message at the bottom. */
  | { kind: "built"; name: string };

/** A chat turn as the page keeps it: the text, and the workflow step started in that turn, if any. */
export type ImagineMessage = ChatMessage & { id: string; workflow?: CardState };

let lastMessageId = 0;
export const newMessageId = () => `m${++lastMessageId}`;

const options = (n: number) => (n === 1 ? "option 1" : `options ${Array.from({ length: n }, (_, i) => i + 1).join(", ").replace(/, (\d+)$/, " and $1")}`);

/** What the model is told the app showed, so it can react ("the second one" → build option 2). */
function note(card: CardState): string {
  const size = "dims" in card ? ` (${formatDimensions(card.dims)})` : "";
  switch (card.kind) {
    case "drawing":
      return `[The app started drawing "${card.name}" but it was stopped before finishing.]`;
    case "images":
      return `[The app showed the shopper ${card.imageUrls.length} image${card.imageUrls.length === 1 ? "" : "s"} of "${card.name}"${size}: ${options(card.imageUrls.length)}. Waiting for the shopper to choose.]`;
    case "drawFailed":
      return `[Drawing "${card.name}" failed: ${card.message}]`;
    case "building":
      return `[Hi3D is building the 3D model of "${card.name}" from option ${card.option}.]`;
    case "buildFailed":
      return `[Hi3D could not build "${card.name}": ${card.message}]`;
    case "ready":
      return `[The app showed the shopper the finished 3D model of "${card.name}"${size}${card.itemId ? ", saved to their furniture" : "; saving it to their furniture failed"}.]`;
    case "built":
      return `[Hi3D finished the 3D model of "${card.name}"; it is shown further down.]`;
  }
}

/**
 * The conversation as the model sees it: workflow steps become bracketed notes, empty turns are
 * dropped, and back-to-back turns of one role (a "model ready" message after a reply) are joined.
 */
export function toModelHistory(messages: ImagineMessage[]): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (const m of messages) {
    const content = [m.content.trim(), m.workflow ? note(m.workflow) : ""].filter(Boolean).join("\n\n");
    if (!content) continue;
    const previous = out.at(-1);
    if (previous?.role === m.role) previous.content = `${previous.content}\n\n${content}`;
    else out.push({ role: m.role, content });
  }
  return out;
}

/** The images shown most recently: what "the first one" refers to. */
export function latestOffer(messages: ImagineMessage[]): ImagineOffer | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const w = messages[i].workflow;
    if (w?.kind === "images") return { name: w.name, dims: w.dims, imageUrls: w.imageUrls };
  }
  return null;
}

function useSeconds(running: boolean) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) return;
    // A card is busy at most once (drawing, or building), so the count only ever starts from 0.
    const started = Date.now();
    const t = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(t);
  }, [running]);
  return seconds;
}

const clock = (s: number) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
const errorText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/**
 * One workflow step inside the chat. While Hi3D builds, it polls the job; when the model is ready it
 * saves the item to "My furniture" by itself and shows it in 3D. Nothing here needs a click.
 */
export function WorkflowCard({ card, onChange }: { card: CardState; onChange: (next: CardState) => void }) {
  const busy = card.kind === "drawing" || card.kind === "building";
  const seconds = useSeconds(busy);
  const [step, setStep] = useState<string | null>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  const jobId = card.kind === "building" ? card.jobId : null;
  useEffect(() => {
    if (card.kind !== "building") return;
    const building = card;
    let stopped = false;
    let timer: number | undefined;
    const tick = async () => {
      try {
        const job = await api.getGeneration(building.jobId);
        if (stopped) return;
        if (job.status === "pending") setStep(job.step);
        else if (job.status === "failed") return onChangeRef.current({ kind: "buildFailed", name: building.name, message: job.reason });
        else {
          let itemId: string | null = null;
          let saveError: string | null = null;
          try {
            const item = await api.addLibraryItem({
              name: building.name,
              dims: building.dims,
              priceRM: null,
              sourceImageUrl: building.imageUrl,
              modelUrl: job.modelUrl,
              generationJobId: null,
            });
            itemId = item.id;
          } catch (e) {
            saveError = errorText(e, "Saving it to My furniture failed");
          }
          if (!stopped) onChangeRef.current({ kind: "ready", name: building.name, dims: building.dims, imageUrl: building.imageUrl, modelUrl: job.modelUrl, itemId, saveError });
          return;
        }
      } catch (e) {
        // A vanished job will never finish; network blips and 503s just poll again.
        if (e instanceof ApiError && e.status === 404) return onChangeRef.current({ kind: "buildFailed", name: building.name, message: "The Hi3D job was not found." });
      }
      if (!stopped) timer = window.setTimeout(tick, POLL_MS);
    };
    timer = window.setTimeout(tick, 1500);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
    // Restart only for a different job, not for every re-render of the same card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  switch (card.kind) {
    case "drawing":
      return (
        <div className="imagine-card imagine-card--busy" data-testid="imagine-drawing" aria-busy="true">
          <Spinner size={22} />
          <div>
            <b>
              Drawing “{card.name}” · {clock(seconds)}
            </b>
            <p>{formatDimensions(card.dims)} · usually 20–60 seconds</p>
          </div>
        </div>
      );
    case "images":
      return (
        <div className="imagine-card" data-testid="imagine-images">
          <div className={`imagine-card__images imagine-card__images--${Math.min(card.imageUrls.length, 2)}`}>
            {card.imageUrls.map((url, i) => (
              <figure key={url}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={`${card.name}, option ${i + 1}`} />
                <figcaption>Option {i + 1}</figcaption>
              </figure>
            ))}
          </div>
          <p className="imagine-card__hint">
            {card.imageUrls.length > 1 ? "Reply with the option you like" : "Reply to approve it"}, or ask for changes. MuatImagine then builds the 3D model.
          </p>
        </div>
      );
    case "building":
      return (
        <div className="imagine-card imagine-card--busy" data-testid="imagine-building" aria-busy="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="imagine-card__thumb" src={card.imageUrl} alt="" />
          <div>
            <b>
              <Spinner size={16} /> Hi3D is building the 3D model · {clock(seconds)}
            </b>
            <p>{step ?? "Starting Hi3D"} · usually 1–3 minutes. You can keep chatting.</p>
          </div>
        </div>
      );
    case "drawFailed":
    case "buildFailed":
      return (
        <div className="imagine-card imagine-card--failed" role="alert" data-testid="imagine-failed">
          <Icon name="x" size={18} />
          <div>
            <b>{card.kind === "drawFailed" ? `Couldn't draw “${card.name}”` : `Hi3D couldn't build “${card.name}”`}</b>
            <p>{card.message} Ask MuatImagine to try again.</p>
          </div>
        </div>
      );
    case "built":
      return (
        <p className="imagine-card-note" data-testid="imagine-built">
          <Icon name="check" size={14} /> 3D model of “{card.name}” ready — shown below
        </p>
      );
    case "ready":
      return (
        <div className="imagine-card imagine-card--ready" data-testid="imagine-ready">
          <div className="imagine-card__model">
            <ModelPreview url={card.modelUrl} dims={card.dims} />
            <span className="imagine-card__model-hint">Drag to rotate · scroll to zoom</span>
          </div>
          <div className="imagine-card__copy">
            <b>
              <Icon name="check" size={16} /> {card.name}
            </b>
            <p>
              {formatDimensions(card.dims)} ·{" "}
              {card.itemId ? (
                <>
                  Saved to My furniture · <Link href={`/app/furniture/${card.itemId}`}>Open it</Link>
                </>
              ) : (
                `Not saved: ${card.saveError}`
              )}
            </p>
          </div>
        </div>
      );
  }
}
