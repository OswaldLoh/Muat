"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { needsRemark } from "@/domain/furniture/preset";
import { ProductSidebar } from "../app-home/product-sidebar";
import { api } from "../editor/api";
import { ConfirmDialog } from "../ui/confirm-dialog";
import { FileDrop } from "../ui/file-drop";
import { Icon } from "../ui/icon";
import { Status } from "../ui/primitives";
import styles from "./catalogue-admin.module.css";
import { catalogueApi, type PresetDto } from "./catalogue-api";
import { RowMenu } from "./row-menu";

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
  /** Catalogue items in the "Other" category say what they are. */
  remark: string | null;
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
  category: r.category ?? "Other",
  dims: r.dims,
  modelUrl: r.modelUrl,
  sourceImageUrl: r.sourceImageUrl,
  sellerUrl: r.sellerUrl,
  priceRM: r.priceRM,
  remark: r.remark,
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
const rm = (v: number | null) =>
  v === null ? "—" : `RM ${v.toLocaleString("en-MY")}`;
const date = (iso: string) =>
  new Date(iso).toLocaleDateString("en-MY", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

/**
 * Administrator report of furniture: catalogue presets and items users added, in one table with
 * filters on every field, sortable columns, and "Add furniture" to put a new preset in the catalogue.
 */
export function CatalogueAdmin() {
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
  // Category names from the database (/app/categories), for the filter and the dialog.
  const [categories, setCategories] = useState<string[]>([]);

  useEffect(() => {
    catalogueApi
      .categories()
      .then((list) => setCategories(list.map((c) => c.name)))
      .catch((e) => setError(errorText(e, "Couldn't load the categories")));
    Promise.all([catalogueApi.list(), api.listFurniture()])
      .then(([presets, library]) =>
        setRows([
          ...presets.map(fromPreset),
          ...library.map(({ usedAt, ...i }): Row => ({
            ...i,
            source: "user",
            category: null,
            remark: null,
            href: usedAt ? `/planner/${encodeURIComponent(usedAt.projectId)}/furniture/${encodeURIComponent(usedAt.furnitureId)}` : null,
          })),
        ]),
      )
      .catch((e) => setError(errorText(e, "Couldn't load the furniture")));
  }, []);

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
          (r.remark ?? "").toLowerCase().includes(q)) &&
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

  // Delete asks first in a modal (ConfirmDialog), never with window.confirm.
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const askDelete = (r: Row) => {
    setDeleteError(null);
    setDeleting(r);
  };
  const remove = async () => {
    if (!deleting) return;
    const r = deleting;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await catalogueApi.remove(r.id);
      setRows((list) => (list ?? []).filter((x) => x.id !== r.id));
      setNotice(`${r.name} was removed from the catalogue.`);
      setDeleting(null);
    } catch (err) {
      setDeleteError(errorText(err, "Removing the item failed"));
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <main className="product-home">
      <ProductSidebar active="catalogue" />
      <section className="home-main">
        <div className={styles.page}>
          <header className={styles.head}>
            <div>
              <span className="eyebrow">Administrator</span>
              <h1>Furniture catalogue</h1>
              <p>
                Every item in Muat: catalogue presets you add (placed by every
                user from Add furniture → Catalogue) and items users added to
                their rooms.
              </p>
            </div>
            <button
              className="app-button app-button--primary"
              type="button"
              onClick={() => setAdding(true)}
            >
              + Add furniture
            </button>
          </header>

          <div
            className={styles.filters}
            role="search"
            aria-label="Filter furniture"
          >
            <label className={styles.search}>
              <span>Search</span>
              <input
                type="search"
                value={filters.q}
                onChange={(e) => set("q", e.target.value)}
                placeholder="Name, seller or remark"
              />
            </label>
            <label>
              <span>Source</span>
              <select
                value={filters.source}
                onChange={(e) =>
                  set("source", e.target.value as Filters["source"])
                }
              >
                <option value="all">All</option>
                <option value="catalogue">Catalogue</option>
                <option value="user">Added by users</option>
              </select>
            </label>
            <label>
              <span>Category</span>
              <select
                value={filters.category}
                onChange={(e) => set("category", e.target.value)}
              >
                <option value="all">All</option>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
                <option value="none">No category (user items)</option>
              </select>
            </label>
            <label>
              <span>3D model</span>
              <select
                value={filters.model}
                onChange={(e) =>
                  set("model", e.target.value as Filters["model"])
                }
              >
                <option value="any">Any</option>
                <option value="yes">Has a model</option>
                <option value="no">Box only</option>
              </select>
            </label>
            <label className={styles.price}>
              <span>Price (RM)</span>
              <div>
                <input
                  inputMode="decimal"
                  value={filters.minPrice}
                  onChange={(e) => set("minPrice", e.target.value)}
                  placeholder="Min"
                  aria-label="Minimum price"
                />
                <input
                  inputMode="decimal"
                  value={filters.maxPrice}
                  onChange={(e) => set("maxPrice", e.target.value)}
                  placeholder="Max"
                  aria-label="Maximum price"
                />
              </div>
            </label>
            <button
              className="app-button app-button--ghost"
              type="button"
              onClick={() => setFilters(noFilters)}
              disabled={!active}
            >
              Clear filters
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
                ? "Loading…"
                : `${filtered.length} of ${rows.length} items · ${withModel} with a 3D model${active ? " · filtered" : ""}`}
            </p>
            <div className={styles.scroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    {header("name", "Item")}
                    <th>Source</th>
                    {header("category", "Category")}
                    {header("size", "Size (W × D × H cm)")}
                    {header("price", "Price")}
                    <th>3D model</th>
                    {header("added", "Added")}
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr
                      key={`${r.source}-${r.id}`}
                      className={r.href ? styles.rowLink : undefined}
                      title={r.href ? undefined : "Not in any room any more, so it cannot be opened"}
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
                                Seller link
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
                          {r.source === "catalogue" ? "Catalogue" : "User"}
                        </span>
                      </td>
                      <td>
                        {r.category ?? "—"}
                        {r.remark && <small className={styles.remark}>{r.remark}</small>}
                      </td>
                      <td className={styles.numeric}>
                        {Math.round(r.dims.w)} × {Math.round(r.dims.d)} ×{" "}
                        {Math.round(r.dims.h)}
                      </td>
                      <td className={styles.numeric}>{rm(r.priceRM)}</td>
                      <td>
                        <Status type={r.modelUrl ? "fits" : "tight"}>
                          {r.modelUrl ? "Model" : "Box only"}
                        </Status>
                      </td>
                      <td className={styles.numeric}>{date(r.createdAt)}</td>
                      <td className={styles.actionsCell}>
                        <RowMenu
                          name={r.name}
                          items={[
                            { label: "Edit", onSelect: () => setEditing(toPreset(r)), disabled: r.source !== "catalogue" },
                            { label: "Delete", onSelect: () => askDelete(r), danger: true, disabled: r.source !== "catalogue" },
                          ]}
                          note={r.source === "catalogue" ? undefined : "Added by a user: edit it in their room."}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows !== null && filtered.length === 0 && (
                <p className={styles.empty}>
                  {rows.length === 0
                    ? "No furniture yet. Add the first catalogue item."
                    : "Nothing matches these filters."}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {adding && (
        <PresetDialog
          categories={categories}
          onClose={() => setAdding(false)}
          onSaved={(p) => {
            setRows((list) => [fromPreset(p), ...(list ?? [])]);
            setNotice(`${p.name} is in the catalogue.`);
            setAdding(false);
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          eyebrow="Delete from catalogue"
          title={`Delete “${deleting.name}”?`}
          confirmLabel="Delete item"
          busyLabel="Deleting…"
          busy={deleteBusy}
          error={deleteError}
          onConfirm={remove}
          onCancel={() => setDeleting(null)}
        >
          It disappears from the catalogue, so users can no longer add it. Rooms that already use it keep it, with its size and 3D model.
        </ConfirmDialog>
      )}
      {editing && (
        <PresetDialog
          categories={categories}
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={(p) => {
            setRows((list) => (list ?? []).map((r) => (r.source === "catalogue" && r.id === p.id ? fromPreset(p) : r)));
            setNotice(`${p.name} was updated.`);
            setEditing(null);
          }}
        />
      )}
    </main>
  );
}

type Form = {
  name: string;
  category: string;
  w: string;
  d: string;
  h: string;
  price: string;
  sellerUrl: string;
  remark: string;
};
const emptyForm: Form = {
  name: "",
  category: "",
  w: "",
  d: "",
  h: "",
  price: "",
  sellerUrl: "",
  remark: "",
};

/**
 * "Add furniture" for the catalogue: true size, category, optional price, seller link, photo and
 * .glb. With `initial` it edits that preset instead: fields prefilled, the current photo and model
 * kept unless replaced or removed.
 */
function PresetDialog({
  categories,
  initial,
  onClose,
  onSaved,
}: {
  categories: string[];
  initial?: PresetDto;
  onClose: () => void;
  onSaved: (p: PresetDto) => void;
}) {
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
          remark: initial.remark ?? "",
        }
      : { ...emptyForm, category: categories[0] ?? "" },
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
    if (!form.category) return setError("Choose a category. Add one under Administrator → Categories.");
    const remarkNeeded = needsRemark(form.category);
    if (remarkNeeded && !form.remark.trim()) return setError('Add a remark: say what this "Other" item is.');
    const dims = { w: num(form.w), d: num(form.d), h: num(form.h) };
    if (![dims.w, dims.d, dims.h].every((v) => Number.isFinite(v) && v > 0))
      return setError("Enter the real width, depth and height in cm.");
    const price = num(form.price);
    if (form.price.trim() && !(price >= 0))
      return setError("Price must be a number of ringgit.");
    try {
      let sourceImageUrl: string | null = keptPhoto;
      let modelUrl: string | null = keptModel;
      if (photo) {
        setBusy("Uploading photo…");
        sourceImageUrl = (await api.uploadImage(photo)).url;
      }
      if (model) {
        setBusy("Uploading and preparing the 3D model…");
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
        remark: remarkNeeded ? form.remark.trim() : null,
      };
      setBusy(initial ? "Saving changes…" : "Adding to the catalogue…");
      onSaved(initial ? await catalogueApi.update(initial.id, details) : await catalogueApi.add(details));
    } catch (err) {
      setError(errorText(err, initial ? "Saving the changes failed" : "Adding the item failed"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="flow-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={initial ? `Edit ${initial.name}` : "Add furniture to the catalogue"}
    >
      <form className={`flow-panel ${styles.dialog}`} onSubmit={submit}>
        <header className="flow-panel__header">
          <div>
            <span className="eyebrow">Catalogue</span>
            <h2>{initial ? "Edit furniture" : "Add furniture"}</h2>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            disabled={Boolean(busy)}
          >
            <Icon name="x" size={18} />
          </button>
        </header>
        <div className={styles.form}>
          <label className={styles.wide}>
            <span>Name</span>
            <input
              value={form.name}
              onChange={set("name")}
              required
              maxLength={200}
              placeholder="Rattan armchair"
              autoFocus
            />
          </label>
          <label>
            <span>Category</span>
            <select value={form.category} onChange={set("category")} required>
              {/* A preset filed under a category that was since renamed elsewhere keeps showing it. */}
              {form.category && !categories.includes(form.category) && <option>{form.category}</option>}
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          {/* "Other" says nothing about the item, so the administrator must describe it. */}
          {needsRemark(form.category) && (
            <label className={styles.wide}>
              <span>
                Remark <b className={styles.required}>Required</b>
              </span>
              <input
                value={form.remark}
                onChange={set("remark")}
                required
                maxLength={300}
                placeholder="What is it? e.g. Bean bag, room divider, wall mirror"
                autoFocus={!initial}
              />
            </label>
          )}
          <label>
            <span>Price (RM, optional)</span>
            <input
              value={form.price}
              onChange={set("price")}
              inputMode="decimal"
            />
          </label>
          <div className={`${styles.wide} ${styles.dims}`}>
            <span>Real size (cm) · width × depth × height</span>
            <div>
              <input
                value={form.w}
                onChange={set("w")}
                inputMode="decimal"
                aria-label="Width in cm"
                placeholder="W"
                required
              />
              <input
                value={form.d}
                onChange={set("d")}
                inputMode="decimal"
                aria-label="Depth in cm"
                placeholder="D"
                required
              />
              <input
                value={form.h}
                onChange={set("h")}
                inputMode="decimal"
                aria-label="Height in cm"
                placeholder="H"
                required
              />
            </div>
          </div>
          <label className={styles.wide}>
            <span>Seller link (optional)</span>
            <input
              value={form.sellerUrl}
              onChange={set("sellerUrl")}
              type="url"
              placeholder="https://"
            />
          </label>
          <FileDrop
            label="Photo (optional)"
            hint="JPG, PNG or WebP, up to 10 MB"
            accept="image/jpeg,image/png,image/webp"
            icon="scan"
            file={photo}
            onFile={setPhoto}
            existing={keptPhoto ? { name: "Current photo", previewUrl: keptPhoto } : null}
            onClearExisting={() => setKeptPhoto(null)}
            disabled={Boolean(busy)}
          />
          <FileDrop
            label="3D model (optional)"
            hint=".glb from Hi3D Agent or the seller, up to 100 MB"
            accept=".glb,model/gltf-binary"
            icon="spark"
            file={model}
            onFile={setModel}
            existing={keptModel ? { name: "Current 3D model" } : null}
            onClearExisting={() => setKeptModel(null)}
            disabled={Boolean(busy)}
          />
          <p className={`inspector-hint ${styles.wide}`}>
            Without a model the item is placed as a true-size box.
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
            Cancel
          </button>
          <button
            className="app-button app-button--primary"
            type="submit"
            disabled={Boolean(busy)}
          >
            {busy ?? (initial ? "Save changes" : "Add to catalogue")}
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
