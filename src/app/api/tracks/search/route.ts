import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolveExternalQuery } from "@/lib/music-service";
import { getSessionUserId } from "@/lib/require-user";
import { hydrateTracks } from "@/lib/tracks";
import { searchQuerySchema } from "@/lib/validators";
import type { SearchResponse } from "@/types/music";

export const dynamic = "force-dynamic";

/** Buscador global: base local + catálogo público (cacheado en PostgreSQL). */
export async function GET(request: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Tu sesión ha caducado. Vuelve a entrar." }, { status: 401 });
  }

  const url = new URL(request.url);
  const parsed = searchQuerySchema.safeParse({
    q: url.searchParams.get("q") ?? "",
    limit: url.searchParams.get("limit") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Búsqueda inválida" },
      { status: 400 },
    );
  }

  const { q, limit } = parsed.data;

  // Base local y catálogo externo a la vez: antes se encadenaban y el
  // usuario esperaba la suma de ambos.
  const [local, external] = await Promise.all([
    prisma.track.findMany({
      where: {
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { artist: { contains: q, mode: "insensitive" } },
          { album: { contains: q, mode: "insensitive" } },
        ],
      },
      take: limit,
      orderBy: { createdAt: "desc" },
    }),
    // Si el catálogo externo o la caché fallan, la búsqueda local sigue valiendo.
    resolveExternalQuery(q, limit).catch(() => []),
  ]);

  const merged = new Map<string, (typeof local)[number]>();
  for (const row of [...local, ...external]) merged.set(row.id, row);

  const rows = Array.from(merged.values()).slice(0, limit);

  const payload: SearchResponse = {
    tracks: await hydrateTracks(rows, userId),
    sources: external.length > 0 ? ["database", "itunes+deezer"] : ["database"],
  };

  return NextResponse.json(payload);
}
