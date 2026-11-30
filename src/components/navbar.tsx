"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useEffect, useState } from "react";
import {
  ArrowLeftRight,
  BarChart3,
  Compass,
  House,
  Library,
  LogOut,
  Search,
  Sparkles,
  UserRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { SearchDialog } from "@/components/search-dialog";
import { useAppUser } from "@/components/user-context";
import { cn } from "@/lib/utils";

const NAV: Array<{ href: string; label: string; shortLabel: string; icon: LucideIcon }> = [
  { href: "/", label: "Lobby", shortLabel: "Lobby", icon: House },
  { href: "/explorar", label: "Explorar", shortLabel: "Explorar", icon: Compass },
  { href: "/indagar", label: "Indagar", shortLabel: "Indagar", icon: Sparkles },
  { href: "/top", label: "Top", shortLabel: "Top", icon: BarChart3 },
  { href: "/library", label: "Mi Biblioteca", shortLabel: "Biblioteca", icon: Library },
];

export function Navbar() {
  const pathname = usePathname();
  const { user, invertSwipe, togglingInvert, setInvertSwipe } = useAppUser();
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (user) setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [user]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-obsidian/70 backdrop-blur-2xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href={user ? "/" : "/login"}
            className="group font-display text-2xl leading-none tracking-tight text-ink transition-opacity hover:opacity-85"
            aria-label="FREQ, inicio"
          >
            FREQ
            <span className="text-like drop-shadow-[0_0_10px_rgba(16,185,129,0.55)]">.</span>
          </Link>

          {user ? (
            <nav className="hidden items-center gap-1 md:flex" aria-label="Vistas principales">
              {NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                      isActive(item.href)
                        ? "bg-white/[0.07] text-ink shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]"
                        : "text-muted hover:bg-white/[0.03] hover:text-ink",
                    )}
                  >
                    <Icon
                      size={14}
                      aria-hidden="true"
                      className={isActive(item.href) ? "text-like" : undefined}
                    />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          ) : null}

          <div className="flex items-center gap-2">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="hidden items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-muted transition-colors hover:border-like/35 hover:text-ink sm:inline-flex"
                  aria-label="Buscar música"
                >
                  <Search size={13} aria-hidden="true" />
                  Buscar
                  <kbd className="ml-2 rounded border border-line px-1.5 py-0.5 text-[10px] text-muted/70">
                    ⌘K
                  </kbd>
                </button>
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-muted transition-colors hover:text-ink sm:hidden"
                  aria-label="Buscar música"
                >
                  <Search size={15} aria-hidden="true" />
                </button>
              </>
            ) : null}

            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((open) => !open)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-elevated text-[11px] font-semibold uppercase tracking-wide text-ink transition-colors hover:border-white/25"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label={`Perfil de ${user.username}`}
                >
                  {user.username.slice(0, 2)}
                </button>

                {menuOpen ? (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div
                      role="menu"
                      className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-line bg-surface p-2 shadow-modal"
                    >
                      <div className="flex items-center gap-2 px-2 py-2">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-muted">
                          <UserRound size={14} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm text-ink">{user.username}</p>
                          <p className="truncate text-[11px] text-muted">{user.email}</p>
                        </div>
                      </div>

                      <div className="my-2 h-px bg-line" />

                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={invertSwipe}
                        onClick={() => void setInvertSwipe(!invertSwipe)}
                        disabled={togglingInvert}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-xs text-muted transition-colors hover:bg-white/[0.04] hover:text-ink disabled:opacity-60"
                      >
                        <span className="flex items-center gap-2">
                          <ArrowLeftRight size={13} aria-hidden="true" />
                          Invertir swipe
                        </span>
                        <span
                          className={cn(
                            "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                            invertSwipe ? "bg-like" : "bg-line",
                          )}
                        >
                          <span
                            className={cn(
                              "absolute h-4 w-4 rounded-full bg-ink transition-transform",
                              invertSwipe ? "translate-x-[18px]" : "translate-x-0.5",
                            )}
                          />
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void signOut({ callbackUrl: "/login" })}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs text-muted transition-colors hover:bg-white/[0.04] hover:text-pass"
                      >
                        <LogOut size={13} aria-hidden="true" />
                        Cerrar sesión
                      </button>
                    </div>
                  </>
                ) : null}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="rounded-full px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:text-ink"
                >
                  Entrar
                </Link>
                <Link
                  href="/register"
                  className="rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-obsidian transition-opacity hover:opacity-90"
                >
                  Crear cuenta
                </Link>
              </div>
            )}
          </div>
        </div>
        <span
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent"
          aria-hidden="true"
        />
      </header>

      {user ? (
        <nav
          className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-obsidian/95 backdrop-blur-xl md:hidden"
          aria-label="Vistas principales"
        >
          <div className="mx-auto flex max-w-md items-stretch justify-between px-2 pb-[env(safe-area-inset-bottom)]">
            {NAV.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "relative flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition-colors",
                    isActive(item.href) ? "text-ink" : "text-muted",
                  )}
                >
                  {isActive(item.href) ? (
                    <span
                      className="absolute top-0 h-0.5 w-8 rounded-full bg-like"
                      aria-hidden="true"
                    />
                  ) : null}
                  <Icon
                    size={18}
                    aria-hidden="true"
                    className={cn(isActive(item.href) ? "text-like" : undefined)}
                  />
                  {item.shortLabel}
                </Link>
              );
            })}
          </div>
        </nav>
      ) : null}

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
