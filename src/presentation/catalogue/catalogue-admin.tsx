"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  PRESET_CATEGORIES,
  type PresetCategory,
} from "@/domain/furniture/preset";
import { ProductSidebar } from "../app-home/product-sidebar";
import { api } from "../editor/api";
import { useI18n, useT } from "../i18n/provider";
import { categoryLabel } from "../i18n/labels";
import { LOCALE_LABELS } from "../i18n/locales";
import { FileDrop } from "../ui/file-drop";
import { Icon } from "../ui/icon";
import { Status } from "../ui/primitives";
import styles from "./catalogue-admin.module.css";
import { catalogueApi, type PresetDto } from "./catalogue-api";

/** One row of the report: a catalogue preset, or an item a user added in their rooms. */
type Row = {
  id: string;
  source: "catalogue" | "user";
  name: string;
  category: string | null;
  dims: { w: number; d: number; h: number };
  priceRM: number | null;
  modelUrl: string | null;
  sourceImageUrl: string | null;
  sellerUrl: string | null;
  usedIn: string | null;
  /** Focused furniture editor for this row; null when a user item is no longer in any room. */
  href: string | null;
  createdAt: string;
};

type SortKey = "name" | "category" | "size" | "price" | "added";
type Filters = {
  q: string;
  source: "all" | Row["source"];
  category: string;
  model: "any" | "yes" | "no";
  minPrice: string;
  maxPrice: string;
};
const noFilters: Filters = {
  q: "",
  source: "all",
  category: "all",
  model: "any",
  minPrice: "",
  maxPrice: "",
};

const toPreset = (r: Row): PresetDto => ({
  id: r.id,
  name: r.name,
  category: (r.category ?? "Other") as PresetCategory,
  dims: r.dims,
  modelUrl: r.modelUrl,
  sourceImageUrl: r.sourceImageUrl,
  sellerUrl: r.sellerUrl,
  priceRM: r.priceRM,
  createdAt: r.createdAt,
});
const fromPreset = (p: PresetDto): Row => ({
  ...p,
  source: "catalogue",
  usedIn: null,
  href: `/app/catalogue/${encodeURIComponent(p.id)}`,
});
const num = (v: string) => (v.trim() === "" ? NaN : Number(v));
const errorText = (e: unknown, fallback: string) =>
  e instanceof Error && e.message ? e.message : fallback;
const rm = (v: number | null, locale: string) =>
  v === null ? "—" : `RM ${v.toLocaleString(locale)}`;
const date = (iso: string, locale: string) =>
  new Date(iso).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

/**
 * Administrator report of furniture: catalogue presets and items users added, in one table with
 * filters on every field, sortable columns, and "Add furniture" to put a new preset in the catalogue.
 */
export function CatalogueAdmin() {
  const { t, locale } = useI18n();
  const dateLocale = LOCALE_LABELS[locale].dateLocale;
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>(noFilters);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({
    key: "added",
    dir: -1,
  });
  const [adding, setAdding] = useState(false);
  // Catalogue row being edited in the same dialog as "Add furniture".
  const [editing, setEditing] = useState<PresetDto | null>(null);

  useEffect(() => {
    Promise.all([catalogueApi.list(), api.listFurniture()])
      .then(([presets, library]) =>
        setRows([
          ...presets.map(fromPreset),
          ...library.map(({ usedAt, ...i }): Row => ({
            ...i,
            source: "user",
            category: null,
            href: usedAt ? `/planner/${encodeURIComponent(usedAt.projectId)}/furniture/${encodeURIComponent(usedAt.furnitureId)}` : null,
          })),
        ]),
      )
      .catch((e) => setError(errorText(e, t("adm.loadFailed"))));
  }, [t]);

  const set = <K extends keyof Filters>(key: K, value: Filters[K]) =>
    setFilters((f) => ({ ...f, [key]: value }));
  const filtered = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    const min = num(filters.minPrice);
    const max = num(filters.maxPrice);
    const list = (rows ?? []).filter(
      (r) =>
        (!q ||
          r.name.toLowerCase().includes(q) ||
          (r.sellerUrl ?? "").toLowerCase().includes(q) ||
          (r.usedIn ?? "").toLowerCase().includes(q)) &&
        (filters.source === "all" || r.source === filters.source) &&
        (filters.category === "all" ||
          (filters.category === "none"
            ? r.category === null
            : r.category === filters.category)) &&
        (filters.model === "any" ||
          (filters.model === "yes") === Boolean(r.modelUrl)) &&
        (!Number.isFinite(min) || (r.priceRM !== null && r.priceRM >= min)) &&
        (!Number.isFinite(max) || (r.priceRM !== null && r.priceRM <= max)),
    );
    const value = (r: Row): string | number => {
      switch (sort.key) {
        case "name":
          return r.name.toLowerCase();
        case "category":
          return r.category ?? "~";
        case "size":
          return r.dims.w * r.dims.d * r.dims.h;
        case "price":
          return r.priceRM ?? -1;
        case "added":
          return r.createdAt;
      }
    };
    return [...list].sort((a, b) =>
      value(a) < value(b) ? -sort.dir : value(a) > value(b) ? sort.dir : 0,
    );
  }, [rows, filters, sort]);

  const active = JSON.stringify(filters) !== JSON.stringify(noFilters);
  const withModel = filtered.filter((r) => r.modelUrl).length;

  const sortBy = (key: SortKey) =>
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === 1 ? -1 : 1 }
        : { key, dir: key === "added" ? -1 : 1 },
    );
  const header = (key: SortKey, label: string) => (
    <th
      aria-sort={
        sort.key === key
          ? sort.dir === 1
            ? "ascending"
            : "descending"
          : "none"
      }
    >
      <button type="button" onClick={() => sortBy(key)}>
        {label}
        <span className={sort.key === key ? styles.sortOn : styles.sortOff}>
          {sort.key === key && sort.dir === 1 ? "▲" : "▼"}
        </span>
      </button>
    </th>
  );

  const remove = async (r: Row) => {
    if (
      !window.confirm(
        t("adm.confirmRemove", { name: r.name }),
      )
    )
      return;
    setError(null);
    try {
      await catalogueApi.remove(r.id);
      setRows((list) => (list ?? []).filter((x) => x.id !== r.id));
      setNotice(t("adm.removed", { name: r.name }));
    } catch (err) {
      setError(errorText(err, t("adm.removeFailed")));
    }
  };

  return (
    <main className="product-home">
      <ProductSidebar active="catalogue" />
      <section className="home-main">
        <div className={styles.page}>
          <header className={styles.head}>
            <div>
              <span className="eyebrow">{t("adm.eyebrow")}</span>
              <h1>{t("adm.title")}</h1>
              <p>{t("adm.lead")}</p>
            </div>
            <button
              className="app-button app-button--primary"
              type="button"
              onClick={() => setAdding(true)}
            >
              {t("adm.add")}
            </button>
          </header>

          <div
            className={styles.filters}
            role="search"
            aria-label={t("adm.filter.aria")}
          >
            <label className={styles.search}>
              <span>{t("adm.filter.search")}</span>
              <input
                type="search"
                value={filters.q}
                onChange={(e) => set("q", e.target.value)}
                placeholder={t("adm.filter.searchPh")}
              />
            </label>
            <label>
              <span>{t("adm.filter.source")}</span>
              <select
                value={filters.source}
                onChange={(e) =>
                  set("source", e.target.value as Filters["source"])
                }
              >
                <option value="all">{t("adm.filter.all")}</option>
                <option value="catalogue">{t("adm.filter.catalogue")}</option>
                <option value="user">{t("adm.filter.user")}</option>
              </select>
            </label>
            <label>
              <span>{t("adm.filter.category")}</span>
              <select
                value={filters.category}
                onChange={(e) => set("category", e.target.value)}
              >
                <option value="all">{t("adm.filter.all")}</option>
                {PRESET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {categoryLabel(c, t)}
                  </option>
                ))}
                <option value="none">{t("adm.filter.noCat")}</option>
              </select>
            </label>
            <label>
              <span>{t("adm.filter.model")}</span>
              <select
                value={filters.model}
                onChange={(e) =>
                  set("model", e.target.value as Filters["model"])
                }
              >
                <option value="any">{t("adm.filter.any")}</option>
                <option value="yes">{t("adm.filter.yes")}</option>
                <option value="no">{t("adm.filter.no")}</option>
              </select>
            </label>
            <label className={styles.price}>
              <span>{t("adm.filter.price")}</span>
              <div>
                <input
                  inputMode="decimal"
                  value={filters.minPrice}
                  onChange={(e) => set("minPrice", e.target.value)}
                  placeholder={t("adm.filter.min")}
                  aria-label={t("adm.filter.minAria")}
                />
                <input
                  inputMode="decimal"
                  value={filters.maxPrice}
                  onChange={(e) => set("maxPrice", e.target.value)}
                  placeholder={t("adm.filter.max")}
                  aria-label={t("adm.filter.maxAria")}
                />
              </div>
            </label>
            <button
              className="app-button app-button--ghost"
              type="button"
              onClick={() => setFilters(noFilters)}
              disabled={!active}
            >
              {t("adm.filter.clear")}
            </button>
          </div>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {notice && <p className={styles.notice}>{notice}</p>}

          <div className={styles.tableCard}>
            <p className={styles.summary}>
              {rows === null
                ? t("adm.loading")
                : `${t("adm.summary", { n: filtered.length, total: rows.length, models: withModel })}${active ? t("adm.summary.filtered") : ""}`}
            </p>
            <div className={styles.scroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    {header("name", t("adm.col.item"))}
                    <th>{t("adm.col.source")}</th>
                    {header("category", t("adm.col.category"))}
                    {header("size", t("adm.col.size"))}
                    {header("price", t("adm.col.price"))}
                    <th>{t("adm.col.model")}</th>
                    <th>{t("adm.col.used")}</th>
                    {header("added", t("adm.col.added"))}
                    <th aria-label={t("adm.col.actions")} />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr
                      key={`${r.source}-${r.id}`}
                      className={r.href ? styles.rowLink : undefined}
                      title={r.href ? undefined : t("adm.orphan")}
                      // The whole row opens the item; the menu and links inside keep their own clicks.
                      onClick={(e) => {
                        if (!r.href || (e.target as HTMLElement).closest("button, a, [role=menu]")) return;
                        router.push(r.href);
                      }}
                    >
                      <td>
                        <div className={styles.item}>
                          <RowThumb row={r} />
                          <div>
                            {r.href ? (
                              <Link className={styles.nameLink} href={r.href}>
                                {r.name}
                              </Link>
                            ) : (
                              <b>{r.name}</b>
                            )}
                            {r.sellerUrl && (
                              <a
                                href={r.sellerUrl}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {t("adm.seller")}
                              </a>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <span
                          className={
                            r.source === "catalogue"
                              ? styles.badgeCatalogue
                              : styles.badgeUser
                          }
                        >
                          {r.source === "catalogue" ? t("adm.src.catalogue") : t("adm.src.user")}
                        </span>
                      </td>
                      <td>{r.category ? categoryLabel(r.category as PresetCategory, t) : "—"}</td>
                      <td className={styles.numeric}>
                        {Math.round(r.dims.w)} × {Math.round(r.dims.d)} ×{" "}
                        {Math.round(r.dims.h)}
                      </td>
                      <td className={styles.numeric}>{rm(r.priceRM, dateLocale)}</td>
                      <td>
                        <Status type={r.modelUrl ? "fits" : "tight"}>
                          {r.modelUrl ? t("adm.model") : t("adm.filter.no")}
                        </Status>
                      </td>
                      <td>{r.usedIn ?? "—"}</td>
                      <td className={styles.numeric}>{date(r.createdAt, dateLocale)}</td>
                      <td className={styles.actionsCell}>
                        <RowMenu
                          name={r.name}
                          editable={r.source === "catalogue"}
                          onEdit={() => setEditing(toPreset(r))}
                          onDelete={() => remove(r)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows !== null && filtered.length === 0 && (
                <p className={styles.empty}>
                  {rows.length === 0
                    ? t("adm.empty.none")
                    : t("adm.empty.filters")}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {adding && (
        <PresetDialog
          onClose={() => setAdding(false)}
          onSaved={(p) => {
            setRows((list) => [fromPreset(p), ...(list ?? [])]);
            setNotice(t("adm.inCatalogue", { name: p.name }));
            setAdding(false);
          }}
        />
      )}
      {editing && (
        <PresetDialog
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={(p) => {
            setRows((list) => (list ?? []).map((r) => (r.source === "catalogue" && r.id === p.id ? fromPreset(p) : r)));
            setNotice(t("adm.updated", { name: p.name }));
            setEditing(null);
          }}
        />
      )}
    </main>
  );
}

type Form = {
  name: string;
  category: PresetCategory;
  w: string;
  d: string;
  h: string;
  price: string;
  sellerUrl: string;
};
const emptyForm: Form = {
  name: "",
  category: "Sofas & chairs",
  w: "",
  d: "",
  h: "",
  price: "",
  sellerUrl: "",
};

/**
 * "Add furniture" for the catalogue: true size, category, optional price, seller link, photo and
 * .glb. With `initial` it edits that preset instead: fields prefilled, the current photo and model
 * kept unless replaced or removed.
 */
function PresetDialog({
  initial,
  onClose,
  onSaved,
}: {
  initial?: PresetDto;
  onClose: () => void;
  onSaved: (p: PresetDto) => void;
}) {
  const t = useT();
  const [form, setForm] = useState<Form>(() =>
    initial
      ? {
          name: initial.name,
          category: initial.category,
          w: String(initial.dims.w),
          d: String(initial.dims.d),
          h: String(initial.dims.h),
          price: initial.priceRM === null ? "" : String(initial.priceRM),
          sellerUrl: initial.sellerUrl ?? "",
        }
      : emptyForm,
  );
  // Files already on the preset (edit): kept until replaced by a new file or removed.
  const [keptPhoto, setKeptPhoto] = useState<string | null>(initial?.sourceImageUrl ?? null);
  const [keptModel, setKeptModel] = useState<string | null>(initial?.modelUrl ?? null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [model, setModel] = useState<File | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof Form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const dims = { w: num(form.w), d: num(form.d), h: num(form.h) };
    if (![dims.w, dims.d, dims.h].every((v) => Number.isFinite(v) && v > 0))
      return setError(t("adm.dlg.dims"));
    const price = num(form.price);
    if (form.price.trim() && !(price >= 0))
      return setError(t("adm.dlg.price"));
    try {
      let sourceImageUrl: string | null = keptPhoto;
      let modelUrl: string | null = keptModel;
      if (photo) {
        setBusy(t("adm.dlg.upPhoto"));
        sourceImageUrl = (await api.uploadImage(photo)).url;
      }
      if (model) {
        setBusy(t("adm.dlg.upModel"));
        modelUrl = (await api.uploadModel(model)).modelUrl;
      }
      const details = {
        name: form.name.trim(),
        category: form.category,
        dims,
        modelUrl,
        sourceImageUrl,
        sellerUrl: form.sellerUrl.trim() || null,
        priceRM: form.price.trim() ? price : null,
      };
      setBusy(initial ? t("adm.dlg.saving") : t("adm.dlg.adding"));
      onSaved(initial ? await catalogueApi.update(initial.id, details) : await catalogueApi.add(details));
    } catch (err) {
      setError(errorText(err, initial ? t("adm.dlg.saveFailed") : t("adm.dlg.addFailed")));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="flow-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={initial ? t("adm.dlg.editAria", { name: initial.name }) : t("adm.dlg.addAria")}
    >
      <form className={`flow-panel ${styles.dialog}`} onSubmit={submit}>
        <header className="flow-panel__header">
          <div>
            <span className="eyebrow">{t("adm.dlg.eyebrow")}</span>
            <h2>{initial ? t("adm.dlg.editTitle") : t("adm.dlg.addTitle")}</h2>
          </div>
          <button
            type="button"
            aria-label={t("adm.dlg.close")}
            onClick={onClose}
            disabled={Boolean(busy)}
          >
            <Icon name="x" size={18} />
          </button>
        </header>
        <div className={styles.form}>
          <label className={styles.wide}>
            <span>{t("adm.dlg.name")}</span>
            <input
              value={form.name}
              onChange={set("name")}
              required
              maxLength={200}
              placeholder={t("adm.dlg.namePh")}
              autoFocus
            />
          </label>
          <label>
            <span>{t("adm.dlg.category")}</span>
            <select value={form.category} onChange={set("category")}>
              {PRESET_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {categoryLabel(c, t)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{t("adm.dlg.price.label")}</span>
            <input
              value={form.price}
              onChange={set("price")}
              inputMode="decimal"
            />
          </label>
          <div className={`${styles.wide} ${styles.dims}`}>
            <span>{t("adm.dlg.size")}</span>
            <div>
              <input
                value={form.w}
                onChange={set("w")}
                inputMode="decimal"
                aria-label={t("add.f.w")}
                placeholder="W"
                required
              />
              <input
                value={form.d}
                onChange={set("d")}
                inputMode="decimal"
                aria-label={t("add.f.d")}
                placeholder="D"
                required
              />
              <input
                value={form.h}
                onChange={set("h")}
                inputMode="decimal"
                aria-label={t("add.f.h")}
                placeholder="H"
                required
              />
            </div>
          </div>
          <label className={styles.wide}>
            <span>{t("adm.dlg.seller")}</span>
            <input
              value={form.sellerUrl}
              onChange={set("sellerUrl")}
              type="url"
              placeholder="https://"
            />
          </label>
          <FileDrop
            label={t("adm.dlg.photo")}
            hint={t("adm.dlg.photoHint")}
            accept="image/jpeg,image/png,image/webp"
            icon="scan"
            file={photo}
            onFile={setPhoto}
            existing={keptPhoto ? { name: t("adm.dlg.curPhoto"), previewUrl: keptPhoto } : null}
            onClearExisting={() => setKeptPhoto(null)}
            disabled={Boolean(busy)}
          />
          <FileDrop
            label={t("adm.dlg.model")}
            hint={t("adm.dlg.modelHint")}
            accept=".glb,model/gltf-binary"
            icon="spark"
            file={model}
            onFile={setModel}
            existing={keptModel ? { name: t("adm.dlg.curModel") } : null}
            onClearExisting={() => setKeptModel(null)}
            disabled={Boolean(busy)}
          />
          <p className={`inspector-hint ${styles.wide}`}>
            {t("adm.dlg.noModel")}
          </p>
          {error && (
            <p className={`form-error ${styles.wide}`} role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className={styles.actions}>
          <button
            className="app-button app-button--secondary"
            type="button"
            onClick={onClose}
            disabled={Boolean(busy)}
          >
            {t("adm.dlg.cancel")}
          </button>
          <button
            className="app-button app-button--primary"
            type="submit"
            disabled={Boolean(busy)}
          >
            {busy ?? (initial ? t("adm.dlg.saveBtn") : t("adm.dlg.addBtn"))}
          </button>
        </footer>
      </form>
    </div>
  );
}

// WebGL thumbnail, loaded in the browser only (same as the dashboard's furniture cards).
const ModelThumbnail = dynamic(() => import("../editor/scene/model-preview").then((m) => m.ModelThumbnail), { ssr: false });

/**
 * Row picture, in the dashboard's order: the 3D model if there is one, else the photo, else a
 * box. The model canvas mounts only once the row scrolls into view (browsers cap WebGL canvases).
 */
function RowThumb({ row }: { row: Row }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !row.modelUrl) return;
    const io = new IntersectionObserver(([entry]) => entry.isIntersecting && setVisible(true), { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, [row.modelUrl]);
  return (
    <span ref={ref} className={styles.thumb}>
      {row.modelUrl && visible ? (
        <ModelThumbnail url={row.modelUrl} dims={row.dims} />
      ) : row.sourceImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={row.sourceImageUrl} alt="" />
      ) : (
        <span className={styles.box} aria-hidden="true" />
      )}
    </span>
  );
}

/** "⋯" button with Edit and Delete. Items users added are edited in their own room, so both are disabled. */
function RowMenu({ name, editable, onEdit, onDelete }: { name: string; editable: boolean; onEdit: () => void; onDelete: () => void }) {
  const t = useT();
  // Fixed position from the button, so the table's scroll box cannot clip the menu.
  const [open, setOpen] = useState<{ top: number; right: number; up: boolean } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (open) return setOpen(null);
    const r = e.currentTarget.getBoundingClientRect();
    const up = window.innerHeight - r.bottom < 150;
    setOpen({ top: up ? r.top - 4 : r.bottom + 4, right: window.innerWidth - r.right, up });
  };
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(null);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    const dismiss = () => setOpen(null);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [open]);
  const pick = (action: () => void) => () => {
    setOpen(null);
    action();
  };
  return (
    <div className={styles.menu} ref={ref}>
      <button type="button" className={styles.menuButton} aria-label={t("adm.menu.aria", { name })} aria-haspopup="menu" aria-expanded={Boolean(open)} onClick={toggle}>
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <div
          className={styles.menuList}
          role="menu"
          style={{ top: open.top, right: open.right, transform: open.up ? "translateY(-100%)" : undefined }}
        >
          <button type="button" role="menuitem" disabled={!editable} onClick={pick(onEdit)}>
            {t("adm.menu.edit")}
          </button>
          <button type="button" role="menuitem" className={styles.menuDanger} disabled={!editable} onClick={pick(onDelete)}>
            {t("adm.menu.delete")}
          </button>
          {!editable && <p className={styles.menuNote}>{t("adm.menu.note")}</p>}
        </div>
      )}
    </div>
  );
}
