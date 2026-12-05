"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { emptyPlan } from "@/domain/plan/plan-operations";
import { api, ApiError, type PresetProjectDto, type ProjectKind } from "../editor/api";
import { Status } from "../ui/primitives";
import { useToast } from "../ui/toast";
import { ProductSidebar } from "../app-home/product-sidebar";
import { sizeLabel } from "../app-home/project-card";
import { PlanSvg } from "../editor/panels/plan-svg";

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
  const { show: showToast, element: toast } = useToast();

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
      // A preset starts as an empty draft that users can't see. The administrator builds it in the
      // planner from catalogue furniture and presses Save there to publish it to Suggested.
      const preset = await api.savePresetProject({
        name: config.kind === "house" ? "New house template" : "New room template",
        kind: config.kind,
        description: null,
        plan: emptyPlan(),
      });
      router.push(`/planner/${preset.id}`);
    } catch (e) {
      showToast("error", e instanceof ApiError ? e.message : `Couldn't create a preset ${config.kind}`);
      setCreating(false);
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
              <span className="section-index">PRESETS</span>
              <h2>Drafts and published</h2>
            </div>
            <button className="app-button app-button--primary" type="button" onClick={createDraft} disabled={creating}>
              + Add preset {config.kind}
            </button>
          </div>

          <div className="room-cards">
            {presets === null && !error && <p className="home-loading">Loading…</p>}
            {presets?.length === 0 && (
              <p className="home-loading">
                No preset {config.kind}s yet. Add one, build it, then press Save to publish it to Suggested.
              </p>
            )}
            {presets?.map((preset) => (
              <div className="project-card" key={preset.id}>
                <Link className="room-card" href={`/planner/${preset.id}`}>
                  <div className="room-card__preview room-card__preview--plan">
                    <PlanSvg plan={preset.plan} className="room-card__svg" label={`Plan of ${preset.name}`} />
                    <small>{sizeLabel(preset)}</small>
                  </div>
                  <div className="room-card__copy">
                    <div>
                      <h3>{preset.name}</h3>
                      <p>{preset.publishedAt ? preset.description ?? "Visible to every user in Suggested." : "Draft: open it and press Save to publish."}</p>
                    </div>
                    <Status type={preset.publishedAt ? "fits" : "tight"}>{preset.publishedAt ? "Published" : "Draft"}</Status>
                  </div>
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>
      {toast}
    </main>
  );
}
