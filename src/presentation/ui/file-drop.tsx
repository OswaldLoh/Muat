"use client";

import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from "react";
import { useT } from "../i18n/provider";
import { Icon, type IconName } from "./icon";

const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`);

/**
 * Small upload box in the `.upload-drop` style (grid background, dashed border, icon tile): click
 * to choose or drop a file on it. Shows the chosen file's name and size, a preview for images,
 * and a button to clear it. See design.md, Components → File drop.
 */
export function FileDrop({
  label,
  hint,
  accept,
  icon,
  file,
  onFile,
  existing,
  onClearExisting,
  disabled,
}: {
  label: ReactNode;
  hint: string;
  accept: string;
  icon: IconName;
  file: File | null;
  onFile: (file: File | null) => void;
  /** A file already saved (when editing): shown until a new file replaces it or it is removed. */
  existing?: { name: string; previewUrl?: string | null } | null;
  onClearExisting?: () => void;
  disabled?: boolean;
}) {
  const t = useT();
  const [dragging, setDragging] = useState(false);
  // Object URL for an image preview, released when the file changes or the box unmounts.
  const chosenPreview = useMemo(() => (file && file.type.startsWith("image/") ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => {
    if (chosenPreview) URL.revokeObjectURL(chosenPreview);
  }, [chosenPreview]);
  const showExisting = !file && Boolean(existing);
  const preview = chosenPreview ?? (showExisting ? (existing?.previewUrl ?? null) : null);

  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) onFile(dropped);
  };

  return (
    <div className="file-drop">
      <span className="file-drop__label">{label}</span>
      <label
        className={`upload-drop upload-drop--small ${dragging ? "upload-drop--dragging" : ""} ${file || showExisting ? "upload-drop--filled" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        aria-disabled={disabled}
      >
        <input key={file ? "chosen" : "empty"} type="file" accept={accept} disabled={disabled} onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="upload-drop__preview" src={preview} alt="" />
        ) : (
          <span>
            <Icon name={icon} size={20} />
          </span>
        )}
        <b>{file ? file.name : showExisting ? existing!.name : t("file.choose")}</b>
        <p>{file ? fileSize(file.size) : showExisting ? t("file.replace") : hint}</p>
      </label>
      {(file || (showExisting && onClearExisting)) && (
        <button type="button" className="file-drop__clear" onClick={() => (file ? onFile(null) : onClearExisting?.())} disabled={disabled}>
          {t("file.remove")}
        </button>
      )}
    </div>
  );
}
