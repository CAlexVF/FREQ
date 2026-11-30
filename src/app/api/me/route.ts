import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/require-user";
import { meUpdateSchema } from "@/lib/validators";
import type { MeResponse } from "@/types/music";

export const dynamic = "force-dynamic";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Tu sesión ha caducado. Vuelve a entrar." }, { status: 401 });
  }

  const [user, library, rated, interactions] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, email: true, invertSwipe: true },
    }),
    prisma.userInteraction.count({ where: { userId, inLibrary: true } }),
    prisma.userInteraction.count({ where: { userId, rating: { not: null } } }),
    prisma.userInteraction.count({ where: { userId } }),
  ]);

  if (!user) {
    return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
  }

  const payload: MeResponse = { user, stats: { library, rated, interactions } };
  return NextResponse.json(payload);
}

/** PATCH /api/me — invierte la dirección del swipe del usuario. */
export async function PATCH(request: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Tu sesión ha caducado. Vuelve a entrar." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = meUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: { invertSwipe: parsed.data.invertSwipe },
    select: { id: true, username: true, email: true, invertSwipe: true },
  });

  return NextResponse.json({ user });
}
