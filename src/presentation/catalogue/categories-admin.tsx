"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ProductSidebar } from "../app-home/product-sidebar";
import { Icon } from "../ui/icon";
import { Status } from "../ui/primitives";
// The same module as the furniture catalogue: one table report design (design.md §9 "Table report").
import styles from "./catalogue-admin.module.css";
import { catalogueApi, type CategoryDto } from "./catalogue-api";
import { RowMenu } from "./row-menu";

type SortKey = "name" | "items" | "added" | "edited";
type Filters = { q: string; items: "any" | "used" | "empty" };
const noFilters: Filters = { q: "", items: "any" };

const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const date = (iso: string) => new Date(iso).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" });

/**
 * Administrator report of furniture categories (/app/categories): every category in the database
 * with how many catalogue items are filed under it. "Add category" creates one; Edit renames it,
 * and its catalogue items move to the new name.
 */
export function CategoriesAdmin() {
  const [rows, setRows] = useState<CategoryDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>(noFilters);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "name", dir: 1 });
  // null: closed; "new": adding; a category: renaming it.
  const [dialog, setDialog] = useState<CategoryDto | "new" | null>(null);

  useEffect(() => {
    catalogueApi
      .categories()
      .then(setRows)
      .catch((e) => setError(errorText(e, "Couldn't load the categories")));
  }, []);

  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters((f) => ({ ...f, [key]: value }));
  const filtered = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    const list = (rows ?? []).filter(
      (r) =>
        (!q || r.name.toLowerCase().includes(q)) &&
        (filters.items === "any" || (filters.items === "used") === r.itemCount > 0),
    );
    const value = (r: CategoryDto): string | number => {
      switch (sort.key) {
        case "name":
          return r.name.toLowerCase();
        case "items":
          return r.itemCount;
        case "added":
          return r.createdAt;
        case "edited":
          return r.updatedAt;
      }
    };
    return [...list].sort((a, b) => (value(a) < value(b) ? -sort.dir : value(a) > value(b) ? sort.dir : 0));
  }, [rows, filters, sort]);

  const active = JSON.stringify(filters) !== JSON.stringify(noFilters);
  const items = filtered.reduce((n, r) => n + r.itemCount, 0);

  const sortBy = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "name" ? 1 : -1 }));
  const header = (key: SortKey, label: string) => (
    <th aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => sortBy(key)}>
        {label}
        <span className={sort.key === key ? styles.sortOn : styles.sortOff}>{sort.key === key && sort.dir === 1 ? "▲" : "▼"}</span>
      </button>
    </th>
  );

  return (
    <main className="product-home">
      <ProductSidebar active="categories" />
      <section className="home-main">
        <div className={styles.page}>
          <header className={styles.head}>
            <div>
              <span className="eyebrow">Administrator</span>
              <h1>Categories</h1>
              <p>
                The groups catalogue furniture is filed under. Users filter the catalogue by them in Add furniture →
                Catalogue. Renaming a category moves its items with it.
              </p>
            </div>
            <button className="app-button app-button--primary" type="button" onClick={() => setDialog("new")}>
              + Add category
            </button>
          </header>

          <div className={styles.filters} role="search" aria-label="Filter categories">
            <label className={styles.search}>
              <span>Search</span>
              <input type="search" value={filters.q} onChange={(e) => set("q", e.target.value)} placeholder="Category name" />
            </label>
            <label>
              <span>Items</span>
              <select value={filters.items} onChange={(e) => set("items", e.target.value as Filters["items"])}>
                <option value="any">Any</option>
                <option value="used">Has items</option>
                <option value="empty">Empty</option>
              </select>
            </label>
            <button className="app-button app-button--ghost" type="button" onClick={() => setFilters(noFilters)} disabled={!active}>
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
                : `${filtered.length} of ${rows.length} categories · ${items} catalogue ${items === 1 ? "item" : "items"}${active ? " · filtered" : ""}`}
            </p>
            <div className={styles.scroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    {header("name", "Category")}
                    {header("items", "Catalogue items")}
                    <th>In use</th>
                    {header("added", "Added")}
                    {header("edited", "Last edited")}
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr
                      key={r.id}
                      className={styles.rowLink}
                      // The whole row opens Edit; the menu inside keeps its own clicks.
                      onClick={(e) => !(e.target as HTMLElement).closest("button, a, [role=menu]") && setDialog(r)}
                    >
                      <td>
                        <div className={styles.item}>
                          <span className={styles.thumb} aria-hidden="true">
                            <Icon name="layers" size={20} />
                          </span>
                          <b>{r.name}</b>
                        </div>
                      </td>
                      <td className={styles.numeric}>{r.itemCount}</td>
                      <td>
                        <Status type={r.itemCount > 0 ? "fits" : "tight"}>{r.itemCount > 0 ? "In use" : "Empty"}</Status>
                      </td>
                      <td className={styles.numeric}>{date(r.createdAt)}</td>
                      <td className={styles.numeric}>{date(r.updatedAt)}</td>
                      <td className={styles.actionsCell}>
                        <RowMenu name={r.name} items={[{ label: "Edit", onSelect: () => setDialog(r) }]} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows !== null && filtered.length === 0 && (
                <p className={styles.empty}>{rows.length === 0 ? "No categories yet. Add the first one." : "Nothing matches these filters."}</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {dialog && (
        <CategoryDialog
          initial={dialog === "new" ? undefined : dialog}
          onClose={() => setDialog(null)}
          onSaved={(saved) => {
            setRows((list) =>
              dialog === "new" ? [saved, ...(list ?? [])] : (list ?? []).map((r) => (r.id === saved.id ? saved : r)),
            );
            setNotice(dialog === "new" ? `${saved.name} was added.` : `Renamed to ${saved.name}.`);
            setError(null);
            setDialog(null);
          }}
        />
      )}
    </main>
  );
}

/** "Add category", or with `initial`, renaming that category. Same dialog shell as Add furniture. */
function CategoryDialog({ initial, onClose, onSaved }: { initial?: CategoryDto; onClose: () => void; onSaved: (c: CategoryDto) => void }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const unchanged = initial !== undefined && name.trim() === initial.name;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || unchanged) return;
    setError(null);
    setBusy(true);
    try {
      onSaved(initial ? await catalogueApi.renameCategory(initial.id, name.trim()) : await catalogueApi.addCategory(name.trim()));
    } catch (err) {
      setError(errorText(err, initial ? "Renaming the category failed" : "Adding the category failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flow-overlay" role="dialog" aria-modal="true" aria-label={initial ? `Edit ${initial.name}` : "Add a category"}>
      <form className={`flow-panel ${styles.dialog}`} onSubmit={submit}>
        <header className="flow-panel__header">
          <div>
            <span className="eyebrow">Categories</span>
            <h2>{initial ? "Edit category" : "Add category"}</h2>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} disabled={busy}>
            <Icon name="x" size={18} />
          </button>
        </header>
        <div className={styles.form}>
          <label className={styles.wide}>
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} placeholder="Outdoor furniture" autoFocus />
          </label>
          {initial && initial.itemCount > 0 && (
            <p className={`inspector-hint ${styles.wide}`}>
              {initial.itemCount} catalogue {initial.itemCount === 1 ? "item moves" : "items move"} to the new name.
            </p>
          )}
          {error && (
            <p className={`form-error ${styles.wide}`} role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className={styles.actions}>
          <button className="app-button app-button--secondary" type="button" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="app-button app-button--primary" type="submit" disabled={busy || !name.trim() || unchanged}>
            {busy ? "Saving…" : initial ? "Save changes" : "Add category"}
          </button>
        </footer>
      </form>
    </div>
  );
}
