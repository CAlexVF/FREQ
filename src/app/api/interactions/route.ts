import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/require-user";
import { toInteractionDTO } from "@/lib/tracks";
import { round } from "@/lib/utils";
import { interactionSchema } from "@/lib/validators";
import type { InteractionResponse } from "@/types/music";

export const dynamic = "force-dynamic";

const trackIdSchema = z.string().uuid("Identificador de pista inválido");

/**
 * POST /api/interactions
 * Guarda (o actualiza) swipe, calificación y pertenencia a la biblioteca.
 * - LIKE implica guardar en biblioteca; DISLIKE la retira.
 * - Una nota enviada mantiene la pista en la biblioteca salvo `inLibrary: false`.
 */
export async function POST(request: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Tu sesión ha caducado. Vuelve a entrar." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = interactionSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
      { status: 400 },
    );
  }

  const { trackId, swipeAction, rating, inLibrary } = parsed.data;

  const track = await prisma.track.findUnique({ where: { id: trackId }, select: { id: true } });
  if (!track) {
    return NextResponse.json({ error: "No encontramos esa canción" }, { status: 404 });
  }

  const existing = await prisma.userInteraction.findUnique({
    where: { userId_trackId: { userId, trackId } },
  });

  const nextSwipe = swipeAction ?? existing?.swipeAction ?? "NONE";
  const nextRating = rating === undefined ? (existing?.rating ?? null) : rating;

  let nextInLibrary: boolean;
  if (inLibrary !== undefined) {
    nextInLibrary = inLibrary;
  } else if (swipeAction === "LIKE") {
    nextInLibrary = true;
  } else if (swipeAction === "DISLIKE") {
    nextInLibrary = false;
  } else {
    nextInLibrary = existing?.inLibrary ?? false;
  }

  let interaction;
  try {
    interaction = await prisma.userInteraction.upsert({
      where: { userId_trackId: { userId, trackId } },
      create: {
        userId,
        trackId,
        swipeAction: nextSwipe,
        rating: nextRating,
        inLibrary: nextInLibrary,
      },
      update: {
        swipeAction: nextSwipe,
        rating: nextRating,
        inLibrary: nextInLibrary,
      },
    });
  } catch (error) {
    // El JWT puede referenciar un usuario que ya no existe (por ejemplo, tras
    // cambiar de base de datos o borrar la cuenta): pedimos volver a entrar.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return NextResponse.json(
        { error: "Tu sesión ya no es válida. Vuelve a entrar." },
        { status: 401 },
      );
    }
    throw error;
  }

  const aggregate = await prisma.userInteraction.aggregate({
    where: { trackId, rating: { not: null } },
    _avg: { rating: true },
    _count: { _all: true },
  });

  const payload: InteractionResponse = {
    interaction: toInteractionDTO(interaction)!,
    trackId,
    averageRating: aggregate._avg.rating === null ? null : round(aggregate._avg.rating, 2),
    ratingCount: aggregate._count._all,
  };

  return NextResponse.json(payload);
}

/** DELETE /api/interactions?trackId=… → quita la pista de la biblioteca. */
export async function DELETE(request: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Tu sesión ha caducado. Vuelve a entrar." }, { status: 401 });
  }

  const url = new URL(request.url);
  const parsed = trackIdSchema.safeParse(url.searchParams.get("trackId") ?? "");
  if (!parsed.success) {
    return NextResponse.json({ error: "Identificador de pista inválido" }, { status: 400 });
  }

  await prisma.userInteraction.updateMany({
    where: { userId, trackId: parsed.data },
    data: { inLibrary: false },
  });

  return NextResponse.json({ ok: true, trackId: parsed.data });
}
