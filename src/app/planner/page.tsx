import { redirect } from "next/navigation";

/** Rooms are opened by id (/planner/<id>); without one, go to the room list. */
export default function PlannerIndex() {
  redirect("/app");
}
