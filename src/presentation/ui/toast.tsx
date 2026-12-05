"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./icon";

type ToastMessage = { kind: "info" | "error"; text: string };

/**
 * Page-level success / error toast, same look as the editor's NoticeToast (.editor-toast).
 * `show` it after every action that changes data, so the user always gets a confirmation.
 */
export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const show = useCallback((kind: ToastMessage["kind"], text: string) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ kind, text });
    timer.current = setTimeout(() => setToast(null), kind === "error" ? 6000 : 4500);
  }, []);

  const element = toast ? (
    <div className={`editor-toast editor-toast--${toast.kind}`} role={toast.kind === "error" ? "alert" : "status"}>
      <span aria-hidden="true">{toast.kind === "error" ? "!" : "✓"}</span>
      <p>{toast.text}</p>
      <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}>
        <Icon name="x" size={14} />
      </button>
    </div>
  ) : null;

  return { show, element };
}
