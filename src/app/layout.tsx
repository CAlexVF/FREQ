import type { Metadata } from "next";
import { Doto, Inter } from "next/font/google";
import "./globals.css";
import { AmbientStage } from "@/components/ambient-stage";
import { AppProvider } from "@/components/app-provider";
import { Navbar } from "@/components/navbar";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { AppUserDTO } from "@/types/music";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const display = Doto({
  subsets: ["latin"],
  weight: "variable",
  variable: "--font-display",
  display: "swap",
});

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "FREQ — descubre, escucha, guarda",
    template: "%s · FREQ",
  },
  description:
    "Descubre música deslizando canciones: guarda tus favoritas, ponles nota y arma tu biblioteca.",
  applicationName: "FREQ",
};

async function loadUser(): Promise<AppUserDTO | null> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;

  try {
    return await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, email: true, invertSwipe: true },
    });
  } catch {
    return null;
  }
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await loadUser();

  return (
    <html lang="es" className={`${inter.variable} ${display.variable}`}>
      <body className="relative min-h-screen bg-obsidian font-sans text-ink antialiased">
        <AmbientStage>
          <AppProvider user={user}>
            <Navbar />
            <main className="relative mx-auto w-full max-w-6xl px-4 pb-28 pt-10 sm:px-6 md:pb-16">
              {children}
            </main>
          </AppProvider>
        </AmbientStage>
      </body>
    </html>
  );
}
