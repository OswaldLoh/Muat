"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { MAX_MESSAGE_CHARS, type ChatMessage } from "@/domain/imagine/chat";
import { ProductSidebar } from "../app-home/product-sidebar";
import { Icon } from "../ui/icon";
import { streamImagineReply } from "./imagine-api";

const EXAMPLES = [
  "A walnut mid-century armchair with a cream boucle seat",
  "Sofa kayu jati 3 tempat duduk, kusyen kelabu",
  "A slim white floating TV console, about 180 cm wide",
  "A round rattan coffee table for a small balcony",
];

type Status = "idle" | "streaming" | "error";

export function ImagineChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Follow the reply as it streams, unless the user scrolled up to read.
  useEffect(() => {
    const list = listRef.current;
    if (list && stickToBottom.current) list.scrollTop = list.scrollHeight;
  }, [messages]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const run = async (history: ChatMessage[]) => {
    const controller = new AbortController();
    abortRef.current = controller;
    stickToBottom.current = true;
    setError(null);
    setStatus("streaming");
    setMessages([...history, { role: "assistant", content: "" }]);
    try {
      await streamImagineReply(history, {
        signal: controller.signal,
        onDelta: (text) =>
          setMessages((current) => {
            const last = current.at(-1)!;
            return [...current.slice(0, -1), { ...last, content: last.content + text }];
          }),
      });
      setStatus("idle");
    } catch (err) {
      // Drop the empty or partial reply; Retry sends the same history again.
      setMessages(history);
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
      setStatus("error");
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      inputRef.current?.focus();
    }
  };

  const send = (text: string) => {
    const content = text.trim();
    if (!content || status === "streaming") return;
    setDraft("");
    void run([...messages, { role: "user", content }]);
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
    abortRef.current?.abort();
    setStatus("idle");
    // Keep whatever streamed so far; drop the bubble if nothing arrived.
    setMessages((current) => (current.at(-1)?.role === "assistant" && !current.at(-1)!.content ? current.slice(0, -1) : current));
  };

  const newChat = () => {
    abortRef.current?.abort();
    setMessages([]);
    setDraft("");
    setError(null);
    setStatus("idle");
    inputRef.current?.focus();
  };

  const retry = () => {
    if (messages.at(-1)?.role === "user") void run(messages);
  };

  const streaming = status === "streaming";

  return (
    <main className="product-home">
      <ProductSidebar active="imagine" />
      <section className="imagine">
        <header className="imagine__head">
          <div>
            <span className="eyebrow">MuatImagine</span>
            <h1>Imagine a piece of furniture</h1>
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
              <p>Chat about the style, materials, colours and size. MuatImagine helps you shape the design.</p>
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
              return (
                <div
                  key={i}
                  className={`imagine__msg imagine__msg--${message.role}`}
                  data-testid={`imagine-message-${message.role}`}
                  aria-busy={pending || undefined}
                >
                  {message.content || (pending && <span className="imagine__typing" aria-label="MuatImagine is typing"><i /><i /><i /></span>)}
                </div>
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
    </main>
  );
}
