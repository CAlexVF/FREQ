import type { Metadata } from "next";
import { Suspense } from "react";
import { TopView } from "@/components/top-view";
import { requireUserId } from "@/lib/require-user";

export const metadata: Metadata = {
  title: "Top",
  description: "Lo mejor votado por la comunidad: hoy, este mes, este año o de siempre.",
};

export default async function TopPage() {
  await requireUserId();
  return (
    <Suspense
      fallback={<div className="py-24 text-center text-xs text-muted">Cargando ranking…</div>}
    >
      <TopView />
    </Suspense>
  );
}
