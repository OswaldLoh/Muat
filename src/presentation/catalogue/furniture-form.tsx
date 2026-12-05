"use client";

import { needsRemark } from "@/domain/furniture/preset";
import type { Dimensions } from "@/domain/shared/dimensions";
import { FileDrop } from "../ui/file-drop";
import styles from "./catalogue-admin.module.css";

/**
 * The furniture details form shared by the administrator's "Add furniture" (catalogue) and the
 * room's Add furniture → "Upload a .glb", so both ask for exactly the same things.
 */
export type FurnitureForm = {
  name: string;
  category: string;
  remark: string;
  price: string;
  w: string;
  d: string;
  h: string;
  sellerUrl: string;
};

export const emptyFurnitureForm: FurnitureForm = { name: "", category: "", remark: "", price: "", w: "", d: "", h: "", sellerUrl: "" };

/** Validated values, ready to save; or the first problem to show the user. */
export type FurnitureDetails = {
  name: string;
  category: string;
  remark: string | null;
  dims: Dimensions;
  priceRM: number | null;
  sellerUrl: string | null;
};

const num = (v: string) => (v.trim() === "" ? NaN : Number(v));

export function readFurnitureForm(form: FurnitureForm): { ok: true; value: FurnitureDetails } | { ok: false; error: string } {
  if (!form.name.trim()) return { ok: false, error: "Enter a name." };
  if (!form.category) return { ok: false, error: "Choose a category. Add one under Administrator → Categories." };
  const remarkNeeded = needsRemark(form.category);
  if (remarkNeeded && !form.remark.trim()) return { ok: false, error: 'Add a remark: say what this "Other" item is.' };
  const dims = { w: num(form.w), d: num(form.d), h: num(form.h) };
  if (![dims.w, dims.d, dims.h].every((v) => Number.isFinite(v) && v > 0)) return { ok: false, error: "Enter the real width, depth and height in cm." };
  const price = num(form.price);
  if (form.price.trim() && !(price >= 0)) return { ok: false, error: "Price must be a number of ringgit." };
  return {
    ok: true,
    value: {
      name: form.name.trim(),
      category: form.category,
      remark: remarkNeeded ? form.remark.trim() : null,
      dims,
      priceRM: form.price.trim() ? price : null,
      sellerUrl: form.sellerUrl.trim() || null,
    },
  };
}

type Upload = {
  file: File | null;
  onFile: (file: File | null) => void;
  existing?: { name: string; previewUrl?: string | null } | null;
  onClearExisting?: () => void;
};

/** Name, category (+ remark for "Other"), price, real size, seller link, photo and 3D model. */
export function FurnitureFormFields({
  form,
  onChange,
  categories,
  photo,
  model,
  modelRequired = false,
  disabled,
  autoFocus,
}: {
  form: FurnitureForm;
  onChange: (form: FurnitureForm) => void;
  categories: string[];
  photo: Upload;
  model: Upload;
  /** "Upload a .glb" needs the model; the catalogue allows a box-only item. */
  modelRequired?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const set = (key: keyof FurnitureForm) => (e: { target: { value: string } }) => onChange({ ...form, [key]: e.target.value });

  return (
    <>
      <label className={styles.wide}>
        <span>Name</span>
        <input value={form.name} onChange={set("name")} required maxLength={200} placeholder="Rattan armchair" autoFocus={autoFocus} />
      </label>
      <label>
        <span>Category</span>
        <select value={form.category} onChange={set("category")} required>
          {!form.category && (
            <option value="" disabled>
              {categories.length ? "Choose a category" : "Loading…"}
            </option>
          )}
          {/* An item filed under a category that was since renamed elsewhere keeps showing it. */}
          {form.category && !categories.includes(form.category) && <option>{form.category}</option>}
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      {/* "Other" says nothing about the item, so the user must describe it. */}
      {needsRemark(form.category) && (
        <label className={styles.wide}>
          <span>
            Remark <b className={styles.required}>Required</b>
          </span>
          <input value={form.remark} onChange={set("remark")} required maxLength={300} placeholder="What is it? e.g. Bean bag, room divider, wall mirror" />
        </label>
      )}
      <label>
        <span>Price (RM, optional)</span>
        <input value={form.price} onChange={set("price")} inputMode="decimal" />
      </label>
      <div className={`${styles.wide} ${styles.dims}`}>
        <span>Real size (cm) · width × depth × height</span>
        <div>
          <input value={form.w} onChange={set("w")} inputMode="decimal" aria-label="Width in cm" placeholder="W" required />
          <input value={form.d} onChange={set("d")} inputMode="decimal" aria-label="Depth in cm" placeholder="D" required />
          <input value={form.h} onChange={set("h")} inputMode="decimal" aria-label="Height in cm" placeholder="H" required />
        </div>
      </div>
      <label className={styles.wide}>
        <span>Seller link (optional)</span>
        <input value={form.sellerUrl} onChange={set("sellerUrl")} type="url" placeholder="https://" />
      </label>
      <FileDrop
        label="Photo (optional)"
        hint="JPG, PNG or WebP, up to 10 MB"
        accept="image/jpeg,image/png,image/webp"
        icon="scan"
        file={photo.file}
        onFile={photo.onFile}
        existing={photo.existing}
        onClearExisting={photo.onClearExisting}
        disabled={disabled}
      />
      <FileDrop
        label={modelRequired ? "3D model" : "3D model (optional)"}
        hint=".glb from Hi3D Agent or the seller, up to 100 MB"
        accept=".glb,model/gltf-binary"
        icon="spark"
        file={model.file}
        onFile={model.onFile}
        existing={model.existing}
        onClearExisting={model.onClearExisting}
        disabled={disabled}
      />
      {!modelRequired && <p className={`inspector-hint ${styles.wide}`}>Without a model the item is placed as a true-size box.</p>}
    </>
  );
}
