"use client";

import { useEffect, useState } from "react";
import type { Opening } from "@/domain/plan/plan";
import { catalogueApi, type PresetDto } from "../../catalogue/catalogue-api";
import { FurnitureThumb } from "../../ui/furniture-thumb";
import { Icon } from "../../ui/icon";
import { editorStore } from "../store";

/** Catalogue category that holds the models for each kind of opening (matched ignoring case). */
export const OPENING_CATEGORY: Record<"door" | "window", string> = { door: "Door", window: "Window" };

// One catalogue request per page; every door and window panel reuses it.
let catalogue: Promise<PresetDto[]> | null = null;
const loadCatalogue = () => {
  catalogue ??= catalogueApi.list().catch((e: unknown) => {
    catalogue = null; // let the next panel try again
    throw e;
  });
  return catalogue;
};

/**
 * Door / Window model picker: every preset in the matching catalogue category, shown as snapshot
 * pictures. Clicking one puts it in the opening, stretched to the opening's width and height and
 * the wall's thickness.
 */
export function OpeningModelPicker({ opening, wallThickness, readOnly }: { opening: Opening; wallThickness: number; readOnly: boolean }) {
  const kind = opening.kind === "door" ? "door" : "window";
  const category = OPENING_CATEGORY[kind];
  const [presets, setPresets] = useState<PresetDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    loadCatalogue()
      .then((list) => live && setPresets(list.filter((p) => p.category.trim().toLowerCase() === category.toLowerCase())))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : "Couldn't load the catalogue"));
    return () => {
      live = false;
    };
  }, [category]);

  const apply = (preset: PresetDto | null) => {
    const store = editorStore.getState();
    store.changeOpening({ ...opening, model: preset?.modelUrl ? { presetId: preset.id, name: preset.name, modelUrl: preset.modelUrl } : null });
    store.notify("info", preset ? `${preset.name} fitted to ${opening.width} × ${wallThickness} × ${opening.height} cm` : `${category} model removed`);
  };

  const current = opening.model?.presetId ?? null;
  const usable = (presets ?? []).filter((p) => p.modelUrl);

  return (
    <div className="opening-models">
      <p className="inspector-hint">
        {opening.model ? (
          <>
            Showing <b>{opening.model.name}</b>, fitted to {opening.width} × {wallThickness} × {opening.height} cm (W × D × H).
          </>
        ) : (
          <>Pick a model; it is fitted to this {kind}&apos;s {opening.width} × {wallThickness} × {opening.height} cm (W × D × H).</>
        )}
      </p>
      {error && <p className="form-error">{error}</p>}
      {!presets && !error && <p className="layer-empty">Loading {category.toLowerCase()} models…</p>}
      {presets && usable.length === 0 && (
        <p className="layer-empty">
          No {category.toLowerCase()} models yet. An administrator can add them in the catalogue under the &ldquo;{category}&rdquo; category.
        </p>
      )}
      {usable.length > 0 && (
        <div className="opening-models__grid" role="radiogroup" aria-label={`${category} model`}>
          <button type="button" role="radio" aria-checked={current === null} disabled={readOnly} onClick={() => apply(null)}>
            <span className="opening-models__thumb opening-models__thumb--none">
              <Icon name="x" size={18} />
            </span>
            <b>None</b>
          </button>
          {usable.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={current === p.id} disabled={readOnly} onClick={() => apply(p)} title={p.name}>
              <span className="opening-models__thumb">
                <FurnitureThumb modelUrl={p.modelUrl} sourceImageUrl={p.sourceImageUrl} dims={p.dims} fallback={<Icon name="door" size={18} />} />
              </span>
              <b>{p.name}</b>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
