import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validators";

/** Acceso demo de un clic (crea el oyente demo si todavía no existe). */
export const DEMO_EMAIL = "demo@freq.app";
export const DEMO_PASSWORD = "freqdemo123";
export const DEMO_USERNAME = "demo";

type SessionUserPayload = {
  id: string;
  name: string;
  email: string;
  username: string;
  invertSwipe: boolean;
};

async function ensureDemoUser() {
  const existing = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (existing) return existing;

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  try {
    return await prisma.user.create({
      data: {
        username: DEMO_USERNAME,
        email: DEMO_EMAIL,
        passwordHash,
      },
    });
  } catch {
    // Carrera entre dos visitantes demo: el segundo recoge el usuario creado.
    return prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  pages: { signIn: "/login" },
  trustHost: true,
  providers: [
    Credentials({
      name: "Credenciales",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Contraseña", type: "password" },
        demo: { label: "Demo", type: "text" },
      },
      authorize: async (raw): Promise<SessionUserPayload | null> => {
        const input = (raw ?? {}) as Record<string, unknown>;

        if (input.demo === "1" || input.demo === true) {
          const demoUser = await ensureDemoUser();
          if (!demoUser) return null;
          return {
            id: demoUser.id,
            name: demoUser.username,
            email: demoUser.email,
            username: demoUser.username,
            invertSwipe: demoUser.invertSwipe,
          };
        }

        const parsed = loginSchema.safeParse(input);
        if (!parsed.success) return null;

        const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
        if (!user) return null;

        const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!valid) return null;

        return {
          id: user.id,
          name: user.username,
          email: user.email,
          username: user.username,
          invertSwipe: user.invertSwipe,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.username = user.username ?? user.name ?? "";
        token.invertSwipe = user.invertSwipe ?? false;
      }
      return token;
    },
    session({ session, token }) {
      const claims = token as { id?: string; username?: string; invertSwipe?: boolean };
      if (session.user) {
        session.user.id = claims.id ?? token.sub ?? "";
        session.user.username = claims.username ?? session.user.name ?? "";
        session.user.invertSwipe = claims.invertSwipe ?? false;
      }
      return session;
    },
  },
});
