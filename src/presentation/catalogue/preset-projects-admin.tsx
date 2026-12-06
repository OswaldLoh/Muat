"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { emptyPlan } from "@/domain/plan/plan-operations";
import { api, ApiError, type PresetProjectDto, type ProjectKind } from "../editor/api";
import { Status } from "../ui/primitives";
import { useToast } from "../ui/toast";
import { ProductSidebar } from "../app-home/product-sidebar";
import { edited, ProjectCard } from "../app-home/project-card";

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

  // The page stays alive in a hidden <Activity> after router.push (cacheComponents); clear the
  // busy state when it is hidden so Back doesn't find the New button stuck disabled.
  useEffect(() => () => setCreating(false), []);

  const noun = `preset ${config.kind}`;
  const replace = (next: PresetProjectDto) => setPresets((list) => (list ?? []).map((p) => (p.id === next.id ? next : p)));
  const message = (e: unknown, fallback: string) => (e instanceof ApiError ? `${fallback}: ${e.message}` : fallback);

  // Every action confirms with a toast. Rename errors also show in its dialog (the error is rethrown).
  const actions = (preset: PresetProjectDto) => ({
    onRename: async (name: string) => {
      const saved = await api.savePresetProject({ id: preset.id, name, kind: preset.kind, description: preset.description, plan: preset.plan });
      // A rename never changes the published state (the server keeps it); the response doesn't carry it.
      replace({ ...saved, publishedAt: preset.publishedAt });
      showToast("info", `Renamed to "${name}"`);
    },
    onDuplicate: async () => {
      try {
        const copy = await api.savePresetProject({
          name: `${preset.name} (copy)`.slice(0, 120),
          kind: preset.kind,
          description: preset.description,
          plan: preset.plan,
        });
        setPresets((list) => [copy, ...(list ?? [])]);
        showToast("info", `"${copy.name}" was created as a draft`);
      } catch (e) {
        showToast("error", message(e, "Couldn't duplicate this preset"));
      }
    },
    onDelete: async () => {
      await api.deletePresetProject(preset.id);
      setPresets((list) => (list ?? []).filter((p) => p.id !== preset.id));
      showToast("info", `"${preset.name}" was deleted`);
    },
    extraActions: [
      {
        label: preset.publishedAt ? "Unpublish" : "Publish",
        onSelect: async () => {
          const published = !preset.publishedAt;
          try {
            await api.setPresetPublished(preset.id, published);
            replace({ ...preset, publishedAt: published ? new Date().toISOString() : null });
            showToast("info", published ? `"${preset.name}" is now in every user's Suggested` : `"${preset.name}" is back to draft and hidden from users`);
          } catch (e) {
            showToast("error", message(e, published ? "Couldn't publish" : "Couldn't unpublish"));
          }
        },
      },
    ],
  });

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
              <ProjectCard
                key={preset.id}
                project={preset}
                noun={noun}
                {...actions(preset)}
                detail={preset.publishedAt ? `Published · ${edited(preset.updatedAt).toLowerCase()}` : `Draft · ${edited(preset.updatedAt).toLowerCase()}`}
                chip={<Status type={preset.publishedAt ? "fits" : "tight"}>{preset.publishedAt ? "Published" : "Draft"}</Status>}
                deleteWarning={`This removes the ${noun} from the catalogue${preset.publishedAt ? " and from every user's Suggested" : ""}. Rooms users already made from it are their own copies and stay. This can't be undone.`}
              />
            ))}
          </div>
        </div>
      </section>
      {toast}
    </main>
  );
}
