"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Loader2, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiGet } from "@/lib/client-api";
import { useTrackModal } from "@/components/user-context";
import { formatRating } from "@/lib/utils";
import type { SearchResponse, TrackDTO } from "@/types/music";

export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TrackDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { openTrack } = useTrackModal();

  useEffect(() => {
    if (!open) {
      setQuery("");
      setResults([]);
      setError(null);
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const data = await apiGet<SearchResponse>(
          `/api/tracks/search?q=${encodeURIComponent(trimmed)}&limit=10`,
          controller.signal,
        );
        setResults(data.tracks);
        setError(null);
      } catch (searchError) {
        if ((searchError as Error).name !== "AbortError") {
          setError(searchError instanceof Error ? searchError.message : "Búsqueda no disponible");
        }
      } finally {
        setLoading(false);
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-xl"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Buscador global"
            initial={{ y: -12, opacity: 0, scale: 0.99 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -8, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 28 }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-modal ring-1 ring-white/[0.06]"
          >
            <span
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-like/50 via-white/10 to-transparent"
              aria-hidden="true"
            />
            <div className="flex items-center gap-3 border-b border-line px-4 py-3">
              <Search size={16} className="text-muted" aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Busca una canción, artista o álbum…"
                className="flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted/70"
                aria-label="Término de búsqueda"
              />
              {loading ? <Loader2 size={15} className="animate-spin text-muted" aria-hidden="true" /> : null}
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar buscador"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-[52vh] overflow-y-auto p-2">
              {error ? <p className="px-3 py-4 text-xs text-pass">{error}</p> : null}

              {!error && query.trim().length < 2 ? (
                <p className="px-3 py-6 text-center text-xs text-muted">
                  Escribe al menos 2 caracteres.
                </p>
              ) : null}

              {!error && query.trim().length >= 2 && loading && results.length === 0 ? (
                <div role="status" aria-busy="true" className="space-y-1">
                  <span className="sr-only">Buscando…</span>
                  {[0, 1, 2].map((row) => (
                    <div key={row} className="flex items-center gap-3 rounded-xl px-2 py-2">
                      <div className="skeleton h-10 w-10 shrink-0 rounded-md" />
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="skeleton h-3 w-1/2 rounded" />
                        <div className="skeleton h-2.5 w-1/3 rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {!error && query.trim().length >= 2 && !loading && results.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-muted">
                  Nada que coincida con “{query.trim()}”.
                </p>
              ) : null}

              {results.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    openTrack(track);
                  }}
                  className="group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-white/[0.05]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={track.coverUrl}
                    alt={`Portada de ${track.title}`}
                    className="h-10 w-10 shrink-0 rounded-md border border-white/5 object-cover"
                    loading="lazy"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-ink">{track.title}</span>
                    <span className="block truncate text-[11px] text-muted">
                      {track.artist}
                      {track.releaseYear ? ` · ${track.releaseYear}` : ""}
                    </span>
                  </span>
                  {track.ratingCount > 0 ? (
                    <span className="hidden items-center gap-1 text-[11px] text-muted sm:flex">
                      ★ {formatRating(track.averageRating)}
                    </span>
                  ) : null}
                  <ArrowUpRight
                    size={14}
                    className="text-muted transition-colors group-hover:text-like"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
