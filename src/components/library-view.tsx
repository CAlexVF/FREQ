"use client";

import Link from "next/link";
import { Compass, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { apiGet, apiSend } from "@/lib/client-api";
import { StarRating } from "@/components/star-rating";
import { EmptyState, ErrorBanner, Pill, SectionHeading, SkeletonList } from "@/components/ui";
import { useTrackModal } from "@/components/user-context";
import { cn, formatRating } from "@/lib/utils";
import type { InteractionResponse, LibraryResponse, TrackDTO } from "@/types/music";

type SortOption = "recent" | "rating" | "title";

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: "recent", label: "Recién guardadas" },
  { value: "rating", label: "Mi calificación" },
  { value: "title", label: "Título A–Z" },
];

export function LibraryView() {
  const [items, setItems] = useState<TrackDTO[]>([]);
  const [genres, setGenres] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [genre, setGenre] = useState("");
  const [sort, setSort] = useState<SortOption>("recent");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { openTrack } = useTrackModal();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ sort });
      if (genre) params.set("genre", genre);
      const data = await apiGet<LibraryResponse>(`/api/library?${params.toString()}`);
      setItems(data.items);
      setGenres(data.genres);
      setTotal(data.total);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No pudimos cargar tu biblioteca. Prueba otra vez.");
    } finally {
      setLoading(false);
    }
  }, [genre, sort]);

  useEffect(() => {
    void load();
  }, [load]);

  const rateInline = async (track: TrackDTO, value: number) => {
    setItems((current) =>
      current.map((item) =>
        item.id === track.id
          ? {
              ...item,
              userInteraction: item.userInteraction
                ? { ...item.userInteraction, rating: value }
                : {
                    swipeAction: "LIKE",
                    rating: value,
                    inLibrary: true,
                    updatedAt: new Date().toISOString(),
                  },
            }
          : item,
      ),
    );

    try {
      const result = await apiSend<InteractionResponse>("/api/interactions", "POST", {
        trackId: track.id,
        rating: value,
        inLibrary: true,
      });
      setItems((current) =>
        current.map((item) =>
          item.id === track.id
            ? {
                ...item,
                averageRating: result.averageRating,
                ratingCount: result.ratingCount,
                userInteraction: result.interaction,
              }
            : item,
        ),
      );
    } catch (rateError) {
      setError(rateError instanceof Error ? rateError.message : "No pudimos guardar tu nota. Prueba otra vez.");
    }
  };

  const removeFromLibrary = async (track: TrackDTO) => {
    const snapshot = items;
    setItems((current) => current.filter((item) => item.id !== track.id));
    setTotal((current) => Math.max(0, current - 1));
    try {
      await apiSend<{ ok: boolean }>(
        `/api/interactions?trackId=${encodeURIComponent(track.id)}`,
        "DELETE",
      );
    } catch (removeError) {
      setItems(snapshot);
      setTotal(snapshot.length);
      setError(removeError instanceof Error ? removeError.message : "No pudimos quitarla. Prueba otra vez.");
    }
  };

  return (
    <div className="animate-fade-up">
      <SectionHeading
        title="Mi Biblioteca"
        actions={<Pill tone="like">{total} {total === 1 ? "canción" : "canciones"}</Pill>}
      />

      <div className="mb-5 flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex items-center gap-2 text-[11px] text-muted">
          Género
          <select
            value={genre}
            onChange={(event) => setGenre(event.target.value)}
            className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink outline-none"
          >
            <option value="">Todos</option>
            {genres.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <div className="hide-scrollbar -mx-1 flex overflow-x-auto">
          {SORT_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setSort(option.value)}
              aria-pressed={sort === option.value}
              className={cn(
                "whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors",
                sort === option.value
                  ? "bg-ink text-obsidian"
                  : "text-muted hover:bg-white/[0.04] hover:text-ink",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="mb-5">
          <ErrorBanner message={error} />
        </div>
      ) : null}

      {loading ? (
        <SkeletonList />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Compass size={22} aria-hidden="true" />}
          title={total === 0 ? "Tu biblioteca está vacía" : "Nada con ese filtro"}
          description={
            total === 0
              ? "Guarda una canción en Explorar y aparecerá aquí."
              : "Prueba con otro género."
          }
          action={
            <Link
              href="/explorar"
              className="mt-1 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-obsidian"
            >
              <Compass size={14} aria-hidden="true" /> Ir a Explorar
            </Link>
          }
        />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_24px_50px_-40px_rgba(0,0,0,0.95)]">
          {items.map((track) => (
            <li
              key={track.id}
              className="relative flex flex-col gap-3 px-3 py-4 transition-colors before:absolute before:inset-y-0 before:left-0 before:w-px before:bg-like/0 before:transition-colors hover:bg-white/[0.035] hover:before:bg-like/60 sm:flex-row sm:items-center sm:gap-4 sm:px-4"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={track.coverUrl}
                  alt={`Portada de ${track.album ?? track.title}`}
                  loading="lazy"
                  className="h-12 w-12 shrink-0 rounded-lg border border-line object-cover transition-transform duration-300 hover:scale-105"
                />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => openTrack(track, () => void load())}
                    className="block max-w-full truncate text-left text-sm font-medium text-ink transition-colors hover:text-like"
                    title={track.title}
                  >
                    {track.title}
                  </button>
                  <p className="truncate text-xs text-muted">{track.artist}</p>
                  <p className="mt-0.5 truncate text-[11px] text-muted/70">
                    {[track.releaseYear, ...track.genres.slice(0, 2)].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 pl-[60px] sm:justify-end sm:pl-0">
                <div className="flex flex-col gap-1">
                  <StarRating
                    value={track.userInteraction?.rating ?? 0}
                    onChange={(value) => void rateInline(track, value)}
                    size={16}
                    label={`Tu calificación para ${track.title}`}
                  />
                  <span className="text-[10px] text-muted/70">
                    {track.ratingCount > 0
                      ? `Comunidad ${formatRating(track.averageRating)} · ${track.ratingCount} ${
                          track.ratingCount === 1 ? "voto" : "votos"
                        }`
                      : "Todavía sin votos"}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => void removeFromLibrary(track)}
                  aria-label={`Quitar ${track.title} de la biblioteca`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted transition-colors hover:border-pass/50 hover:text-pass"
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
