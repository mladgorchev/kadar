import { redirect } from "next/navigation";

/** Екип is a view inside the app now; old links land there. */
export default function TeamPage() {
  redirect("/app?view=team");
}
