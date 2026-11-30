"use client";

import { motion, useMotionValue, useTransform } from "framer-motion";
import { Heart, Play, Star, Volume2, VolumeX, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { TrackDTO } from "@/types/music";
import { useAmbientSource } from "@/components/ambient-stage";
import { cn, formatCount, formatRating } from "@/lib/utils";

type Verdict = "like" | "pass";

interface SwipeDeckProps {
  tracks: TrackDTO[];
  invertSwipe: boolean;
  busy?: boolean;
  /** Silencia el preview mientras hay algo encima (la ficha abierta). */
  paused?: boolean;
  onDecision: (track: TrackDTO, verdict: Verdict) => void;
  onOpen: (track: TrackDTO) => void;
  reasons?: Record<string, string>;
}

interface ExitState {
  id: string;
  direction: 1 | -1;
}

/** Distancia real (px) que hay que arrastrar para que cuente como veredicto. */
const DECISION_THRESHOLD = 100;
/** Duración de la salida volando; se mantiene corta para no frenar el gesto. */
const EXIT_MS = 190;
const EXIT_DISTANCE = 560;
/** Volumen del preview, recordado entre sesiones. */
const VOLUME_KEY = "freq.deck.volume";
const DEFAULT_VOLUME = 0.7;

function readStoredVolume(): number {
  if (typeof window === "undefined") return DEFAULT_VOLUME;
  const stored = window.localStorage.getItem(VOLUME_KEY);
  const parsed = stored === null ? NaN : Number(stored);
  if (!Number.isFinite(parsed)) return DEFAULT_VOLUME;
  return Math.min(1, Math.max(0, parsed));
}

export function SwipeDeck({
  tracks,
  invertSwipe,
  busy = false,
  paused = false,
  onDecision,
  onOpen,
  reasons,
}: SwipeDeckProps) {
  const [exiting, setExiting] = useState<ExitState | null>(null);
  const [volume, setVolume] = useState<number>(() => readStoredVolume());
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);
  // El navegador puede rechazar el autoplay hasta el primer gesto.
  const [blocked, setBlocked] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const visible = tracks.slice(0, 3);

  const commitVerdict = (track: TrackDTO, verdict: Verdict) => {
    if (exiting) return;
    const direction: 1 | -1 =
      verdict === "like" ? (invertSwipe ? -1 : 1) : invertSwipe ? 1 : -1;

    setExiting({ id: track.id, direction });
    // La tarjeta ya salió volando: se notifica al padre y se limpia el estado
    // en el mismo commit, así no vuelve al centro mientras viaja la petición.
    window.setTimeout(() => {
      onDecision(track, verdict);
      setExiting(null);
    }, EXIT_MS);
  };

  const top = tracks[0];
  const topId = top?.id ?? null;
  const topPreviewUrl = top?.previewUrl ?? null;
  const percent = muted ? 0 : Math.round(volume * 100);

  // La luz de fondo sigue el género de la tarjeta que suena.
  useAmbientSource(top?.genres, playing, top?.id);

  /* -------------------------------- Audio -------------------------------- */

  // El preview de la tarjeta de arriba suena solo: deslizar ya es la escucha.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!topId || !topPreviewUrl || paused) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      setPlaying(false);
      return;
    }

    audio.src = topPreviewUrl;
    audio.currentTime = 0;
    void audio
      .play()
      .then(() => {
        setBlocked(false);
      })
      .catch(() => {
        setPlaying(false);
        setBlocked(true);
      });
  }, [topId, topPreviewUrl, paused]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = muted ? 0 : volume;
  }, [muted, volume]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const handlePlay = () => setPlaying(true);
    const handlePause = () => setPlaying(false);
    audio.addEventListener("play", handlePlay);
    audio.addEventListener("pause", handlePause);
    return () => {
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("pause", handlePause);
    };
  }, []);

  useEffect(() => {
    window.localStorage.setItem(VOLUME_KEY, String(volume));
  }, [volume]);

  // Primer gesto sobre el mazo: desbloquea el audio en navegadores estrictos.
  const unlockAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !blocked || paused || !topPreviewUrl) return;
    if (!audio.getAttribute("src")) audio.src = topPreviewUrl;
    void audio
      .play()
      .then(() => setBlocked(false))
      .catch(() => setBlocked(true));
  }, [blocked, paused, topPreviewUrl]);

  return (
    <div className="flex flex-col items-center" onPointerDown={unlockAudio}>
      <audio ref={audioRef} loop preload="auto" aria-hidden="true" className="hidden" />
      <div className="relative w-full max-w-[400px] select-none">
        <div className="relative aspect-[3/4] w-full">
          {visible.length === 0 ? (
            <div className="flex h-full w-full items-center justify-center rounded-[28px] border border-dashed border-line bg-surface p-8 text-center">
              <p className="text-sm text-muted">No quedan canciones por aquí.</p>
            </div>
          ) : null}

          {visible.map((track, index) => {
            const isTop = index === 0;
            const exit = exiting?.id === track.id ? exiting.direction : null;
            return (
                <motion.div
                  key={track.id}
                  className="absolute inset-0"
                  style={{ zIndex: 30 - index }}
                  initial={false}
                  animate={
                    exit
                      ? { x: exit * EXIT_DISTANCE, rotate: exit * 12, opacity: 0 }
                      : {
                          y: index * -10,
                          scale: 1 - index * 0.04,
                          opacity: 1,
                          rotate: 0,
                        }
                  }
                  transition={
                    exit
                      ? { duration: EXIT_MS / 1000, ease: [0.2, 0.9, 0.2, 1] }
                      : { type: "spring", stiffness: 420, damping: 36, mass: 0.8 }
                  }
                >
                  <DeckCard
                    track={track}
                    isTop={isTop}
                    invertSwipe={invertSwipe}
                    disabled={Boolean(exiting)}
                    reason={reasons?.[track.id]}
                    playing={playing && isTop}
                    onDecision={(verdict) => commitVerdict(track, verdict)}
                    onOpen={() => onOpen(track)}
                  />
              </motion.div>
            );
          })}
        </div>
      </div>

      {top ? (
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => commitVerdict(top, "pass")}
            disabled={Boolean(exiting) || busy}
            className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-muted transition-all hover:border-pass/50 hover:text-pass disabled:opacity-40"
          >
            <X size={16} aria-hidden="true" /> Descartar
          </button>
          <button
            type="button"
            onClick={() => onOpen(top)}
            className="inline-flex items-center gap-2 rounded-full border border-rate/30 bg-rate/10 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-rate transition-colors hover:border-rate/60"
          >
            <Star size={16} aria-hidden="true" /> Calificar
          </button>
          <button
            type="button"
            onClick={() => commitVerdict(top, "like")}
            disabled={Boolean(exiting) || busy}
            className="inline-flex items-center gap-2 rounded-full bg-like px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-obsidian shadow-focus transition-all hover:-translate-y-0.5 hover:bg-like/90 disabled:opacity-40"
          >
            <Heart size={16} aria-hidden="true" /> Guardar
          </button>
        </div>
      ) : null}

      {/* Volumen siempre a mano: escuchar es parte del gesto, no de la ficha. */}
      <div className="mt-5 flex w-full max-w-[400px] items-center gap-3 rounded-full border border-line bg-surface px-3 py-2">
        <button
          type="button"
          onClick={() => setMuted((value) => !value)}
          aria-pressed={muted}
          aria-label={muted ? "Activar el sonido" : "Silenciar"}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line bg-elevated text-muted transition-colors hover:text-ink"
        >
          {muted ? (
            <VolumeX size={14} aria-hidden="true" />
          ) : (
            <Volume2 size={14} aria-hidden="true" />
          )}
        </button>

        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={percent}
          onChange={(event) => {
            const next = Number(event.target.value);
            setVolume(next / 100);
            setMuted(next === 0);
          }}
          aria-label="Volumen"
          aria-valuetext={`${percent}%`}
          className="freq-range min-w-0 flex-1"
          style={{ "--progress": `${percent}%` } as CSSProperties}
        />

        <span className="w-9 shrink-0 text-right text-[10px] tabular-nums text-muted">
          {percent}%
        </span>

        {blocked ? (
          <button
            type="button"
            onClick={unlockAudio}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-like/40 bg-like/10 px-2.5 py-1 text-[10px] font-semibold text-like transition-colors hover:border-like/80"
          >
            <Play size={10} aria-hidden="true" /> Sonido
          </button>
        ) : null}
      </div>

      <p className="mt-4 text-center text-[11px] text-muted/80">
        {invertSwipe
          ? "Desliza a la izquierda para guardar y a la derecha para descartar"
          : "Desliza a la derecha para guardar y a la izquierda para descartar"}
      </p>
    </div>
  );
}

function MiniEqualizer() {
  return (
    <span className="flex items-end gap-[2px]" aria-hidden="true">
      {[0, 1, 2].map((bar) => (
        <span
          key={bar}
          className="w-[2px] animate-equalizer rounded-full bg-like"
          style={{ height: 7 + (bar % 2) * 4, animationDelay: `${bar * 130}ms` }}
        />
      ))}
    </span>
  );
}

function DeckCard({
  track,
  isTop,
  invertSwipe,
  disabled,
  reason,
  playing,
  onDecision,
  onOpen,
}: {
  track: TrackDTO;
  isTop: boolean;
  invertSwipe: boolean;
  disabled: boolean;
  reason?: string;
  playing: boolean;
  onDecision: (verdict: Verdict) => void;
  onOpen: () => void;
}) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-260, 0, 260], [-12, 0, 12]);
  const saveOpacity = useTransform(
    x,
    invertSwipe ? [-150, -40] : [40, 150],
    invertSwipe ? [1, 0] : [0, 1],
  );
  const passOpacity = useTransform(
    x,
    invertSwipe ? [40, 150] : [-150, -40],
    invertSwipe ? [0, 1] : [1, 0],
  );
  const draggingRef = useRef(false);

  return (
    <motion.div
      drag={isTop && !disabled ? "x" : false}
      dragConstraints={{ left: 0, right: 0 }}
      // 1 = sin resistencia: la tarjeta sigue al dedo/cursor píxel a píxel.
      dragElastic={1}
      dragMomentum={false}
      dragDirectionLock
      whileDrag={{ scale: 1.015 }}
      onDragStart={() => {
        draggingRef.current = false;
      }}
      onDrag={() => {
        draggingRef.current = true;
      }}
      onDragEnd={() => {
        // El click posterior al gesto se evalúa antes que este timeout.
        window.setTimeout(() => {
          draggingRef.current = false;
        }, 0);
        const dx = x.get();
        if (dx > DECISION_THRESHOLD) onDecision(invertSwipe ? "pass" : "like");
        else if (dx < -DECISION_THRESHOLD) onDecision(invertSwipe ? "like" : "pass");
      }}
      onClick={() => {
        if (!draggingRef.current && isTop) onOpen();
      }}
      style={{ x, rotate }}
      role="group"
      aria-label={`${track.title} de ${track.artist}`}
      className={cn(
        "relative h-full w-full touch-pan-y overflow-hidden rounded-[28px] border border-line bg-surface shadow-card ring-1 ring-inset ring-white/[0.06]",
        isTop ? "cursor-grab active:cursor-grabbing" : "pointer-events-none",
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={track.coverUrl}
        alt={`Portada de ${track.album ?? track.title}`}
        draggable={false}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-black/5" />

      <motion.div
        style={{ opacity: saveOpacity }}
        className="absolute left-5 top-5 rounded-lg border-2 border-like bg-obsidian/70 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-like backdrop-blur-sm"
      >
        Guardar
      </motion.div>
      <motion.div
        style={{ opacity: passOpacity }}
        className="absolute right-5 top-5 rotate-6 rounded-lg border-2 border-pass bg-obsidian/70 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-pass backdrop-blur-sm"
      >
        Descartar
      </motion.div>

      <div className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-ink backdrop-blur-sm">
        <Star size={11} style={{ color: "#F59E0B", fill: "#F59E0B" }} aria-hidden="true" />
        {track.ratingCount > 0 ? (
          <>
            {formatRating(track.averageRating)}
            <span className="text-muted">· {formatCount(track.ratingCount)}</span>
          </>
        ) : (
          <span className="text-muted">Sin votos</span>
        )}
      </div>

      <div className="absolute inset-x-0 bottom-0 space-y-2 p-5">
        {reason ? (
          <span className="inline-flex max-w-full truncate rounded-full border border-like/30 bg-like/10 px-2.5 py-1 text-[10px] font-medium text-like">
            {reason}
          </span>
        ) : null}
        <h3 className="font-display text-2xl leading-tight tracking-tight text-ink">{track.title}</h3>
        <p className="text-sm text-ink/70">{track.artist}</p>
        <p className="text-[11px] text-muted">
          {[track.releaseYear, track.genres[0]].filter(Boolean).join(" · ")}
        </p>
        <span className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-muted/80">
          {playing ? (
            <>
              <MiniEqualizer /> Sonando · toca para ver la ficha
            </>
          ) : (
            <>
              <Play size={11} aria-hidden="true" /> Toca para ver la ficha
            </>
          )}
        </span>
      </div>
    </motion.div>
  );
}
