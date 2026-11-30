import type { Metadata } from "next";
import { Lobby } from "@/components/lobby";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hydrateTracks } from "@/lib/tracks";
import type { LobbyTrackDTO } from "@/types/music";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lobby",
  description: "Tu biblioteca suena de fondo, con luz propia y datos de cada pista.",
};

interface LobbyData {
  tracks: LobbyTrackDTO[];
  libraryCount: number;
}

const EMPTY: LobbyData = { tracks: [], libraryCount: 0 };

/** Solo lo guardado que tiene preview: el lobby vive de audio de 30 s. */
async function loadLobby(userId: string | null): Promise<LobbyData> {
  if (!userId) return EMPTY;

  try {
    const [rows, libraryCount] = await Promise.all([
      prisma.userInteraction.findMany({
        where: { userId, inLibrary: true, track: { previewUrl: { not: null } } },
        include: { track: true },
        orderBy: { updatedAt: "desc" },
        take: 40,
      }),
      prisma.userInteraction.count({ where: { userId, inLibrary: true } }),
    ]);

    const hydrated = await hydrateTracks(
      rows.map((row) => row.track),
      userId,
    );
    const byId = new Map(hydrated.map((track) => [track.id, track]));

    const tracks: LobbyTrackDTO[] = rows.flatMap((row) => {
      const track = byId.get(row.trackId);
      return track ? [{ ...track, savedAt: row.updatedAt.toISOString() }] : [];
    });

    return { tracks, libraryCount };
  } catch {
    return EMPTY;
  }
}

export default async function HomePage() {
  const session = await auth();
  const userId = session?.user?.id ?? null;
  const data = await loadLobby(userId);

  return (
    <Lobby tracks={data.tracks} libraryCount={data.libraryCount} signedIn={Boolean(userId)} />
  );
}
