import type { Metadata } from "next";
import { ExploreView } from "@/components/explore-view";
import { requireUserId } from "@/lib/require-user";

export const metadata: Metadata = {
  title: "Explorar",
  description: "Canciones al azar para descubrir: desliza y guarda lo que te guste.",
};

export default async function ExplorePage() {
  await requireUserId();
  return <ExploreView />;
}
