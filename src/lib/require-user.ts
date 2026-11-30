import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

/** Guard de servidor para las vistas privadas. */
export async function requireUserId(): Promise<string> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login");
  return userId;
}

/** Guard para route handlers: devuelve null en lugar de redirigir. */
export async function getSessionUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}
