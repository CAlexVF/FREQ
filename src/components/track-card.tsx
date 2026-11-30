"use client";

import { Play, Star } from "lucide-react";
import { cn, formatCount, formatRating } from "@/lib/utils";
import { Pill } from "@/components/ui";
import type { TrackDTO } from "@/types/music";

interface TrackCardProps {
  track: TrackDTO;
  onOpen: (track: TrackDTO) => void;
  className?: string;
  reason?: string;
}

export function TrackCard({ track, onOpen, className, reason }: TrackCardProps) {
  return (
    <div className={cn("group flex flex-col", className)}>
      <button
        type="button"
        onClick={() => onOpen(track)}
        className="relative aspect-square w-full overflow-hidden rounded-xl border border-line bg-surface text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-white/20 hover:shadow-lift"
        aria-label={`Abrir ${track.title} de ${track.artist}`}
      >
        {/* Portada protagonista: sin ruido visual alrededor. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={track.coverUrl}
          alt={`Portada de ${track.album ?? track.title}`}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/0 to-black/0 opacity-80" />

        <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/55 px-2 py-1 text-[11px] font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-sm">
          <Star size={11} className="text-rate" style={{ fill: "#F59E0B" }} aria-hidden="true" />
          {track.ratingCount > 0 ? (
            <>
              {formatRating(track.averageRating)}
              <span className="text-muted">· {formatCount(track.ratingCount)}</span>
            </>
          ) : (
            <span className="text-muted">Sin votos</span>
          )}
        </span>

        <span className="absolute bottom-2.5 right-2.5 inline-flex h-9 w-9 translate-y-1.5 items-center justify-center rounded-full bg-ink text-obsidian opacity-0 shadow-[0_10px_24px_-10px_rgba(0,0,0,0.9)] transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100">
          <Play size={16} style={{ fill: "#09090B" }} aria-hidden="true" />
        </span>
      </button>

      <div className="mt-3 min-w-0">
        {reason ? (
          <div className="mb-2">
            <Pill tone="like" className="max-w-full truncate">
              {reason}
            </Pill>
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => onOpen(track)}
          className="block w-full truncate text-left text-sm font-medium text-ink transition-colors hover:text-like"
          title={track.title}
        >
          {track.title}
        </button>
        <p className="mt-0.5 truncate text-xs text-muted">{track.artist}</p>
        <p className="mt-1 truncate text-[11px] text-muted/70">
          {[track.releaseYear, track.genres[0]].filter(Boolean).join(" · ")}
        </p>
      </div>
    </div>
  );
}
