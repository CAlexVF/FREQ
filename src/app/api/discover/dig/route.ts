import type { Prisma, Track } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cacheExternalTracks, fetchSimilarDiscoveries } from "@/lib/music-service";
import { getSessionUserId } from "@/lib/require-user";
import { hydrateTracks } from "@/lib/tracks";
import { shuffle, unique } from "@/lib/utils";
import type { DigResponse, DigTrackDTO } from "@/types/music";

export const dynamic = "force-dynamic";

const QUEUE_SIZE = 12;
const AFFINITY_SHARE = 0.75;

interface SeedRow {
  track: Track;
}

function affinityReason(track: Track, seeds: SeedRow[]): string {
  const sameArtist = seeds.find((seed) => seed.track.artist === track.artist);
  if (sameArtist) return `Porque te gustó ${sameArtist.track.artist}`;

  const sharedSeed = seeds.find((seed) => seed.track.genres.some((genre) => track.genres.includes(genre)));
  if (sharedSeed) {
    const shared = track.genres.find((genre) => sharedSeed.track.genres.includes(genre));
    return shared
      ? `Porque te gustó “${sharedSeed.track.title}” · ${shared}`
      : `Porque te gustó “${sharedSeed.track.title}”`;
  }

  return track.genres[0]
    ? `Suena a ${track.genres[0]}`
    : "Tiene que ver con lo que ya guardas";
}

function adjacencyReason(track: Track, seeds: SeedRow[]): string {
  const secondary = unique(seeds.flatMap((seed) => seed.track.genres.slice(1)));
  const genre = track.genres.find((item) => secondary.includes(item));
  if (genre) return `Para cambiar de aire: ${genre}`;
  if (track.releaseYear) return `De la misma época (${track.releaseYear})`;
  return "Algo distinto, pero cerca de tus gustos";
}

/**
 * Descubrimiento guiado por gustos.
 * Cola híbrida 75% afinidad directa / 25% exploración adyacente.
 */
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Tu sesión ha caducado. Vuelve a entrar." }, { status: 401 });
  }

  const seeds = await prisma.userInteraction.findMany({
    where: {
      userId,
      OR: [{ inLibrary: true }, { rating: { gte: 4 } }],
    },
    include: { track: true },
    orderBy: { updatedAt: "desc" },
    take: 8,
  });

  const seen = await prisma.userInteraction.findMany({
    where: { userId },
    select: { trackId: true },
  });
  const excludedIds = seen.map((row) => row.trackId);

  if (seeds.length === 0) {
    const payload: DigResponse = {
      coldStart: true,
      tracks: [],
      seedsCount: 0,
      requiredSeeds: 3,
      genres: [],
    };
    return NextResponse.json(payload);
  }

  const seedRows: SeedRow[] = seeds.map((seed) => ({ track: seed.track }));
  const primaryGenres = unique(seedRows.slice(0, 4).flatMap((seed) => seed.track.genres.slice(0, 2)));
  const secondaryGenres = unique(seedRows.flatMap((seed) => seed.track.genres.slice(1)));
  const seedArtists = unique(seedRows.map((seed) => seed.track.artist));
  const seedYears = seedRows
    .map((seed) => seed.track.releaseYear)
    .filter((year): year is number => typeof year === "number");

  const affinityClauses: Prisma.TrackWhereInput[] = [];
  if (primaryGenres.length > 0) affinityClauses.push({ genres: { hasSome: primaryGenres } });
  if (seedArtists.length > 0) affinityClauses.push({ artist: { in: seedArtists } });

  const affinityRows =
    affinityClauses.length > 0
      ? await prisma.track.findMany({
          where: { id: { notIn: excludedIds }, OR: affinityClauses },
          take: 80,
        })
      : [];

  const affinityIds = affinityRows.map((row) => row.id);

  const yearWindow = unique(
    seedYears.flatMap((year) => [year - 4, year - 2, year + 2, year + 4]),
  );

  const adjacencyClauses: Prisma.TrackWhereInput[] = [];
  if (secondaryGenres.length > 0) adjacencyClauses.push({ genres: { hasSome: secondaryGenres } });
  if (yearWindow.length > 0) adjacencyClauses.push({ releaseYear: { in: yearWindow } });

  const adjacencyRows =
    adjacencyClauses.length > 0
      ? await prisma.track.findMany({
          where: {
            id: { notIn: [...excludedIds, ...affinityIds] },
            OR: adjacencyClauses,
          },
          take: 80,
        })
      : [];

  const affinityQuota = Math.round(QUEUE_SIZE * AFFINITY_SHARE);
  const adjacencyQuota = QUEUE_SIZE - affinityQuota;

  // Afinidad externa (Last.fm) cuando hay clave; si no, la DB cubre toda la cuota.
  const similar = await fetchSimilarDiscoveries(
    seedRows.slice(0, 3).map((seed) => ({ artist: seed.track.artist, title: seed.track.title })),
    4,
  );
  const cachedSimilar = similar.length > 0 ? await cacheExternalTracks(similar) : [];
  const similarRows = cachedSimilar
    .filter((row) => !excludedIds.includes(row.id))
    .slice(0, 3);

  const affinityPicks = shuffle(affinityRows).slice(
    0,
    Math.max(0, affinityQuota - similarRows.length),
  );
  const adjacencyPicks = shuffle(adjacencyRows).slice(0, adjacencyQuota);

  const reasonByTrackId = new Map<string, string>();
  for (const track of affinityPicks) reasonByTrackId.set(track.id, affinityReason(track, seedRows));
  for (const track of adjacencyPicks) reasonByTrackId.set(track.id, adjacencyReason(track, seedRows));
  for (const row of similarRows) {
    const match = similar.find((item) => item.externalId === row.externalId);
    reasonByTrackId.set(row.id, match?.reason ?? "Afín a tu biblioteca");
  }

  const affinityQueue: Track[] = [...affinityPicks, ...similarRows];
  const ordered: Track[] = [];
  let affinityIndex = 0;
  let adjacencyIndex = 0;

  while (
    (affinityIndex < affinityQueue.length || adjacencyIndex < adjacencyPicks.length) &&
    ordered.length < QUEUE_SIZE
  ) {
    for (let step = 0; step < 3 && affinityIndex < affinityQueue.length; step += 1) {
      const next = affinityQueue[affinityIndex];
      affinityIndex += 1;
      if (next) ordered.push(next);
    }
    if (adjacencyIndex < adjacencyPicks.length) {
      const next = adjacencyPicks[adjacencyIndex];
      adjacencyIndex += 1;
      if (next) ordered.push(next);
    }
  }

  // Relleno de seguridad: la cola siempre intenta entregar QUEUE_SIZE tarjetas.
  if (ordered.length < QUEUE_SIZE) {
    const usedIds = new Set([...excludedIds, ...ordered.map((row) => row.id)]);
    const spare = await prisma.track.findMany({
      where: { id: { notIn: Array.from(usedIds) } },
      take: 40,
    });
    for (const row of shuffle(spare)) {
      if (ordered.length >= QUEUE_SIZE) break;
      ordered.push(row);
      if (!reasonByTrackId.has(row.id)) {
        reasonByTrackId.set(row.id, affinityReason(row, seedRows));
      }
    }
  }

  const hydrated = await hydrateTracks(ordered.slice(0, QUEUE_SIZE), userId);
  const tracks: DigTrackDTO[] = hydrated.map((track) => ({
    ...track,
    reason: reasonByTrackId.get(track.id) ?? "Afín a tu biblioteca",
  }));

  const payload: DigResponse = {
    coldStart: false,
    tracks,
    seedsCount: seeds.length,
    requiredSeeds: 3,
    genres: unique([...primaryGenres, ...secondaryGenres]).sort((a, b) => a.localeCompare(b)).slice(0, 16),
  };

  return NextResponse.json(payload);
}
