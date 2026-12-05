"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Dimensions } from "@/domain/shared/dimensions";
import { formatDimensions } from "@/domain/shared/dimensions";
import { catalogueApi } from "../../catalogue/catalogue-api";
import { FurnitureThumb } from "../../ui/furniture-thumb";
import { Icon } from "../../ui/icon";
import { api, ApiError } from "../api";
import { editorStore } from "../store";
import { OPENING_CATEGORY } from "./opening-model-picker";

const OPENING_CATEGORIES = Object.values(OPENING_CATEGORY).map((c) => c.toLowerCase());

/** One card in the browser: a catalogue preset or an item from one of the user's other rooms. */
type BrowseItem = {
  key: string;
  id: string;
  source: "catalogue" | "mine";
  name: string;
  dims: Dimensions;
  modelUrl: string | null;
  sourceImageUrl: string | null;
  sellerUrl: string | null;
  priceRM: number | null;
  category: string | null;
  remark: string | null;
  usedIn: string | null;
};

type Source = "all" | "catalogue" | "mine";

export type CreateAction = {
  key: string;
  icon: "scan" | "spark" | "measure" | "layers";
  title: string;
  text: string;
  onClick: () => void;
  disabled?: boolean;
  disabledText?: string;
};

const errorText = (e: unknown, fallback: string) => (e instanceof ApiError || e instanceof Error ? e.message : fallback);

/**
 * First screen of Add furniture: every item the user can place right away (catalogue presets and
 * furniture from their other rooms) as a browsable grid, with the ways to create a new item
 * stacked on the right. Clicking a card places it in the room at its real size.
 */
export function FurnitureBrowser({ actions, onDone }: { actions: CreateAction[]; onDone: () => void }) {
  const [items, setItems] = useState<BrowseItem[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [source, setSource] = useState<Source>("all");
  const [category, setCategory] = useState<string>("all");
  const [query, setQuery] = useState("");
  // The category list administrators manage (Administrator → Categories), so every category shows,
  // including ones with no items yet. Null until loaded (or if it fails: then from the items).
  const [managed, setManaged] = useState<string[] | null>(null);

  useEffect(() => {
    let live = true;
    catalogueApi
      .categories()
      .then((list) => live && setManaged(list.map((c) => c.name)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    void Promise.allSettled([catalogueApi.list(), api.listFurniture()]).then(([presets, library]) => {
      if (!live) return;
      const next: BrowseItem[] = [];
      const failed: string[] = [];
      if (presets.status === "fulfilled") {
        for (const p of presets.value) {
          // Door and Window models go into a wall's opening (select the door or window), not the floor.
          if (OPENING_CATEGORIES.includes(p.category.trim().toLowerCase())) continue;
          next.push({
            key: `catalogue:${p.id}`,
            id: p.id,
            source: "catalogue",
            name: p.name,
            dims: p.dims,
            modelUrl: p.modelUrl,
            sourceImageUrl: p.sourceImageUrl,
            sellerUrl: p.sellerUrl,
            priceRM: p.priceRM,
            category: p.category,
            remark: p.remark,
            usedIn: null,
          });
        }
      } else failed.push(`Couldn't load the catalogue: ${errorText(presets.reason, "unknown error")}`);
      if (library.status === "fulfilled") {
        // Older copies of one product (same model, or same name and size) show once.
        const seen = new Set<string>();
        for (const f of library.value) {
          const dedupe = f.modelUrl ?? `${f.name}|${f.dims.w}|${f.dims.d}|${f.dims.h}`;
          if (seen.has(dedupe)) continue;
          seen.add(dedupe);
          next.push({
            key: `mine:${f.id}`,
            id: f.id,
            source: "mine",
            name: f.name,
            dims: f.dims,
            modelUrl: f.modelUrl,
            sourceImageUrl: f.sourceImageUrl,
            sellerUrl: f.sellerUrl,
            priceRM: f.priceRM,
            category: f.category,
            remark: f.remark,
            usedIn: f.usedIn,
          });
        }
      } else failed.push(`Couldn't load your furniture: ${errorText(library.reason, "unknown error")}`);
      // Items with a real 3D model first; otherwise keep the order the server gave.
      next.sort((a, b) => Number(Boolean(b.modelUrl)) - Number(Boolean(a.modelUrl)));
      setItems(next);
      setErrors(failed);
    });
    return () => {
      live = false;
    };
  }, []);

  const counts = useMemo(() => {
    const all = items ?? [];
    return { all: all.length, catalogue: all.filter((i) => i.source === "catalogue").length, mine: all.filter((i) => i.source === "mine").length };
  }, [items]);

  // Every managed category plus any older name an item still uses; never Door or Window, whose
  // models go into a wall's openings. Compared ignoring case and spaces, like the admin does.
  const norm = (c: string) => c.trim().toLowerCase();
  const categories = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const c of [...(managed ?? []), ...(items ?? []).flatMap((i) => (i.category ? [i.category] : []))]) {
      if (!OPENING_CATEGORIES.includes(norm(c)) && !byKey.has(norm(c))) byKey.set(norm(c), c.trim());
    }
    return [...byKey.values()].sort((a, b) => a.localeCompare(b));
  }, [managed, items]);

  // Items per category within the current source tab, for the counts on the chips.
  const perCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const i of items ?? []) {
      if (i.category && (source === "all" || i.source === source)) counts.set(norm(i.category), (counts.get(norm(i.category)) ?? 0) + 1);
    }
    return counts;
  }, [items, source]);

  // A category that was renamed or removed while it was selected falls back to "all".
  const activeCategory = category === "all" || categories.some((c) => norm(c) === norm(category)) ? category : "all";

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (items ?? []).filter(
      (i) =>
        (source === "all" || i.source === source) &&
        (activeCategory === "all" || (i.category !== null && norm(i.category) === norm(activeCategory))) &&
        (!q || i.name.toLowerCase().includes(q) || (i.category ?? "").toLowerCase().includes(q)),
    );
  }, [items, source, activeCategory, query]);

  const place = (item: BrowseItem) => {
    const { name, dims, modelUrl, sourceImageUrl, sellerUrl, priceRM, category, remark } = item;
    // itemId links the placement to the preset or library entry, so the 3D model is shared, not copied.
    editorStore.getState().addItem({ name, dims, modelUrl, sourceImageUrl, sellerUrl, priceRM, category, remark, itemId: item.id });
    editorStore.getState().notify("info", `${name} placed at its real size`);
    onDone();
  };

  const pickSource = (next: Source) => setSource(next);

  return (
    <div className="furniture-browse">
      <section className="furniture-browse__main" aria-label="Available furniture">
        <div className="furniture-browse__toolbar">
          <div className="furniture-browse__tabs" role="tablist" aria-label="Source">
            <Tab active={source === "all"} onClick={() => pickSource("all")}>
              All <small>{counts.all}</small>
            </Tab>
            <Tab active={source === "catalogue"} onClick={() => pickSource("catalogue")}>
              Catalogue <small>{counts.catalogue}</small>
            </Tab>
            <Tab active={source === "mine"} onClick={() => pickSource("mine")}>
              My furniture <small>{counts.mine}</small>
            </Tab>
          </div>
          <input type="search" placeholder="Search furniture" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search furniture" />
        </div>

        {categories.length > 0 && (
          <div className="catalogue-chips furniture-browse__chips" role="radiogroup" aria-label="Category">
            {["all", ...categories].map((c) => (
              <button key={c} type="button" role="radio" aria-checked={activeCategory === c} onClick={() => setCategory(c)}>
                {c === "all" ? "All categories" : c}
                {c !== "all" && <small>{perCategory.get(norm(c)) ?? 0}</small>}
              </button>
            ))}
          </div>
        )}

        {errors.map((e) => (
          <p key={e} className="form-error">
            {e}
          </p>
        ))}

        {!items && (
          <div className="model-grid" aria-busy="true">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="model-card model-card--skeleton" />
            ))}
          </div>
        )}

        {items && items.length === 0 && errors.length === 0 && (
          <div className="furniture-browse__empty">
            <Icon name="layers" size={26} />
            <b>No furniture yet</b>
            <p>Create your first item with one of the options on the right. It will show up here for your other rooms too.</p>
          </div>
        )}

        {items && items.length > 0 && shown.length === 0 && (
          <p className="flow-hint">
            {activeCategory !== "all" && !query.trim() && !perCategory.get(norm(activeCategory))
              ? `Nothing in ${activeCategory} yet. Administrators add catalogue items under this category, or create one with the options on the right.`
              : "Nothing matches. Try another category or word."}
          </p>
        )}

        {shown.length > 0 && (
          <div className="model-grid">
            {shown.map((item) => (
              <button type="button" className="model-card" key={item.key} onClick={() => place(item)} aria-label={`Place ${item.name}`}>
                <div className="model-card__thumb">
                  <CardPreview item={item} />
                  <span className={`model-card__badge${item.modelUrl ? " model-card__badge--3d" : ""}`}>{item.modelUrl ? "3D" : "Box"}</span>
                  <span className="model-card__hover">
                    Place in room <Icon name="arrow" size={14} />
                  </span>
                </div>
                <div className="model-card__body">
                  <b title={item.name}>{item.name}</b>
                  <small>{formatDimensions(item.dims)}</small>
                  <div className="model-card__meta">
                    <span>{item.source === "catalogue" ? item.category ?? "Catalogue" : [item.category, item.usedIn ? `From ${item.usedIn}` : null].filter(Boolean).join(" · ") || "My furniture"}</span>
                    {item.priceRM !== null && <span>RM {item.priceRM.toLocaleString("en-MY")}</span>}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      <aside className="furniture-browse__create" aria-label="Create new furniture">
        <span className="eyebrow">Create new</span>
        {actions.map((a) => (
          <button type="button" key={a.key} onClick={a.onClick} disabled={a.disabled} title={a.disabled ? a.disabledText : undefined}>
            <span>
              <Icon name={a.icon} size={20} />
            </span>
            <div>
              <b>{a.title}</b>
              <small>{a.disabled && a.disabledText ? a.disabledText : a.text}</small>
            </div>
          </button>
        ))}
      </aside>
    </div>
  );
}

/** Card picture: a stored snapshot of the 3D model (one shared renderer, never a canvas per card). */
function CardPreview({ item }: { item: BrowseItem }) {
  return (
    <div className="model-card__preview">
      <FurnitureThumb modelUrl={item.modelUrl} sourceImageUrl={item.sourceImageUrl} dims={item.dims} fallback={<Icon name="layers" size={28} />} />
    </div>
  );
}

function Tab({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" role="tab" aria-selected={active} onClick={onClick}>
      {children}
    </button>
  );
}
