"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { emptyPlan } from "@/domain/plan/plan-operations";
import { api, ApiError, type PresetProjectDto, type ProjectKind } from "../editor/api";
import { Icon } from "../ui/icon";
import { Status } from "../ui/primitives";
import { ProductSidebar } from "../app-home/product-sidebar";

type Config = {
  kind: ProjectKind;
  title: string;
  description: string;
  sidebarKey: "catalogue-rooms" | "catalogue-houses";
};

/** Administrator surface for preset rooms or preset houses. One component, two kinds. */
export function PresetProjectsAdmin({ config }: { config: Config }) {
  const router = useRouter();
  const [presets, setPresets] = useState<PresetProjectDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // The list function is picked here, not passed in: a server page cannot hand a function to a
  // client component.
  useEffect(() => {
    const list = config.kind === "house" ? api.listPresetHouses : api.listPresetRooms;
    list()
      .then(setPresets)
      .catch((e) => setError(e instanceof ApiError ? e.message : `Couldn't load preset ${config.kind}s`));
  }, [config.kind]);

  const createDraft = async () => {
    setCreating(true);
    try {
      // A preset starts empty: the administrator then opens it in the planner, builds it from
      // catalogue furniture, saves it as a preset, and retires it later if needed.
      const preset = await api.savePresetProject({
        name: config.kind === "house" ? "New house template" : "New room template",
        kind: config.kind,
        description: null,
        plan: emptyPlan(),
      });
      // Preset editing reuses the normal planner (saved via save-as-preset in a follow-up change).
      router.push(`/planner/${preset.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : `Couldn't create a preset ${config.kind}`);
      setCreating(false);
    }
  };

  const retire = async (preset: PresetProjectDto) => {
    try {
      await api.retirePresetProject(preset.id);
      setPresets((list) => (list ?? []).filter((p) => p.id !== preset.id));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : `Couldn't retire that preset ${config.kind}`);
    }
  };

  return (
    <main className="product-home">
      <ProductSidebar active={config.sidebarKey} />
      <section className="home-main">
        <div className="home-content">
          <div className="home-greeting">
            <div>
              <span className="section-index">CATALOGUE</span>
              <h1>{config.title}</h1>
            </div>
            <p>{config.description}</p>
          </div>

          {error && <p className="form-error home-error">{error}</p>}

          <div className="home-section-head">
            <div>
              <span className="section-index">LIVE PRESETS</span>
              <h2>Available to every user</h2>
            </div>
            <button className="app-button app-button--primary" type="button" onClick={createDraft} disabled={creating}>
              + Add preset {config.kind}
            </button>
          </div>

          <div className="room-cards">
            {presets === null && !error && <p className="home-loading">Loading…</p>}
            {presets?.length === 0 && (
              <p className="home-loading">
                No preset {config.kind}s yet. Add one so users see it in Suggested.
              </p>
            )}
            {presets?.map((preset) => (
              <div className="project-card" key={preset.id}>
                <Link className="room-card" href={`/planner/${preset.id}`}>
                  <div className="room-card__preview">
                    <span className="room-card__box" aria-hidden="true" />
                    <small>{preset.kind === "house" ? "House" : "Room"}</small>
                  </div>
                  <div className="room-card__copy">
                    <div>
                      <h3>{preset.name}</h3>
                      <p>{preset.description ?? "No description yet."}</p>
                    </div>
                    <Status type="fits">Preset</Status>
                  </div>
                </Link>
                <button
                  className="app-button app-button--secondary"
                  type="button"
                  onClick={() => retire(preset)}
                  style={{ marginTop: 8 }}
                >
                  <Icon name="chevron" size={16} /> Retire preset
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
