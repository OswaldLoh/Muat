"use client";

import { useParams, useSearchParams } from "next/navigation";
import { FurnitureWorkspace, NewFurnitureWorkspace, PresetWorkspace } from "./furniture-workspace";
import { EditorWorkspace, SharedRoomViewer } from "./workspace";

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

export function NewFurnitureRoute() {
  return <NewFurnitureWorkspace />;
}
