"use client";

import { useEffect, useMemo, useState } from "react";
import { formatDimensions } from "@/domain/shared/dimensions";
import { catalogueApi, type PresetDto } from "../../catalogue/catalogue-api";
import { Icon } from "../../ui/icon";
import { Status } from "../../ui/primitives";
import { editorStore } from "../store";

/**
 * "Catalogue" in Add furniture: presets an administrator added, filterable by category and name.
 * Placing one links the new item to the preset (itemId), so its 3D model is shared, not copied.
 */
export function CatalogueStep({ onDone }: { onDone: () => void }) {
  const [presets, setPresets] = useState<PresetDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let live = true;
    catalogueApi
      .list()
      .then((list) => live && setPresets(list))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : "Couldn't load the catalogue"));
    return () => {
      live = false;
    };
  }, []);

  // Categories that have at least one preset, alphabetically (administrators manage the list).
  const categories = useMemo(() => [...new Set((presets ?? []).map((p) => p.category))].sort((a, b) => a.localeCompare(b)), [presets]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (presets ?? []).filter((p) => (category === "all" || p.category === category) && (!q || p.name.toLowerCase().includes(q)));
  }, [presets, category, query]);

  const place = (p: PresetDto) => {
    const { name, dims, modelUrl, sourceImageUrl, sellerUrl, priceRM } = p;
    editorStore.getState().addItem({ name, dims, modelUrl, sourceImageUrl, sellerUrl, priceRM, itemId: p.id });
    editorStore.getState().notify("info", `${name} placed at its real size`);
    onDone();
  };

  return (
    <div className="library-step catalogue-step">
      {error && <p className="form-error">{error}</p>}
      {!presets && !error && <p className="flow-hint">Loading the catalogue…</p>}
      {presets && presets.length === 0 && <p className="flow-hint">The catalogue is empty for now. Administrators add items from the dashboard.</p>}
      {presets && presets.length > 0 && (
        <div className="catalogue-filters">
          <div className="catalogue-chips" role="radiogroup" aria-label="Category">
            {["all", ...categories].map((c) => (
              <button key={c} type="button" role="radio" aria-checked={category === c} onClick={() => setCategory(c)}>
                {c === "all" ? `All (${presets.length})` : c}
              </button>
            ))}
          </div>
          <input type="search" placeholder="Search the catalogue" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search the catalogue" />
        </div>
      )}
      {presets && presets.length > 0 && shown.length === 0 && <p className="flow-hint">Nothing matches. Try another category or word.</p>}
      <div className="library-grid">
        {shown.map((p) => (
          <button type="button" key={p.id} onClick={() => place(p)}>
            <div className="library-thumb">
              {p.sourceImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.sourceImageUrl} alt="" />
              ) : (
                <Icon name="layers" size={22} />
              )}
            </div>
            <b>{p.name}</b>
            <small>{formatDimensions(p.dims)}</small>
            <Status type={p.modelUrl ? "fits" : "tight"}>{p.modelUrl ? "3D model" : "Box only"}</Status>
            <small className="library-room">
              {p.category}
              {p.priceRM !== null ? ` · RM ${p.priceRM.toLocaleString("en-MY")}` : ""}
            </small>
          </button>
        ))}
      </div>
    </div>
  );
}
