import type { Track, UserInteraction } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { round } from "@/lib/utils";
import type { TrackDTO, UserInteractionDTO } from "@/types/music";

export interface RatingAggregate {
  averageRating: number | null;
  ratingCount: number;
}

export function toTrackDTO(
  row: Track,
  aggregate?: RatingAggregate,
  interaction?: UserInteraction | null,
): TrackDTO {
  return {
    id: row.id,
    externalId: row.externalId,
    title: row.title,
    artist: row.artist,
    album: row.album,
    releaseYear: row.releaseYear,
    coverUrl: row.coverUrl,
    previewUrl: row.previewUrl,
    youtubeVideoId: row.youtubeVideoId,
    genres: row.genres,
    averageRating: aggregate?.averageRating ?? null,
    ratingCount: aggregate?.ratingCount ?? 0,
    userInteraction: toInteractionDTO(interaction),
  };
}

export function toInteractionDTO(row: UserInteraction | null | undefined): UserInteractionDTO | null {
  if (!row) return null;
  return {
    swipeAction: row.swipeAction,
    rating: row.rating,
    inLibrary: row.inLibrary,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Promedio y número de votos por pista (solo notas válidas). */
export async function getRatingAggregates(trackIds: string[]): Promise<Map<string, RatingAggregate>> {
  const result = new Map<string, RatingAggregate>();
  if (trackIds.length === 0) return result;

  const groups = await prisma.userInteraction.groupBy({
    by: ["trackId"],
    where: { trackId: { in: trackIds }, rating: { not: null } },
    _avg: { rating: true },
    _count: { _all: true },
  });

  for (const group of groups) {
    result.set(group.trackId, {
      averageRating: group._avg.rating === null ? null : round(group._avg.rating, 2),
      ratingCount: group._count._all,
    });
  }
  return result;
}

/**
 * Serializa pistas de Prisma a `TrackDTO` incluyendo promedio comunitario
 * y la interacción del usuario actual.
 */
export async function hydrateTracks(
  rows: Track[],
  userId?: string | null,
): Promise<TrackDTO[]> {
  if (rows.length === 0) return [];
  const trackIds = rows.map((row) => row.id);

  const [aggregates, mine] = await Promise.all([
    getRatingAggregates(trackIds),
    userId
      ? prisma.userInteraction.findMany({ where: { userId, trackId: { in: trackIds } } })
      : Promise.resolve<UserInteraction[]>([]),
  ]);

  const mineByTrack = new Map(mine.map((row) => [row.trackId, row]));
  return rows.map((row) => toTrackDTO(row, aggregates.get(row.id), mineByTrack.get(row.id) ?? null));
}

/** Notas y biblioteca del usuario, indexadas por pista. */
export async function loadUserInteractions(
  userId: string,
  trackIds: string[],
): Promise<Map<string, UserInteraction>> {
  if (trackIds.length === 0) return new Map();
  const rows = await prisma.userInteraction.findMany({
    where: { userId, trackId: { in: trackIds } },
  });
  return new Map(rows.map((row) => [row.trackId, row]));
}
