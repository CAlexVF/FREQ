import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/require-user";
import { getTrackTrivia } from "@/lib/trivia";

export const dynamic = "force-dynamic";

const idSchema = z.string().uuid();

// El título/artista no cambia: se evita una consulta a la base en cada llamada.
const trackMemo = new Map<string, { expires: number; value: { title: string; artist: string } | null }>();
const TRACK_TTL_MS = 60 * 60 * 1000;

/** GET /api/trivia?trackId=… — dato externo (Wikipedia) para una pista. */
export async function GET(request: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Tu sesión ha caducado. Vuelve a entrar." }, { status: 401 });
  }

  const parsed = idSchema.safeParse(new URL(request.url).searchParams.get("trackId"));
  if (!parsed.success) {
    return NextResponse.json({ error: "trackId inválido" }, { status: 400 });
  }

  try {
    let track = trackMemo.get(parsed.data)?.value ?? null;
    const cached = trackMemo.get(parsed.data);
    if (!cached || cached.expires <= Date.now()) {
      track = await prisma.track.findUnique({
        where: { id: parsed.data },
        select: { title: true, artist: true },
      });
      if (trackMemo.size >= 200) trackMemo.clear();
      trackMemo.set(parsed.data, { expires: Date.now() + TRACK_TTL_MS, value: track });
    }

    if (!track) {
      return NextResponse.json({ error: "No encontramos esa canción" }, { status: 404 });
    }

    const trivia = await getTrackTrivia(track);
    return NextResponse.json(trivia, {
      headers: { "Cache-Control": "private, max-age=3600" },
    });
  } catch {
    return NextResponse.json({ fact: null, source: null, about: null }, { status: 200 });
  }
}
