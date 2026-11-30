import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cacheExternalTracks, fetchFreshDiscoveries } from "@/lib/music-service";
import { getSessionUserId } from "@/lib/require-user";
import { hydrateTracks } from "@/lib/tracks";
import { shuffle } from "@/lib/utils";
import type { ExploreResponse } from "@/types/music";

export const dynamic = "force-dynamic";

const BATCH_SIZE = 12;

/**
 * Descubrimiento aleatorio puro.
 * Regla estricta: se excluye toda pista con la que el usuario ya interactuó
 * (like, dislike o calificación previa).
 */
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Tu sesión ha caducado. Vuelve a entrar." }, { status: 401 });
  }

  const seen = await prisma.userInteraction.findMany({
    where: { userId },
    select: { trackId: true },
  });
  const excludedIds = new Set(seen.map((row) => row.trackId));

  let rows = shuffle(
    await prisma.track.findMany({
      where: { id: { notIn: Array.from(excludedIds) } },
      take: 240,
    }),
  ).slice(0, BATCH_SIZE);

  // Si la caché local se queda corta, se completa con catálogo público y se
  // persiste en PostgreSQL para no repetir llamadas externas.
  if (rows.length < BATCH_SIZE) {
    const knownExternalIds = new Set(rows.map((row) => row.externalId));
    const fresh = await fetchFreshDiscoveries(Math.max(6, BATCH_SIZE - rows.length));
    const relevant = fresh.filter((track) => !knownExternalIds.has(track.externalId));

    if (relevant.length > 0) {
      const cached = await cacheExternalTracks(relevant);
      const cachedRows =
        cached.length > 0
          ? await prisma.track.findMany({ where: { id: { in: cached.map((row) => row.id) } } })
          : [];
      rows = [...rows, ...cachedRows.filter((row) => !excludedIds.has(row.id))].slice(0, BATCH_SIZE);
    }
  }

  const payload: ExploreResponse = {
    tracks: await hydrateTracks(rows, userId),
    generatedAt: new Date().toISOString(),
  };

  return NextResponse.json(payload);
}
