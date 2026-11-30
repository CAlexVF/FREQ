import type { Metadata } from "next";
import { DigView } from "@/components/dig-view";
import { requireUserId } from "@/lib/require-user";

export const metadata: Metadata = {
  title: "Indagar",
  description: "Recomendaciones a partir de lo que ya te gusta, con algún giro inesperado.",
};

export default async function DigPage() {
  await requireUserId();
  return <DigView />;
}
