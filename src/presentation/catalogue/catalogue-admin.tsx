"use client";

import { useEffect, useState, type FormEvent } from "react";
import { PRESET_CATEGORIES, type PresetCategory } from "@/domain/furniture/preset";
import { formatDimensions } from "@/domain/shared/dimensions";
import { ProductSidebar } from "../app-home/product-sidebar";
import { api } from "../editor/api";
import { Icon } from "../ui/icon";
import { Status } from "../ui/primitives";
import { catalogueApi, type PresetDto } from "./catalogue-api";

type Form = { name: string; category: PresetCategory; w: string; d: string; h: string; price: string; sellerUrl: string };
const emptyForm: Form = { name: "", category: "Sofas & chairs", w: "", d: "", h: "", price: "", sellerUrl: "" };
const num = (v: string) => (v.trim() === "" ? NaN : Number(v));
const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/**
 * Administrators: add preset furniture (true size, optional photo and .glb model) that every user
 * can place from "Catalogue" in Add furniture, and remove presets from the catalogue.
 */
export function CatalogueAdmin() {
  const [presets, setPresets] = useState<PresetDto[] | null>(null);
  const [form, setForm] = useState<Form>(emptyForm);
  const [photo, setPhoto] = useState<File | null>(null);
  const [model, setModel] = useState<File | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fileKey, setFileKey] = useState(0);

  useEffect(() => {
    catalogueApi
      .list()
      .then(setPresets)
      .catch((e) => setError(errorText(e, "Couldn't load the catalogue")));
  }, []);

  const set = (key: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const dims = { w: num(form.w), d: num(form.d), h: num(form.h) };
    if (![dims.w, dims.d, dims.h].every((v) => Number.isFinite(v) && v > 0)) return setError("Enter the real width, depth and height in cm.");
    const price = num(form.price);
    if (form.price.trim() && !(price >= 0)) return setError("Price must be a number of ringgit.");
    try {
      let sourceImageUrl: string | null = null;
      let modelUrl: string | null = null;
      if (photo) {
        setBusy("Uploading photo…");
        sourceImageUrl = (await api.uploadImage(photo)).url;
      }
      if (model) {
        setBusy("Uploading and preparing the 3D model…");
        modelUrl = (await api.uploadModel(model)).modelUrl;
      }
      setBusy("Adding to the catalogue…");
      const added = await catalogueApi.add({
        name: form.name.trim(),
        category: form.category,
        dims,
        modelUrl,
        sourceImageUrl,
        sellerUrl: form.sellerUrl.trim() || null,
        priceRM: form.price.trim() ? price : null,
      });
      setPresets((list) => [...(list ?? []), added].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)));
      setForm((f) => ({ ...emptyForm, category: f.category }));
      setPhoto(null);
      setModel(null);
      setFileKey((k) => k + 1);
      setNotice(`${added.name} is in the catalogue.`);
    } catch (err) {
      setError(errorText(err, "Adding the item failed"));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (p: PresetDto) => {
    if (!window.confirm(`Remove ${p.name} from the catalogue? Rooms that already use it keep it.`)) return;
    setError(null);
    try {
      await catalogueApi.remove(p.id);
      setPresets((list) => (list ?? []).filter((x) => x.id !== p.id));
      setNotice(`${p.name} was removed from the catalogue.`);
    } catch (err) {
      setError(errorText(err, "Removing the item failed"));
    }
  };

  return (
    <main className="product-home">
      <ProductSidebar active="catalogue" />
      <section className="home-main catalogue-admin">
        <header className="catalogue-admin__head">
          <span className="eyebrow">Administrator</span>
          <h1>Furniture catalogue</h1>
          <p>Items added here appear for every user under Add furniture → Catalogue, at their true size.</p>
        </header>

        <div className="catalogue-admin__body">
          <form className="catalogue-form" onSubmit={submit}>
            <h2>Add an item</h2>
            <label>
              <span>Name</span>
              <input value={form.name} onChange={set("name")} required maxLength={200} placeholder="Rattan armchair" />
            </label>
            <label>
              <span>Category</span>
              <select value={form.category} onChange={set("category")}>
                {PRESET_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <div className="catalogue-form__dims">
              <span>Real size (cm) · width × depth × height</span>
              <div>
                <input value={form.w} onChange={set("w")} inputMode="decimal" aria-label="Width in cm" placeholder="W" required />
                <input value={form.d} onChange={set("d")} inputMode="decimal" aria-label="Depth in cm" placeholder="D" required />
                <input value={form.h} onChange={set("h")} inputMode="decimal" aria-label="Height in cm" placeholder="H" required />
              </div>
            </div>
            <label>
              <span>Price (RM, optional)</span>
              <input value={form.price} onChange={set("price")} inputMode="decimal" />
            </label>
            <label>
              <span>Seller link (optional)</span>
              <input value={form.sellerUrl} onChange={set("sellerUrl")} type="url" placeholder="https://" />
            </label>
            <label className="catalogue-file">
              <span>Photo (optional): JPG, PNG or WebP</span>
              <input key={`photo-${fileKey}`} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
            </label>
            <label className="catalogue-file">
              <span>3D model (optional): .glb, up to 100 MB</span>
              <input key={`model-${fileKey}`} type="file" accept=".glb,model/gltf-binary" onChange={(e) => setModel(e.target.files?.[0] ?? null)} />
            </label>
            <p className="inspector-hint">Without a model the item is placed as a true-size box.</p>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            {notice && <p className="catalogue-notice">{notice}</p>}
            <button className="app-button app-button--primary" type="submit" disabled={Boolean(busy)}>
              {busy ?? "Add to catalogue"}
            </button>
          </form>

          <div className="catalogue-list">
            <h2>
              In the catalogue <small>{presets?.length ?? 0}</small>
            </h2>
            {!presets && !error && <p className="flow-hint">Loading…</p>}
            {presets && presets.length === 0 && <p className="flow-hint">No items yet. Add the first one on the left.</p>}
            <div className="library-grid">
              {(presets ?? []).map((p) => (
                <article key={p.id} className="catalogue-card">
                  <div className="library-thumb">
                    {p.sourceImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.sourceImageUrl} alt="" />
                    ) : (
                      <Icon name="layers" size={22} />
                    )}
                  </div>
                  <b>{p.name}</b>
                  <small>
                    {p.category} · {formatDimensions(p.dims)}
                  </small>
                  <Status type={p.modelUrl ? "fits" : "tight"}>{p.modelUrl ? "3D model" : "Box only"}</Status>
                  <button type="button" className="app-button app-button--ghost" onClick={() => remove(p)}>
                    Remove
                  </button>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
