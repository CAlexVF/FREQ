import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/require-user";
import { getRatingAggregates, toTrackDTO } from "@/lib/tracks";
import { unique } from "@/lib/utils";
import { libraryQuerySchema } from "@/lib/validators";
import type { LibraryResponse } from "@/types/music";

export const dynamic = "force-dynamic";

function orderByFor(sort: "recent" | "rating" | "title"): Prisma.UserInteractionOrderByWithRelationInput[] {
  switch (sort) {
    case "rating":
      return [{ rating: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }];
    case "title":
      return [{ track: { title: "asc" } }];
    case "recent":
    default:
      return [{ updatedAt: "desc" }];
  }
}

/** GET /api/library?genre=…&sort=recent|rating|title */
export async function GET(request: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Tu sesión ha caducado. Vuelve a entrar." }, { status: 401 });
  }

  const url = new URL(request.url);
  const parsed = libraryQuerySchema.safeParse({
    genre: url.searchParams.get("genre") ?? undefined,
    sort: url.searchParams.get("sort") ?? undefined,
  });
  const genre = parsed.success ? (parsed.data.genre ?? null) : null;
  const sort = parsed.success ? parsed.data.sort : "recent";

  const [interactions, libraryGenres] = await Promise.all([
    prisma.userInteraction.findMany({
      where: {
        userId,
        inLibrary: true,
        ...(genre ? { track: { genres: { has: genre } } } : {}),
      },
      include: { track: true },
      orderBy: orderByFor(sort),
    }),
    prisma.userInteraction.findMany({
      where: { userId, inLibrary: true },
      select: { track: { select: { genres: true } } },
    }),
  ]);

  const aggregates = await getRatingAggregates(interactions.map((row) => row.trackId));

  const payload: LibraryResponse = {
    items: interactions.map((row) => toTrackDTO(row.track, aggregates.get(row.trackId), row)),
    genres: unique(libraryGenres.flatMap((row) => row.track.genres))
      .sort((a, b) => a.localeCompare(b))
      .slice(0, 40),
    total: libraryGenres.length,
  };

  return NextResponse.json(payload);
}
