"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { formatDimensions } from "@/domain/shared/dimensions";
import { useCurrentUser } from "../auth/current-user";
import { useI18n } from "../i18n/provider";
import { LOCALE_LABELS } from "../i18n/locales";
import { api, ApiError, type LibraryItemDto, type PresetProjectDto, type ProjectDto, type ProjectKind, type ServiceStatusDto } from "../editor/api";
import { useServiceStatus } from "../editor/hooks";
import { Lines } from "../i18n/lines";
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

function greetingKey(hour: number) {
  return hour < 12 ? "home.greet.morning" : hour < 18 ? "home.greet.afternoon" : "home.greet.evening";
}

export function SignedInHome() {
  const { t, locale } = useI18n();
  const user = useCurrentUser();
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
      .catch((e) => setError(e instanceof ApiError ? e.message : t("home.loadFailed")));
    api
      .listFurniture()
      .then(setLibrary)
      .catch((e) => setError(e instanceof ApiError ? e.message : t("home.furniture.loadFailed")));
    api
      .listSuggested()
      .then(setSuggested)
      .catch(() => setSuggested([]));
  }, [t]);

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
      setError(e instanceof ApiError ? e.message : t("home.createFailed"));
      setCreating(false);
    }
  };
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
          <p>{now?.toLocaleDateString(LOCALE_LABELS[locale].dateLocale, { weekday: "long", day: "numeric", month: "long" }) ?? " "}</p>
          <div>
            <span className="app-avatar" title={user?.name}>
              {user?.initials}
            </span>
          </div>
        </header>
        <div className="home-content">
          <div className="home-greeting">
            <div>
              <span className="section-index">
                {now ? t(greetingKey(now.getHours())) : t("home.greet.hello")}, {(user?.firstName ?? "").toUpperCase()}
              </span>
              <h1>
                <Lines text={t("home.title")} />
              </h1>
            </div>
            <p>{t("home.lead")}</p>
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
                <span className="eyebrow">{t("home.room.eyebrow")}</span>
                <h2>{t("home.room.title")}</h2>
                <p>{t("home.room.body")}</p>
                <b>
                  {creating ? t("home.creating") : t("home.room.cta")} <Icon name="arrow" />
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
                <span className="eyebrow">{t("home.house.eyebrow")}</span>
                <h2>{t("home.house.title")}</h2>
                <p>{t("home.house.body")}</p>
                <b>
                  {creating ? t("home.creating") : t("home.house.cta")} <Icon name="arrow" />
                </b>
              </div>
            </button>
          </div>

          <div className="home-section-head" id="suggested">
            <div>
              <span className="section-index">{t("home.suggested.index")}</span>
              <h2>{t("home.suggested.title")}</h2>
            </div>
          </div>
          <div className="room-cards">
            {suggested === null && <p className="home-loading">{t("home.suggested.loading")}</p>}
            {suggested !== null && suggested.length === 0 && (
              <p className="home-loading">{t("home.suggested.empty")}</p>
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
                    <PlanSvg plan={preset.plan} className="room-card__svg" label={t("home.suggested.planOf", { name: preset.name })} />
                    <small>{sizeLabel(preset, t)}</small>
                  </div>
                  <div className="room-card__copy">
                    <div>
                      <h3>{preset.name}</h3>
                      <p>{preset.description ?? t("home.suggested.cloneHint")}</p>
                    </div>
                    <Status type="fits">{t("home.suggested.starter")}</Status>
                  </div>
                </button>
              </div>
            ))}
          </div>

          <SectionHead index={t("home.rooms.index")} title={t("home.rooms.title")} id="rooms" addLabel={t("home.rooms.new")} onAdd={createRoom} disabled={creating} />
          <div className="room-cards">
            {projects === null && !error && <p className="home-loading">{t("home.rooms.loading")}</p>}
            {rooms.map((p) => (
              <ProjectCard key={p.id} project={p} {...actions(p)} />
            ))}
            <button className="room-card room-card--new" type="button" onClick={createRoom} disabled={creating}>
              <div>
                <span>+</span>
                <h3>{t("home.rooms.new")}</h3>
                <p>{t("home.rooms.newHint")}</p>
              </div>
            </button>
          </div>

          <SectionHead index={t("home.houses.index")} title={t("home.houses.title")} id="houses" addLabel={t("home.houses.new")} onAdd={createHouse} disabled={creating} />
          <div className="room-cards">
            {houses.map((p) => (
              <ProjectCard key={p.id} project={p} {...actions(p)} />
            ))}
            <button className="room-card room-card--new" type="button" onClick={createHouse} disabled={creating}>
              <div>
                <span>+</span>
                <h3>{t("home.houses.new")}</h3>
                <p>{t("home.houses.newHint")}</p>
              </div>
            </button>
          </div>

          <SectionHead index={t("home.furniture.index")} title={t("home.furniture.title")} id="furniture" addLabel={t("home.furniture.add")} onAdd={addFurniture} disabled={creating} />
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
                        {f.usedIn ?? t("home.notPlaced")}
                        {f.priceRM !== null ? ` · RM ${f.priceRM.toLocaleString(LOCALE_LABELS[locale].dateLocale)}` : ""}
                      </p>
                    </div>
                    <Status type={f.modelUrl ? "fits" : "tight"}>{f.modelUrl ? t("home.furniture.model") : t("home.furniture.box")}</Status>
                  </div>
                </>
              );
              return (
                <div className="project-card" key={f.id}>
                  {f.usedAt ? (
                    <Link href={`/planner/${f.usedAt.projectId}/furniture/${f.usedAt.furnitureId}`} className="room-card">
                      {preview}
                    </Link>
                  ) : (
                    <div className="room-card">{preview}</div>
                  )}
                </div>
              );
            })}
            <button className="room-card room-card--new" type="button" onClick={addFurniture} disabled={creating}>
              <div>
                <span>+</span>
                <h3>{t("home.furniture.add")}</h3>
                <p>{t("home.furniture.addHint")}</p>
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
  const { t } = useI18n();
  return (
    <aside className="usage-card">
      <div className="usage-card__top">
        <Icon name="spark" />
        <span>{t("home.usage.label")}</span>
      </div>
      <h3>{t("home.usage.models", { n: modelCount, unit: modelCount === 1 ? t("home.usage.model") : t("home.usage.modelsPlural") })}</h3>
      <p>
        {status === null ? t("home.usage.checking") : status.hi3d ? t("home.usage.connected") : t("home.usage.off")}
      </p>
      <p>{status && !status.llm ? t("home.usage.llmOff") : status ? t("home.usage.llmOn") : ""}</p>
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
