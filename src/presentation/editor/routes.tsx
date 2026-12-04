"use client";

import { useParams, useSearchParams } from "next/navigation";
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
