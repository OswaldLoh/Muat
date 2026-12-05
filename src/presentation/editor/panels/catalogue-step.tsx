"use client";

import { useEffect, useMemo, useState } from "react";
import { PRESET_CATEGORIES, type PresetCategory } from "@/domain/furniture/preset";
import { formatDimensions } from "@/domain/shared/dimensions";
import { catalogueApi, type PresetDto } from "../../catalogue/catalogue-api";
import { useI18n } from "../../i18n/provider";
import { categoryLabel } from "../../i18n/labels";
import { LOCALE_LABELS } from "../../i18n/locales";
import { Icon } from "../../ui/icon";
import { Status } from "../../ui/primitives";
import { editorStore } from "../store";

/**
 * "Catalogue" in Add furniture: presets an administrator added, filterable by category and name.
 * Placing one links the new item to the preset (itemId), so its 3D model is shared, not copied.
 */
export function CatalogueStep({ onDone }: { onDone: () => void }) {
  const { t, locale } = useI18n();
  const [presets, setPresets] = useState<PresetDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<PresetCategory | "all">("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let live = true;
    catalogueApi
      .list()
      .then((list) => live && setPresets(list))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : t("cat.loadFailed")));
    return () => {
      live = false;
    };
  }, [t]);

  const categories = useMemo(() => PRESET_CATEGORIES.filter((c) => presets?.some((p) => p.category === c)), [presets]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (presets ?? []).filter((p) => (category === "all" || p.category === category) && (!q || p.name.toLowerCase().includes(q)));
  }, [presets, category, query]);

  const place = (p: PresetDto) => {
    const { name, dims, modelUrl, sourceImageUrl, sellerUrl, priceRM } = p;
    editorStore.getState().addItem({ name, dims, modelUrl, sourceImageUrl, sellerUrl, priceRM, itemId: p.id });
    editorStore.getState().notify("info", t("cat.placed", { name }));
    onDone();
  };

  return (
    <div className="library-step catalogue-step">
      {error && <p className="form-error">{error}</p>}
      {!presets && !error && <p className="flow-hint">{t("cat.loading")}</p>}
      {presets && presets.length === 0 && <p className="flow-hint">{t("cat.empty")}</p>}
      {presets && presets.length > 0 && (
        <div className="catalogue-filters">
          <div className="catalogue-chips" role="radiogroup" aria-label={t("cat.category")}>
            {(["all", ...categories] as const).map((c) => (
              <button key={c} type="button" role="radio" aria-checked={category === c} onClick={() => setCategory(c)}>
                {c === "all" ? t("cat.all", { n: presets.length }) : categoryLabel(c, t)}
              </button>
            ))}
          </div>
          <input type="search" placeholder={t("cat.search")} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t("cat.search")} />
        </div>
      )}
      {presets && presets.length > 0 && shown.length === 0 && <p className="flow-hint">{t("cat.noMatch")}</p>}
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
            <Status type={p.modelUrl ? "fits" : "tight"}>{p.modelUrl ? t("cat.model") : t("cat.box")}</Status>
            <small className="library-room">
              {categoryLabel(p.category, t)}
              {p.priceRM !== null ? ` · RM ${p.priceRM.toLocaleString(LOCALE_LABELS[locale].dateLocale)}` : ""}
            </small>
          </button>
        ))}
      </div>
    </div>
  );
}
