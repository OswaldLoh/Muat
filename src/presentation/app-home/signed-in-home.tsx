"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { formatDimensions } from "@/domain/shared/dimensions";
import { DEMO_USER } from "../auth/demo-user";
import { api, ApiError, type LibraryItemDto, type PresetProjectDto, type ProjectDto, type ProjectKind, type ServiceStatusDto } from "../editor/api";
import { useServiceStatus } from "../editor/hooks";
import { FurnitureThumb } from "../ui/furniture-thumb";
import { Icon } from "../ui/icon";
import { AppLogo, Status } from "../ui/primitives";
import { ProductSidebar } from "./product-sidebar";
import { ProjectCard, sizeLabel } from "./project-card";
import { PlanSvg } from "../editor/panels/plan-svg";
import { useToast } from "../ui/toast";

// WebGL only runs in the browser; the photo (or a blank tile) shows until the model is drawn.

// The clock is read on the client only: the page shell is prerendered, so the server has no "now".
let clientNow: Date | null = null;
const noSubscribe = () => () => {};
const useNow = () =>
  useSyncExternalStore(
    noSubscribe,
    () => (clientNow ??= new Date()),
    () => null,
  );

function greeting(hour: number) {
  return hour < 12 ? "GOOD MORNING" : hour < 18 ? "GOOD AFTERNOON" : "GOOD EVENING";
}

export function SignedInHome() {
  const router = useRouter();
  const status = useServiceStatus();
  const [projects, setProjects] = useState<ProjectDto[] | null>(null);
  const [library, setLibrary] = useState<LibraryItemDto[] | null>(null);
  const [suggested, setSuggested] = useState<PresetProjectDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const { show: showToast, element: toast } = useToast();
  const now = useNow();

  useEffect(() => {
    api
      .listProjects()
      .then(setProjects)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Couldn't load your rooms"));
    api
      .listFurniture()
      .then(setLibrary)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Couldn't load your furniture"));
    api
      .listSuggested()
      .then(setSuggested)
      .catch(() => setSuggested([]));
  }, []);

  const openSuggestion = async (preset: PresetProjectDto) => {
    try {
      const clone = await api.clonePreset(preset.id);
      router.push(`/planner/${clone.id}`);
    } catch (e) {
      showToast("error", e instanceof ApiError ? e.message : "Couldn't open that suggestion");
    }
  };

  const create = async (kind: ProjectKind) => {
    setCreating(true);
    try {
      const project = await api.createProject(kind === "house" ? "My house" : "Living room", kind);
      router.push(`/planner/${project.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : `Couldn't create a ${kind}`);
      setCreating(false);
    }
  };
  // cacheComponents keeps this page alive (hidden in an <Activity>) after router.push, so Back
  // reveals the same instance. Effect cleanups run when it is hidden: clear "Creating…" there,
  // or the New room/house buttons come back disabled for good.
  useEffect(() => () => setCreating(false), []);
  const createRoom = () => create("room");
  const createHouse = () => create("house");

  /** "Add furniture": the item viewer, empty and in no room. Save puts the item in "My furniture". */
  const addFurniture = () => router.push("/app/furniture/new");

  // Coming back from Add furniture's Save (?saved=<name>): confirm it, then tidy the address bar.
  useEffect(() => {
    const url = new URL(window.location.href);
    const name = url.searchParams.get("saved");
    if (!name) return;
    showToast("info", `"${name}" was saved to Your furniture`);
    url.searchParams.delete("saved");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [showToast]);

  const replace = (next: ProjectDto) => setProjects((list) => (list ?? []).map((p) => (p.id === next.id ? next : p)));
  const actions = (p: ProjectDto) => ({
    onRename: async (name: string) => {
      replace(await api.saveProject(p.id, name, p.plan));
      showToast("info", `Renamed to "${name}"`);
    },
    onDuplicate: async () => {
      try {
        const copy = await api.createProject(`${p.name} (copy)`.slice(0, 120), p.kind ?? "room");
        const saved = await api.saveProject(copy.id, copy.name, p.plan);
        setProjects((list) => [saved, ...(list ?? [])]);
        showToast("info", `"${saved.name}" was created`);
      } catch (e) {
        // The card has no dialog open for a duplicate, so the toast is the only place to say it failed.
        showToast("error", e instanceof ApiError ? `Couldn't duplicate: ${e.message}` : "Couldn't duplicate this project");
      }
    },
    onDelete: async () => {
      await api.deleteProject(p.id);
      setProjects((list) => (list ?? []).filter((x) => x.id !== p.id));
      showToast("info", `"${p.name}" was deleted`);
    },
  });

  const rooms = (projects ?? []).filter((p) => (p.kind ?? "room") === "room");
  const houses = (projects ?? []).filter((p) => p.kind === "house");
  // Every item ever added by the user (same source as the workspace's "My furniture" tab),
  // whether currently placed or not. Catalogue presets have their own page.
  const furniture = [...(library ?? [])]
    .sort((a, b) => Number(Boolean(b.modelUrl)) - Number(Boolean(a.modelUrl)))
    .slice(0, 8);
  const modelCount = (projects ?? []).reduce((n, p) => n + p.plan.furniture.filter((f) => f.modelUrl).length, 0);

  return (
    <main className="product-home">
      <ProductSidebar active="home" />
      <section className="home-main">
        <header className="home-topbar">
          <div className="home-mobile-brand">
            <AppLogo />
          </div>
          <p>{now?.toLocaleDateString("en-MY", { weekday: "long", day: "numeric", month: "long" }) ?? " "}</p>
          <div>
            <span className="app-avatar" title={DEMO_USER.name}>
              {DEMO_USER.initials}
            </span>
          </div>
        </header>
        <div className="home-content">
          <div className="home-greeting">
            <div>
              <span className="section-index">
                {now ? greeting(now.getHours()) : "HELLO"}, {DEMO_USER.firstName.toUpperCase()}
              </span>
              <h1>
                What are we
                <br />
                making fit today?
              </h1>
            </div>
            <p>Start with the shape of your room, or continue one you&apos;ve already been planning.</p>
          </div>

          {error && <p className="form-error home-error">{error}</p>}

          <div className="home-actions">
            <button className="home-action home-action--primary" type="button" onClick={createRoom} disabled={creating}>
              <div className="home-action__index">01</div>
              <div className="home-action__visual">
                <div className="mini-floorplan">
                  <span />
                  <i />
                  <b>+</b>
                </div>
              </div>
              <div className="home-action__copy">
                <span className="eyebrow">Start from the room</span>
                <h2>Plan a new room</h2>
                <p>Enter exact dimensions or draw the walls, then add furniture from a photo.</p>
                <b>
                  {creating ? "Creating…" : "Open room editor"} <Icon name="arrow" />
                </b>
              </div>
            </button>
            <button className="home-action" type="button" onClick={createHouse} disabled={creating}>
              <div className="home-action__index">02</div>
              <div className="home-action__visual home-action__visual--room">
                <div className="mini-room-scene">
                  <span />
                  <i />
                  <b />
                </div>
              </div>
              <div className="home-action__copy">
                <span className="eyebrow">Whole home</span>
                <h2>Plan a house</h2>
                <p>Add several rooms side by side, then arrange furniture across them in 2D, 3D or walk-through.</p>
                <b>
                  {creating ? "Creating…" : "Open house editor"} <Icon name="arrow" />
                </b>
              </div>
            </button>
          </div>

          <div className="home-section-head" id="suggested">
            <div>
              <span className="section-index">STARTER TEMPLATES</span>
              <h2>Suggested</h2>
            </div>
          </div>
          <div className="room-cards">
            {suggested === null && <p className="home-loading">Loading suggestions…</p>}
            {suggested !== null && suggested.length === 0 && (
              <p className="home-loading">No suggestions yet…</p>
            )}
            {suggested?.map((preset) => (
              <div className="project-card" key={preset.id}>
                <button
                  type="button"
                  className="room-card"
                  onClick={() => openSuggestion(preset)}
                  style={{ textAlign: "left", width: "100%" }}
                >
                  <div className="room-card__preview room-card__preview--plan">
                    <PlanSvg plan={preset.plan} className="room-card__svg" label={`Plan of ${preset.name}`} />
                    <small>{sizeLabel(preset)}</small>
                  </div>
                  <div className="room-card__copy">
                    <div>
                      <h3>{preset.name}</h3>
                      <p>{preset.description ?? "Clone this starter and make it your own."}</p>
                    </div>
                    <Status type="fits">Starter</Status>
                  </div>
                </button>
              </div>
            ))}
          </div>

          <SectionHead index="YOUR SPACES" title="Rooms" id="rooms" addLabel="New room" onAdd={createRoom} disabled={creating} />
          <div className="room-cards">
            {projects === null && !error && <p className="home-loading">Loading your rooms…</p>}
            {rooms.map((p) => (
              <ProjectCard key={p.id} project={p} {...actions(p)} />
            ))}
            <button className="room-card room-card--new" type="button" onClick={createRoom} disabled={creating}>
              <div>
                <span>+</span>
                <h3>New room</h3>
                <p>Enter its size or draw the walls</p>
              </div>
            </button>
          </div>

          <SectionHead index="WHOLE HOMES" title="Houses" id="houses" addLabel="New house" onAdd={createHouse} disabled={creating} />
          <div className="room-cards">
            {houses.map((p) => (
              <ProjectCard key={p.id} project={p} {...actions(p)} />
            ))}
            <button className="room-card room-card--new" type="button" onClick={createHouse} disabled={creating}>
              <div>
                <span>+</span>
                <h3>New house</h3>
                <p>Several rooms in one plan</p>
              </div>
            </button>
          </div>

          <SectionHead index="RECENTLY ADDED" title="Your furniture" id="furniture" addLabel="Add furniture" onAdd={addFurniture} disabled={creating} />
          <div className="room-cards">
            {furniture.map((f) => {
              const preview = (
                <>
                  <div className="room-card__preview room-card__preview--model">
                    <FurnitureThumb modelUrl={f.modelUrl} sourceImageUrl={f.sourceImageUrl} fallback={<span className="room-card__box" aria-hidden="true" />} />
                    <small>{formatDimensions(f.dims)}</small>
                  </div>
                  <div className="room-card__copy">
                    <div>
                      <h3>{f.name}</h3>
                      <p>
                        {f.usedIn ?? "Not placed yet"}
                        {f.priceRM !== null ? ` · RM ${f.priceRM.toLocaleString("en-MY")}` : ""}
                      </p>
                    </div>
                    <Status type={f.modelUrl ? "fits" : "tight"}>{f.modelUrl ? "3D model" : "Box"}</Status>
                  </div>
                </>
              );
              return (
                <div className="project-card" key={f.id}>
                  {/* In a room: edit it there. In no room yet (saved from Add furniture): its own editor. */}
                  <Link
                    href={f.usedAt ? `/planner/${f.usedAt.projectId}/furniture/${f.usedAt.furnitureId}` : `/app/furniture/${f.id}`}
                    className="room-card"
                  >
                    {preview}
                  </Link>
                </div>
              );
            })}
            <button className="room-card room-card--new" type="button" onClick={addFurniture} disabled={creating}>
              <div>
                <span>+</span>
                <h3>Add furniture</h3>
                <p>From a photo, screenshot or listing</p>
              </div>
            </button>
          </div>

          <div className="home-usage">
            <Hi3dCard status={status} modelCount={modelCount} />
          </div>
        </div>
      </section>
      {toast}
    </main>
  );
}

function Hi3dCard({ status, modelCount }: { status: ServiceStatusDto | null; modelCount: number }) {
  return (
    <aside className="usage-card">
      <div className="usage-card__top">
        <Icon name="spark" />
        <span>HI3D MODELS</span>
      </div>
      <h3>
        {modelCount} true-size {modelCount === 1 ? "model" : "models"} in your rooms
      </h3>
      <p>
        {status === null
          ? "Checking services…"
          : status.hi3d
            ? "Hi3D is connected: photos become 3D models automatically."
            : "Hi3D API isn't connected on this server. Generate in Hi3D Agent and upload the GLB."}
      </p>
      <p>{status && !status.llm ? "AI size reading is off: you'll type sizes in." : status ? "AI reads sizes from photos and listings." : ""}</p>
    </aside>
  );
}

function SectionHead({
  index,
  title,
  id,
  addLabel,
  onAdd,
  disabled,
}: {
  index: string;
  title: string;
  id?: string;
  addLabel: string;
  onAdd: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="home-section-head" id={id}>
      <div>
        <span className="section-index">{index}</span>
        <h2>{title}</h2>
      </div>
      <button className="app-button app-button--secondary" type="button" onClick={onAdd} disabled={disabled}>
        + {addLabel}
      </button>
    </div>
  );
}
