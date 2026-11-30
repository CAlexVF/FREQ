"use client";

import { Pause, Play, Star } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { apiGet } from "@/lib/client-api";
import { useAmbientSource } from "@/components/ambient-stage";
import { ErrorBanner, EmptyState, SectionHeading, SkeletonList } from "@/components/ui";
import { useTrackModal } from "@/components/user-context";
import { RANKING_PERIODS } from "@/lib/ranking";
import { cn, formatRating } from "@/lib/utils";
import type { RankingPeriod, TopResponse, TrackDTO } from "@/types/music";

export function TopView() {
  const searchParams = useSearchParams();
  const [period, setPeriod] = useState<RankingPeriod>("month");
  const [genre, setGenre] = useState(searchParams.get("genre") ?? "");
  const [data, setData] = useState<TopResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const { openTrack } = useTrackModal();

  useEffect(() => {
    setGenre(searchParams.get("genre") ?? "");
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const params = new URLSearchParams({ period });
    if (genre) params.set("genre", genre);

    apiGet<TopResponse>(`/api/tracks/top?${params.toString()}`)
      .then((response) => {
        if (!active) return;
        setData(response);
        setError(null);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(requestError instanceof Error ? requestError.message : "No pudimos cargar el Top. Prueba otra vez.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [period, genre]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const togglePreview = (track: TrackDTO) => {
    if (!track.previewUrl) return;

    if (!audioRef.current) {
      const element = new Audio();
      element.addEventListener("ended", () => setPlayingId(null));
      audioRef.current = element;
    }

    const audio = audioRef.current;
    if (playingId === track.id) {
      audio.pause();
      setPlayingId(null);
      return;
    }

    audio.src = track.previewUrl;
    void audio
      .play()
      .then(() => setPlayingId(track.id))
      .catch(() => setPlayingId(null));
  };

  const tracks = data?.tracks ?? [];
  const playingTrack = tracks.find((item) => item.id === playingId) ?? null;

  // El preview del ranking también pinta la luz de fondo.
  useAmbientSource(playingTrack?.genres, Boolean(playingTrack), playingTrack?.id);

  return (
    <div className="animate-fade-up">
      <SectionHeading title="Top" />

      <div className="mb-6 flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="hide-scrollbar -mx-1 flex overflow-x-auto">
          {RANKING_PERIODS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setPeriod(option.value)}
              aria-pressed={period === option.value}
              title={option.hint}
              className={cn(
                "whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                period === option.value
                  ? "bg-ink text-obsidian"
                  : "text-muted hover:bg-white/[0.04] hover:text-ink",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-[11px] text-muted">
          Género
          <select
            value={genre}
            onChange={(event) => setGenre(event.target.value)}
            className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink outline-none"
          >
            <option value="">Todos</option>
            {(data?.genres ?? []).map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? (
        <div className="mb-5">
          <ErrorBanner message={error} />
        </div>
      ) : null}

      {loading ? (
        <SkeletonList />
      ) : tracks.length === 0 ? (
        <EmptyState
          title="Nadie ha votado todavía en este periodo"
          description="Prueba con otro periodo u otro género."
        />
      ) : (
        <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {tracks.map((track) => (
            <li
              key={track.id}
              className="flex items-center gap-3 px-3 py-3 transition-colors hover:bg-white/[0.035] sm:gap-4 sm:px-4"
            >
              <span
                className={cn(
                  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-display text-lg tabular-nums",
                  track.rank <= 3
                    ? "border-rate/25 bg-rate/10 text-rate shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
                    : "border-transparent text-muted/50",
                )}
              >
                {String(track.rank).padStart(2, "0")}
              </span>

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
                  onClick={() => openTrack(track)}
                  className="block max-w-full truncate text-left text-sm font-medium text-ink transition-colors hover:text-like"
                  title={track.title}
                >
                  {track.title}
                </button>
                <p className="truncate text-xs text-muted">{track.artist}</p>
                <p className="mt-0.5 hidden truncate text-[11px] text-muted/70 sm:block">
                  {[track.releaseYear, ...track.genres.slice(0, 2)].filter(Boolean).join(" · ")}
                </p>
              </div>

              <div className="hidden w-24 shrink-0 items-center justify-end gap-1 text-xs text-muted sm:flex">
                {track.votes > 0 ? (
                  <>
                    <Star size={12} style={{ color: "#F59E0B", fill: "#F59E0B" }} aria-hidden="true" />
                    <span className="tabular-nums text-ink">{track.average.toFixed(1)}</span>
                    <span className="text-[10px] text-muted/60">({track.votes})</span>
                  </>
                ) : (
                  <span className="text-[10px] text-muted/60">Sin votos</span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => togglePreview(track)}
                  disabled={!track.previewUrl}
                  aria-label={`Escuchar un avance de ${track.title}`}
                  title={track.previewUrl ? "Escuchar 30 segundos" : "No hay avance disponible"}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted transition-colors hover:border-like/50 hover:text-like disabled:opacity-30"
                >
                  {playingId === track.id ? (
                    <Pause size={13} aria-hidden="true" />
                  ) : (
                    <Play size={13} aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => openTrack(track)}
                  aria-label={`Abrir y calificar ${track.title}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted transition-colors hover:border-rate/50 hover:text-rate"
                >
                  <Star size={13} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}

      <p className="mt-4 text-[11px] text-muted/70">
        La media premia las notas altas repetidas, no un único 5.
      </p>
    </div>
  );
}
