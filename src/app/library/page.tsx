import type { Metadata } from "next";
import { LibraryView } from "@/components/library-view";
import { requireUserId } from "@/lib/require-user";

export const metadata: Metadata = {
  title: "Mi Biblioteca",
  description: "Las canciones que guardaste, con tus estrellas siempre a mano.",
};

export default async function LibraryPage() {
  await requireUserId();
  return <LibraryView />;
}
