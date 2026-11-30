"use client";

import { AnimatePresence, motion, useMotionValue, useTransform } from "framer-motion";
import {
  Bookmark,
  Disc3,
  Heart,
  Pause,
  Play,
  Star,
  Volume2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { apiSend } from "@/lib/client-api";
import { useAmbientSource } from "@/components/ambient-stage";
import { StarRating } from "@/components/star-rating";
import { cn, formatCount, formatDuration, formatRating } from "@/lib/utils";
import type { InteractionResponse, TrackDTO } from "@/types/music";

type Verdict = "like" | "pass";

interface TrackModalProps {
  track: TrackDTO | null;
  invertSwipe: boolean;
  onClose: () => void;
  onResolved: (result: InteractionResponse) => void;
}

export function TrackModal({ track, invertSwipe, onClose, onResolved }: TrackModalProps) {
  return (
    <AnimatePresence>
      {track ? (
        <TrackModalContent
          key={track.id}
          track={track}
          invertSwipe={invertSwipe}
          onClose={onClose}
          onResolved={onResolved}
        />
      ) : null}
    </AnimatePresence>
  );
}

function Equalizer() {
  return (
    <div className="flex items-end gap-[3px]" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((bar) => (
        <span
          key={bar}
          className="w-[3px] animate-equalizer rounded-full bg-like"
          style={{ height: 16 + (bar % 3) * 7, animationDelay: `${bar * 110}ms` }}
        />
      ))}
    </div>
  );
}

function TrackModalContent({
  track,
  invertSwipe,
  onClose,
  onResolved,
}: {
  track: TrackDTO;
  invertSwipe: boolean;
  onClose: () => void;
  onResolved: (result: InteractionResponse) => void;
}) {
  const [mode, setMode] = useState<"video" | "audio">(track.youtubeVideoId ? "video" : "audio");
  const [playing, setPlaying] = useState(false);
  const [rating, setRating] = useState(track.userInteraction?.rating ?? 0);
  const [average, setAverage] = useState<number | null>(track.averageRating);
  const [votes, setVotes] = useState(track.ratingCount);
  const [saved, setSaved] = useState(track.userInteraction?.inLibrary ?? false);
  const [saving, setSaving] = useState<Verdict | "rating" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [ratingOpen, setRatingOpen] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ratingRef = useRef<HTMLDivElement | null>(null);

  // La ficha también alimenta la luz ambiental mientras suena.
  useAmbientSource(track.genres, playing, track.id);

  const x = useMotionValue(0);
  const rotate = useTransform(x, [-280, 280], [-9, 9]);
  const saveOpacity = useTransform(
    x,
    invertSwipe ? [-180, -60] : [60, 180],
    invertSwipe ? [1, 0] : [0, 1],
  );
  const passOpacity = useTransform(
    x,
    invertSwipe ? [60, 180] : [-180, -60],
    invertSwipe ? [0, 1] : [1, 0],
  );

  /* ------------------------------ Ciclo de vida ----------------------------- */

  useEffect(() => {
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handlePlay = () => setPlaying(true);
    const handlePause = () => setPlaying(false);
    const handleTime = () => setCurrentTime(audio.currentTime);
    const handleMeta = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const handleEnded = () => {
      setPlaying(false);
      setCurrentTime(0);
    };
    const handleError = () => setPlaying(false);

    audio.addEventListener("play", handlePlay);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("timeupdate", handleTime);
    audio.addEventListener("loadedmetadata", handleMeta);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("error", handleError);

    return () => {
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("timeupdate", handleTime);
      audio.removeEventListener("loadedmetadata", handleMeta);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("error", handleError);
    };
  }, []);

  useEffect(() => {
    if (mode === "video") audioRef.current?.pause();
  }, [mode]);

  const stopPlayback = useCallback(() => {
    audioRef.current?.pause();
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "command", func: "pauseVideo", args: [] }),
      "*",
    );
    setPlaying(false);
  }, []);

  const togglePlay = useCallback(() => {
    if (mode === "video") {
      if (!track.youtubeVideoId) {
        setMode("audio");
        return;
      }
      const frame = iframeRef.current;
      if (!frame?.contentWindow) return;
      frame.contentWindow.postMessage(
        JSON.stringify({
          event: "command",
          func: playing ? "pauseVideo" : "playVideo",
          args: [],
        }),
        "*",
      );
      setPlaying((previous) => !previous);
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;
    if (!track.previewUrl) {
      setError("Esta canción no tiene un avance de audio.");
      return;
    }
    if (audio.paused) {
      void audio.play().catch(() => setError("No pudimos reproducir el avance. Prueba otra vez."));
    } else {
      audio.pause();
    }
  }, [mode, playing, track.previewUrl, track.youtubeVideoId]);

  /* -------------------------------- Acciones ------------------------------- */

  const decide = useCallback(
    async (verdict: Verdict) => {
      if (saving) return;
      setSaving(verdict);
      setError(null);
      try {
        const result = await apiSend<InteractionResponse>("/api/interactions", "POST", {
          trackId: track.id,
          swipeAction: verdict === "like" ? "LIKE" : "DISLIKE",
          inLibrary: verdict === "like",
          ...(verdict === "like" && rating > 0 ? { rating } : {}),
        });
        setAverage(result.averageRating);
        setVotes(result.ratingCount);
        onResolved(result);
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : "No pudimos guardar el cambio.");
        setSaving(null);
      }
    },
    [onResolved, rating, saving, track.id],
  );

  const saveRating = useCallback(
    async (value: number | null) => {
      setRating(value ?? 0);
      setSaving("rating");
      setError(null);
      try {
        const result = await apiSend<InteractionResponse>("/api/interactions", "POST", {
          trackId: track.id,
          rating: value,
          inLibrary: true,
        });
        setAverage(result.averageRating);
        setVotes(result.ratingCount);
        setSaved(true);
        setNotice(
          value === null
            ? "Nota eliminada"
            : "Nota guardada",
        );
        window.setTimeout(() => setNotice(null), 2600);
      } catch (submitError) {
        setError(
          submitError instanceof Error ? submitError.message : "No pudimos guardar tu nota.",
        );
      } finally {
        setSaving(null);
      }
    },
    [track.id],
  );

  const openRating = useCallback(() => {
    setRatingOpen(true);
    ratingRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);

  /* ---------------------------- Teclado y atajos --------------------------- */

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable === true;

      if (event.key === "Escape") {
        event.preventDefault();
        stopPlayback();
        onClose();
        return;
      }
      if (typing) return;

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        void decide(invertSwipe ? "like" : "pass");
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        void decide(invertSwipe ? "pass" : "like");
      } else if (event.code === "Space") {
        event.preventDefault();
        togglePlay();
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [decide, invertSwipe, onClose, stopPlayback, togglePlay]);

  const closeAll = () => {
    stopPlayback();
    onClose();
  };

  const stopDrag = (event: ReactPointerEvent) => event.stopPropagation();
  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const videoSrc = track.youtubeVideoId
    ? `https://www.youtube.com/embed/${track.youtubeVideoId}?enablejsapi=1&rel=0&modestbranding=1&playsinline=1`
    : null;

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-xl"
        onClick={closeAll}
        aria-hidden="true"
      />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={`${track.title} — ${track.artist}`}
        drag="x"
        dragDirectionLock
        dragElastic={0.9}
        dragMomentum={false}
        dragConstraints={{ left: 0, right: 0 }}
        onDragEnd={() => {
          const dx = x.get();
          if (dx > 120) void decide(invertSwipe ? "pass" : "like");
          else if (dx < -120) void decide(invertSwipe ? "like" : "pass");
        }}
        style={{ x, rotate }}
        initial={{ y: 40, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 30, opacity: 0, scale: 0.98 }}
        transition={{ type: "spring", stiffness: 380, damping: 32, mass: 0.9 }}
        className="relative z-10 max-h-[94vh] w-full max-w-5xl touch-pan-y overflow-y-auto rounded-t-3xl border border-line bg-surface shadow-modal hide-scrollbar sm:rounded-3xl"
      >
        {/* Etiquetas dinámicas del arrastre */}
        <motion.div
          style={{ opacity: saveOpacity }}
          className="pointer-events-none absolute left-4 top-4 z-20 -rotate-6 rounded-lg border-2 border-like bg-obsidian/80 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-like backdrop-blur-sm"
        >
          Guardar en biblioteca
        </motion.div>
        <motion.div
          style={{ opacity: passOpacity }}
          className="pointer-events-none absolute right-4 top-4 z-20 rotate-6 rounded-lg border-2 border-pass bg-obsidian/80 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-pass backdrop-blur-sm"
        >
          Descartar
        </motion.div>

        <button
          type="button"
          onClick={closeAll}
          aria-label="Cerrar reproductor"
          className="absolute right-3 top-3 z-30 inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-obsidian/80 text-muted backdrop-blur-sm transition-colors hover:text-ink"
        >
          <X size={16} aria-hidden="true" />
        </button>

        <div className="grid gap-0 md:grid-cols-[1.12fr_1fr]">
          {/* ------------------------------ Media ------------------------------ */}
          <div className="relative border-b border-line bg-black/40 p-4 sm:p-5 md:border-b-0 md:border-r">
            <div className="relative overflow-hidden rounded-2xl border border-line bg-obsidian">
              {mode === "video" && videoSrc ? (
                <div className="aspect-video w-full">
                  <iframe
                    ref={iframeRef}
                    src={videoSrc}
                    title={`Videoclip oficial de ${track.title} — ${track.artist}`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    className="h-full w-full"
                  />
                </div>
              ) : (
                <div className="relative aspect-square w-full overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={track.coverUrl}
                    alt={`Portada de ${track.album ?? track.title}`}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                  <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-full border border-line bg-obsidian/70 px-3 py-1.5 text-[11px] text-muted backdrop-blur-sm">
                    {playing ? <Equalizer /> : <Volume2 size={13} aria-hidden="true" />}
                    <span>{playing ? "Sonando" : "Avance de 30 s"}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-full border border-line bg-elevated p-1">
                <button
                  type="button"
                  onClick={() => setMode("video")}
                  aria-pressed={mode === "video"}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors",
                    mode === "video" ? "bg-ink text-obsidian" : "text-muted hover:text-ink",
                  )}
                >
                  <Play size={12} aria-hidden="true" /> Video
                </button>
                <button
                  type="button"
                  onClick={() => setMode("audio")}
                  aria-pressed={mode === "audio"}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors",
                    mode === "audio" ? "bg-ink text-obsidian" : "text-muted hover:text-ink",
                  )}
                >
                  <Disc3 size={12} aria-hidden="true" /> Audio
                </button>
              </div>

              <button
                type="button"
                onClick={togglePlay}
                className="inline-flex items-center gap-2 rounded-full border border-line bg-elevated px-3.5 py-1.5 text-[11px] font-medium text-ink transition-colors hover:border-white/25"
              >
                {playing ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
                {playing ? "Pausar" : "Reproducir"}
              </button>
            </div>

            {/* Reproductor HTML5 con progreso (modo Audio) */}
            <div
              className="mt-3 rounded-xl border border-line bg-elevated p-3"
              onPointerDown={stopDrag}
            >
              <audio ref={audioRef} src={track.previewUrl ?? undefined} preload="none" className="hidden" />
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={playing ? "Pausar" : "Reproducir"}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-like text-obsidian transition-transform hover:scale-105"
                >
                  {playing ? (
                    <Pause size={15} style={{ fill: "#09090B" }} aria-hidden="true" />
                  ) : (
                    <Play size={15} style={{ fill: "#09090B" }} aria-hidden="true" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <input
                    type="range"
                    className="freq-range w-full"
                    min={0}
                    max={duration > 0 ? duration : 30}
                    step={0.1}
                    value={currentTime}
                    aria-label="Progreso de la canción"
                    onChange={(event) => {
                      const next = Number(event.target.value);
                      setCurrentTime(next);
                      if (audioRef.current) audioRef.current.currentTime = next;
                    }}
                    style={{ "--progress": `${progress}%` } as CSSProperties}
                  />
                  <div className="mt-1.5 flex justify-between text-[10px] tabular-nums text-muted">
                    <span>{formatDuration(currentTime)}</span>
                    <span>{formatDuration(duration)}</span>
                  </div>
                </div>
              </div>
              {!track.previewUrl ? (
                <p className="mt-2 text-[11px] text-muted">
                  No hay avance de audio. Prueba con el vídeo.
                </p>
              ) : null}
            </div>

            <p className="mt-3 hidden text-[11px] leading-relaxed text-muted/80 sm:block">
              <kbd className="rounded border border-line px-1">Space</kbd> play ·{" "}
              <kbd className="rounded border border-line px-1">←</kbd>{" "}
              <kbd className="rounded border border-line px-1">→</kbd> veredicto ·{" "}
              <kbd className="rounded border border-line px-1">Esc</kbd> cerrar.
            </p>
          </div>

          {/* ---------------------------- Ficha técnica ------------------------ */}
          <div className="flex flex-col gap-5 p-5 sm:p-6">
            <div>
              <h2 className="font-display text-3xl leading-tight text-ink sm:text-4xl">
                {track.title}
              </h2>
              <p className="mt-1 text-base text-muted">{track.artist}</p>
              <p className="mt-2 text-xs text-muted/80">
                {[track.album, track.releaseYear].filter(Boolean).join(" · ") || "Single"}
              </p>
            </div>

            {track.genres.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {track.genres.slice(0, 5).map((genre) => (
                  <Link
                    key={genre}
                    href={`/top?genre=${encodeURIComponent(genre)}`}
                    onClick={closeAll}
                    className="rounded-full border border-line bg-white/[0.03] px-2.5 py-1 text-[11px] text-muted transition-colors hover:border-like/40 hover:text-like"
                  >
                    {genre}
                  </Link>
                ))}
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-4 rounded-xl border border-line bg-elevated px-4 py-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-muted">Comunidad</p>
                <div className="mt-1 flex items-baseline gap-2">
                  {votes > 0 ? (
                    <>
                      <span className="font-display text-2xl text-ink">{formatRating(average)}</span>
                      <Star size={14} style={{ color: "#F59E0B", fill: "#F59E0B" }} aria-hidden="true" />
                      <span className="text-[11px] text-muted">
                        {formatCount(votes)} {votes === 1 ? "voto" : "votos"}
                      </span>
                    </>
                  ) : (
                    <span className="text-sm text-muted">Todavía sin votos</span>
                  )}
                </div>
              </div>
              <StarRating value={average ?? 0} readOnly size={16} label="Media de la comunidad" />
            </div>

            <div
              ref={ratingRef}
              className="rounded-xl border border-line bg-elevated px-4 py-3"
              onPointerDown={stopDrag}
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-muted">Tu calificación</p>
                  <p className="mt-1 text-sm text-ink">
                    {rating > 0 ? `${rating.toFixed(1)} / 5.0` : "Sin calificar"}
                  </p>
                </div>
                {saved ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-like/30 bg-like/10 px-2.5 py-1 text-[10px] font-medium text-like">
                    <Bookmark size={11} aria-hidden="true" /> En biblioteca
                  </span>
                ) : null}
              </div>

              <div className="mt-3 flex items-center gap-3">
                <StarRating
                  value={rating}
                  onChange={(value) => void saveRating(value)}
                  size={24}
                  label="Calificar de 0.5 a 5 estrellas"
                />
                {rating > 0 ? (
                  <button
                    type="button"
                    onClick={() => void saveRating(null)}
                    className="text-[11px] text-muted underline-offset-2 hover:text-ink hover:underline"
                  >
                    Reiniciar
                  </button>
                ) : null}
              </div>

              {ratingOpen ? (
                <p className="mt-2 text-[11px] text-muted">
                  Ponerle nota también la guarda en tu biblioteca.
                </p>
              ) : null}
            </div>

            {error ? (
              <p role="alert" className="rounded-lg border border-pass/30 bg-pass/10 px-3 py-2 text-xs text-pass">
                {error}
              </p>
            ) : null}

            {notice ? (
              <p className="rounded-lg border border-like/30 bg-like/10 px-3 py-2 text-xs text-like">
                {notice}
              </p>
            ) : null}

            <div className="mt-auto grid grid-cols-3 gap-2" onPointerDown={stopDrag}>
              <button
                type="button"
                onClick={() => void decide("pass")}
                disabled={saving !== null}
                className="inline-flex flex-col items-center justify-center gap-1 rounded-xl border border-line bg-elevated px-2 py-3 text-[11px] font-medium text-muted transition-colors hover:border-pass/50 hover:text-pass disabled:opacity-50"
              >
                <X size={18} aria-hidden="true" />
                Descartar
              </button>
              <button
                type="button"
                onClick={openRating}
                className="inline-flex flex-col items-center justify-center gap-1 rounded-xl border border-rate/30 bg-rate/10 px-2 py-3 text-[11px] font-medium text-rate transition-colors hover:border-rate/60"
              >
                <Star size={18} aria-hidden="true" />
                Calificar
              </button>
              <button
                type="button"
                onClick={() => void decide("like")}
                disabled={saving !== null}
                className="inline-flex flex-col items-center justify-center gap-1 rounded-xl border border-like/40 bg-like/15 px-2 py-3 text-[11px] font-medium text-like transition-colors hover:border-like/80 disabled:opacity-50"
              >
                <Heart size={18} aria-hidden="true" />
                Guardar
              </button>
            </div>

            <p className="text-[11px] text-muted/70">
              {invertSwipe
                ? "Con el deslizamiento invertido: a la izquierda guardas y a la derecha descartas."
                : "Desliza a la derecha para guardarla y a la izquierda para descartarla."}
            </p>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
