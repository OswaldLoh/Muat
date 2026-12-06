"use client";

import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { MAX_MESSAGE_CHARS } from "@/domain/imagine/chat";
import { ProductSidebar } from "../app-home/product-sidebar";
import { useCurrentUser } from "../auth/current-user";
import { Icon } from "../ui/icon";
import { streamImagineReply } from "./imagine-api";
import { VideoDemoDialog } from "./video-demo-dialog";
import { latestOffer, newMessageId, toModelHistory, WorkflowCard, type CardState, type ImagineMessage } from "./imagine-workflow";

const EXAMPLES = [
  "A walnut mid-century armchair with a cream boucle seat",
  "Sofa kayu jati 3 tempat duduk, kusyen kelabu",
  "A slim white floating TV console, about 180 cm wide",
  "A round rattan coffee table for a small balcony",
];

type Status = "idle" | "streaming" | "error";

export function ImagineChat() {
  const user = useCurrentUser();
  const [messages, setMessages] = useState<ImagineMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [videoOpen, setVideoOpen] = useState(false);
  const closeVideo = useCallback(() => setVideoOpen(false), []);

  // Follow the reply as it streams, unless the user scrolled up to read.
  useEffect(() => {
    const list = listRef.current;
    if (list && stickToBottom.current) list.scrollTop = list.scrollHeight;
  }, [messages]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const replyIdRef = useRef<string | null>(null);

  const patch = (id: string, change: (m: ImagineMessage) => ImagineMessage) =>
    setMessages((current) => current.map((m) => (m.id === id ? change(m) : m)));

  /**
   * A card's step changed (Hi3D finished, failed, or the item was saved). A finished model is
   * announced in a new message at the bottom, so it is seen even if the shopper kept chatting; the
   * original card shrinks to a one-line pointer.
   */
  const updateCard = (id: string, card: CardState) => {
    if (card.kind !== "ready") return patch(id, (m) => ({ ...m, workflow: card }));
    stickToBottom.current = true;
    setMessages((current) => [
      ...current.map((m) => (m.id === id ? { ...m, workflow: { kind: "built" as const, name: card.name } } : m)),
      {
        id: newMessageId(),
        role: "assistant",
        content: card.itemId
          ? `Your 3D model of “${card.name}” is ready and saved to My furniture. Drag it to look around, or scroll to zoom.`
          : `Your 3D model of “${card.name}” is ready, but saving it to My furniture failed: ${card.saveError}`,
        workflow: card,
      },
    ]);
  };

  /** A reply that ended early can leave a "drawing" card spinning: mark it stopped instead. */
  const settle = (m: ImagineMessage): ImagineMessage =>
    m.workflow?.kind === "drawing" ? { ...m, workflow: { kind: "drawFailed", name: m.workflow.name, message: "Drawing was stopped." } } : m;

  /** Streams the next reply to `history` into its own message, found by id while other cards keep updating. */
  const run = async (history: ImagineMessage[], appended: ImagineMessage | null) => {
    const controller = new AbortController();
    const replyId = newMessageId();
    abortRef.current = controller;
    replyIdRef.current = replyId;
    stickToBottom.current = true;
    setError(null);
    setStatus("streaming");
    setMessages((current) => [...current, ...(appended ? [appended] : []), { id: replyId, role: "assistant", content: "" }]);
    try {
      await streamImagineReply(toModelHistory(history), latestOffer(history), {
        signal: controller.signal,
        onDelta: (text) => patch(replyId, (m) => ({ ...m, content: m.content + text })),
        onWorkflow: (workflow) => patch(replyId, (m) => ({ ...m, workflow })),
      });
      setStatus("idle");
    } catch (err) {
      // Drop the empty or partial reply so Retry sends the same history again, unless it already
      // started a workflow step (a Hi3D job must keep its card).
      setMessages((current) => current.flatMap((m) => (m.id !== replyId ? [m] : m.workflow ? [settle(m)] : [])));
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
      setStatus("error");
    } finally {
      if (controller.signal.aborted) patch(replyId, settle);
      if (abortRef.current === controller) abortRef.current = null;
      if (replyIdRef.current === replyId) replyIdRef.current = null;
      inputRef.current?.focus();
    }
  };

  const send = (text: string) => {
    const content = text.trim();
    if (!content || status === "streaming") return;
    setDraft("");
    const message: ImagineMessage = { id: newMessageId(), role: "user", content };
    void run([...messages, message], message);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    send(draft);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send(draft);
    }
  };

  const stop = () => {
    const replyId = replyIdRef.current;
    abortRef.current?.abort();
    setStatus("idle");
    // Keep whatever streamed so far; drop the bubble if nothing arrived.
    if (replyId) setMessages((current) => current.flatMap((m) => (m.id !== replyId ? [m] : !m.content && !m.workflow ? [] : [settle(m)])));
  };

  const newChat = () => {
    if (building && !window.confirm("Hi3D is still building a model. Start a new chat anyway? It won't be saved to My furniture.")) return;
    abortRef.current?.abort();
    setMessages([]);
    setDraft("");
    setError(null);
    setStatus("idle");
    inputRef.current?.focus();
  };

  const retry = () => {
    if (messages.at(-1)?.role === "user") void run(messages, null);
  };

  const building = messages.some((m) => m.workflow?.kind === "building");

  const streaming = status === "streaming";

  return (
    <main className="product-home">
      <ProductSidebar active="imagine" />
      <section className="imagine">
        <header className="imagine__head">
          <div>
            <span className="eyebrow">MuatImagine</span>
            <div className="imagine__title-row">
              <h1>Imagine a piece of furniture</h1>
              <button type="button" className="imagine__new" onClick={() => setVideoOpen(true)} data-testid="imagine-video-demo">
                Video Demonstration
              </button>
            </div>
          </div>
          {messages.length > 0 && (
            <button type="button" className="imagine__new" onClick={newChat} data-testid="imagine-new-chat">
              <Icon name="reset" size={16} />
              New chat
            </button>
          )}
        </header>

        <div
          className="imagine__messages"
          ref={listRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
          }}
          aria-live="polite"
        >
          {messages.length === 0 ? (
            <div className="imagine__empty">
              <span className="imagine__empty-icon">
                <Icon name="spark" size={26} />
              </span>
              <h2>Describe what you have in mind</h2>
              <p>Chat about the style, materials, colours and size. Once the design is clear, MuatImagine draws it, and when you pick an image it builds the 3D model and saves it to My furniture.</p>
              <div className="imagine__examples">
                {EXAMPLES.map((example) => (
                  <button key={example} type="button" onClick={() => send(example)}>
                    {example}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message, i) => {
              const pending = streaming && i === messages.length - 1 && message.role === "assistant";
              const bubble = message.content || (pending && !message.workflow);
              return (
                <Fragment key={message.id}>
                  {bubble && (
                    // One row per message: the sender's round avatar beside the bubble; the row slides in when sent.
                    <div className={`imagine__row imagine__row--${message.role}`}>
                      {message.role === "assistant" ? (
                        <span className="imagine__avatar imagine__avatar--bot" aria-hidden="true">
                          <Icon name="spark" size={16} />
                        </span>
                      ) : (
                        <span className="imagine__avatar imagine__avatar--user" aria-hidden="true" title={user?.name}>
                          {user?.initials ?? ""}
                        </span>
                      )}
                      <div className="imagine__bubble">
                        <span className="imagine__sender">{message.role === "assistant" ? "MuatImagine" : (user?.name ?? "You")}</span>
                        <div
                          className={`imagine__msg imagine__msg--${message.role}`}
                          data-testid={`imagine-message-${message.role}`}
                          aria-busy={pending || undefined}
                        >
                          {message.content || <span className="imagine__typing" aria-label="MuatImagine is typing"><i /><i /><i /></span>}
                        </div>
                      </div>
                    </div>
                  )}
                  {message.workflow && (
                    <div className="imagine__row-card">
                      <WorkflowCard card={message.workflow} onChange={(card) => updateCard(message.id, card)} />
                    </div>
                  )}
                </Fragment>
              );
            })
          )}
          {error && (
            <div className="imagine__error" role="alert" data-testid="imagine-error">
              <span>{error}</span>
              <button type="button" onClick={retry}>
                Retry
              </button>
            </div>
          )}
        </div>

        <form className="imagine__composer" onSubmit={submit}>
          <textarea
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Describe a furniture item…"
            aria-label="Message MuatImagine"
            maxLength={MAX_MESSAGE_CHARS}
            rows={1}
            autoFocus
            data-testid="imagine-input"
          />
          {streaming ? (
            <button type="button" onClick={stop} aria-label="Stop the reply" title="Stop" data-testid="imagine-stop">
              <Icon name="x" size={18} />
            </button>
          ) : (
            <button type="submit" disabled={!draft.trim()} aria-label="Send" title="Send (Enter)" data-testid="imagine-send">
              <Icon name="arrow" size={18} />
            </button>
          )}
        </form>
      </section>
      {videoOpen && <VideoDemoDialog onClose={closeVideo} />}
    </main>
  );
}
