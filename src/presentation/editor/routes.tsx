"use client";

import dynamic from "next/dynamic";
import { useParams, useSearchParams } from "next/navigation";
import { FurnitureWorkspace, LibraryItemWorkspace, NewFurnitureWorkspace, PresetWorkspace } from "./furniture-workspace";
import { EditorWorkspace, SharedRoomViewer, WorkspaceMessage } from "./workspace";

export function PlannerRoute() {
  const { id } = useParams<{ id: string }>();
  const openAdd = useSearchParams().get("add") === "1";
  return <EditorWorkspace key={id} projectId={id} openAdd={openAdd} />;
}

export function SharedRoute() {
  const { token } = useParams<{ token: string }>();
  return <SharedRoomViewer key={token} token={token} />;
}

export function FurnitureRoute() {
  const { id, furnitureId } = useParams<{ id: string; furnitureId: string }>();
  // Old links to /planner/[id]/furniture/new: Add furniture no longer belongs to a room.
  if (furnitureId === "new") return <NewFurnitureWorkspace />;
  return <FurnitureWorkspace key={`${id}/${furnitureId}`} projectId={id} furnitureId={furnitureId} />;
}

export function PresetRoute() {
  const { presetId } = useParams<{ presetId: string }>();
  return <PresetWorkspace key={presetId} presetId={presetId} />;
}

// Client only: the empty draft gets a random id, which Next.js refuses during prerendering.
const NewFurnitureClient = dynamic(() => import("./furniture-workspace").then((m) => m.NewFurnitureWorkspace), {
  ssr: false,
  loading: () => <WorkspaceMessage loading="Setting up a new item" />,
});

export function LibraryItemRoute() {
  const { itemId } = useParams<{ itemId: string }>();
  return <LibraryItemWorkspace key={itemId} itemId={itemId} />;
}

export function NewFurnitureRoute() {
  return <NewFurnitureClient />;
}
