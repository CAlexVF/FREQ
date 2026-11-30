import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_GLOBAL_AVERAGE,
  bayesianScore,
  periodStart,
} from "@/lib/ranking";
import { getSessionUserId } from "@/lib/require-user";
import { hydrateTracks } from "@/lib/tracks";
import { round, unique } from "@/lib/utils";
import { topQuerySchema } from "@/lib/validators";
import type { TopResponse, TopTrackDTO } from "@/types/music";

export const dynamic = "force-dynamic";

/**
 * Ranking comunitario con media bayesiana:
 * score = (v / (v + m)) * R + (m / (v + m)) * C
 */
export async function GET(request: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Tu sesión ha caducado. Vuelve a entrar." }, { status: 401 });
  }

  const url = new URL(request.url);
  const parsed = topQuerySchema.safeParse({
    period: url.searchParams.get("period") ?? undefined,
    genre: url.searchParams.get("genre") ?? undefined,
  });
  const period = parsed.success ? parsed.data.period : "month";
  const genre = parsed.success ? (parsed.data.genre ?? null) : null;

  const since = periodStart(period);
  const ratingWhere: Prisma.UserInteractionWhereInput = {
    rating: { not: null },
    ...(since ? { updatedAt: { gte: since } } : {}),
  };

  const [allTracks, globalAggregate] = await Promise.all([
    prisma.track.findMany({ select: { id: true, genres: true } }),
    prisma.userInteraction.aggregate({ where: ratingWhere, _avg: { rating: true } }),
  ]);

  const availableGenres = unique(allTracks.flatMap((track) => track.genres))
    .sort((a, b) => a.localeCompare(b))
    .slice(0, 40);

  const globalAverage = round(globalAggregate._avg.rating ?? DEFAULT_GLOBAL_AVERAGE, 2);
  const scopedIds = genre
    ? allTracks.filter((track) => track.genres.includes(genre)).map((track) => track.id)
    : null;

  if (scopedIds && scopedIds.length === 0) {
    const empty: TopResponse = {
      period,
      genre,
      globalAverage,
      genres: availableGenres,
      tracks: [],
    };
    return NextResponse.json(empty);
  }

  const groups = await prisma.userInteraction.groupBy({
    by: ["trackId"],
    where: scopedIds ? { ...ratingWhere, trackId: { in: scopedIds } } : ratingWhere,
    _avg: { rating: true },
    _count: { _all: true },
  });

  const scored = groups
    .map((group) => ({
      trackId: group.trackId,
      average: round(group._avg.rating ?? 0, 2),
      votes: group._count._all,
    }))
    .map((entry) => ({
      ...entry,
      score: bayesianScore({
        average: entry.average,
        votes: entry.votes,
        globalAverage,
      }),
    }))
    .sort((a, b) => b.score - a.score || b.votes - a.votes)
    .slice(0, 50);

  if (scored.length === 0) {
    const empty: TopResponse = {
      period,
      genre,
      globalAverage,
      genres: availableGenres,
      tracks: [],
    };
    return NextResponse.json(empty);
  }

  const rows = await prisma.track.findMany({
    where: { id: { in: scored.map((entry) => entry.trackId) } },
  });
  const hydrated = await hydrateTracks(rows, userId);
  const byId = new Map(hydrated.map((track) => [track.id, track]));

  const tracks: TopTrackDTO[] = scored.flatMap((entry, index) => {
    const track = byId.get(entry.trackId);
    if (!track) return [];
    return [
      {
        ...track,
        rank: index + 1,
        average: entry.average,
        votes: entry.votes,
        score: entry.score,
      },
    ];
  });

  const payload: TopResponse = {
    period,
    genre,
    globalAverage,
    genres: availableGenres,
    tracks,
  };

  return NextResponse.json(payload);
}
