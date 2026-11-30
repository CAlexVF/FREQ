"use client";

import Link from "next/link";
import {
  BookOpen,
  Compass,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAmbientSource } from "@/components/ambient-stage";
import { cn, formatCount, formatRating } from "@/lib/utils";
import type { LobbyTrackDTO, TrackTriviaDTO } from "@/types/music";

/** Cada cuánto rota el dato curioso de la pista en curso. */
const FACT_MS = 7000;

function daysSince(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

/** Datos que ya tenemos en la base: nada inventado ni llamadas extra. */
function factsFor(track: LobbyTrackDTO): string[] {
  const facts: string[] = [];

  if (track.releaseYear) {
    const age = new Date().getFullYear() - track.releaseYear;
    facts.push(age > 0 ? `${track.releaseYear} · hace ${age} años` : `Publicada en ${track.releaseYear}`);
  }

  if (track.userInteraction?.rating) {
    facts.push(`Tu nota: ${formatRating(track.userInteraction.rating)} de 5`);
  }

  if (track.averageRating !== null && track.ratingCount > 0) {
    facts.push(
      `La comunidad la puntúa ${formatRating(track.averageRating)} con ${formatCount(track.ratingCount)} ${
        track.ratingCount === 1 ? "voto" : "votos"
      }`,
    );
  }

  const days = daysSince(track.savedAt);
  facts.push(
    days <= 0 ? "La guardaste hoy" : days === 1 ? "La guardaste ayer" : `En tu biblioteca desde hace ${days} días`,
  );

  if (track.album) facts.push(`Del álbum ${track.album}`);
  if (track.genres.length > 0) facts.push(`Géneros: ${track.genres.slice(0, 3).join(" · ")}`);

  return facts;
}

export function Lobby({
  tracks,
  libraryCount,
  signedIn,
}: {
  tracks: LobbyTrackDTO[];
  libraryCount: number;
  signedIn: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [factIndex, setFactIndex] = useState(0);
  const [trivia, setTrivia] = useState<TrackTriviaDTO | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const triviaCache = useRef(new Map<string, TrackTriviaDTO>());

  const current = tracks[index] ?? null;
  const facts = useMemo(() => (current ? factsFor(current) : []), [current]);

  const next = useCallback(() => {
    setIndex((value) => (tracks.length > 0 ? (value + 1) % tracks.length : 0));
  }, [tracks.length]);

  const prev = useCallback(() => {
    setIndex((value) => (tracks.length > 0 ? (value - 1 + tracks.length) % tracks.length : 0));
  }, [tracks.length]);

  const playCurrent = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !current?.previewUrl) return;
    void audio
      .play()
      .then(() => {
        setBlocked(false);
      })
      .catch(() => {
        setBlocked(true);
      });
  }, [current]);

  // El lobby no espera un gesto para intentar sonar; si el navegador lo
  // bloquea, queda el botón "Activar sonido".
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !current?.previewUrl) return;
    audio.src = current.previewUrl;
    audio.currentTime = 0;
    setProgress(0);
    setFactIndex(0);
    void audio
      .play()
      .then(() => {
        setBlocked(false);
      })
      .catch(() => setBlocked(true));
  }, [current]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.muted = muted;
  }, [muted]);

  useEffect(() => {
    if (facts.length < 2) return;
    const timer = window.setInterval(() => setFactIndex((value) => value + 1), FACT_MS);
    return () => window.clearInterval(timer);
  }, [facts.length, current?.id]);

  // Dato externo (Wikipedia): se pide una vez por pista y se recuerda.
  useEffect(() => {
    if (!current) {
      setTrivia(null);
      return;
    }

    const cached = triviaCache.current.get(current.id);
    if (cached) {
      setTrivia(cached);
      return;
    }

    setTrivia(null);
    const controller = new AbortController();
    fetch(`/api/trivia?trackId=${encodeURIComponent(current.id)}`, {
      signal: controller.signal,
    })
      .then((response) => (response.ok ? (response.json() as Promise<TrackTriviaDTO>) : null))
      .then((data) => {
        if (!data) return;
        triviaCache.current.set(current.id, data);
        if (data.fact) setTrivia(data);
      })
      .catch(() => {
        // Sin dato externo el lobby sigue: los datos internos bastan.
      });

    return () => controller.abort();
  }, [current]);

  // La luz ambiental global se tiñe con lo que suena en el lobby.
  useAmbientSource(current?.genres, playing, current?.id);

  const upcoming = tracks.slice(index + 1, index + 4);
  const fact = facts.length > 0 ? facts[factIndex % facts.length] : "";

  return (
    <div className="relative isolate">
      <audio
        ref={audioRef}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={next}
        onTimeUpdate={(event) => {
          const audio = event.currentTarget;
          setProgress(audio.duration > 0 ? (audio.currentTime / audio.duration) * 100 : 0);
        }}
        aria-hidden="true"
        className="hidden"
      />

      {/* Fondo tipo video: dos placas que se funden con paneo lento y grano. */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div className="lobby-plate lobby-plate-1" />
        <div className="lobby-plate lobby-plate-2" />
        <div className="absolute inset-0 bg-gradient-to-b from-obsidian/75 via-obsidian/85 to-obsidian" />
        <div className="grain absolute inset-0 opacity-[0.35]" />
      </div>

      <div className="relative z-10 -mt-10 flex min-h-[calc(100vh-6rem)] flex-col justify-center py-10">
        <div className="animate-fade-up">
          <p className="text-[11px] uppercase tracking-[0.32em] text-muted">Tu música, de fondo</p>
          <h1 className="mt-2 font-display text-4xl leading-none tracking-tight text-ink sm:text-6xl">
            Lobby<span className="text-like drop-shadow-[0_0_14px_rgba(16,185,129,0.5)]">.</span>
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
            Aquí suena lo que has guardado, una canción detrás de otra. Mientras las escuchas,
            te contamos algo de cada una.
          </p>
        </div>

        {!signedIn ? (
          <div className="mt-8 max-w-xl">
            <p className="text-sm text-muted">
              Entra para escuchar tu música aquí, sin hacer nada más.
            </p>
            <div className="mt-4 flex items-center gap-3">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-full bg-like px-4 py-2 text-xs font-semibold text-obsidian shadow-focus transition-transform hover:-translate-y-0.5"
              >
                Entrar
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-xs font-medium text-ink transition-colors hover:border-white/25"
              >
                Crear cuenta
              </Link>
            </div>
          </div>
        ) : !current ? (
          <div className="mt-8 surface-card max-w-xl rounded-3xl p-6">
            <h2 className="font-display text-2xl text-ink">Tu biblioteca está vacía</h2>
            <p className="mt-2 text-sm text-muted">
              Guarda una canción en Explorar y la verás sonar aquí, con su ficha y sus datos.
            </p>
            <Link
              href="/explorar"
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-like px-4 py-2 text-xs font-semibold text-obsidian shadow-focus transition-transform hover:-translate-y-0.5"
            >
              <Compass size={14} aria-hidden="true" /> Ir a Explorar
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
            {/* Ficha de lo que suena */}
            <div className="surface-card animate-fade-in rounded-3xl p-5 sm:p-6">
              <div className="flex gap-4 sm:gap-5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={current.coverUrl}
                  alt={`Portada de ${current.album ?? current.title}`}
                  className="h-28 w-28 shrink-0 rounded-2xl border border-line bg-elevated object-cover shadow-card sm:h-36 sm:w-36"
                />

                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-muted">
                    <span className="inline-flex h-1.5 w-1.5 rounded-full bg-like shadow-[0_0_8px_rgba(16,185,129,0.9)]" />
                    Ahora suena
                    <span className="text-muted/60">
                      {index + 1}/{tracks.length}
                    </span>
                  </p>
                  <h2 className="mt-2 line-clamp-2 font-display text-2xl leading-tight tracking-tight text-ink sm:text-3xl">
                    {current.title}
                  </h2>
                  <p className="truncate text-sm text-ink/70">{current.artist}</p>
                  <p className="mt-1 truncate text-[11px] text-muted">
                    {[current.album, current.releaseYear, current.genres[0]].filter(Boolean).join(" · ")}
                  </p>

                  <div className="mt-4 flex items-center gap-2">
                    <Link
                      href="/explorar"
                      className="rounded-full border border-line bg-elevated px-3 py-1.5 text-[11px] font-medium text-muted transition-colors hover:border-like/40 hover:text-like"
                    >
                      Explorar
                    </Link>
                    <span className="text-[11px] text-muted/70">
                      {libraryCount} {libraryCount === 1 ? "canción guardada" : "canciones guardadas"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Dato curioso rotativo */}
              <div className="mt-5 min-h-[70px] rounded-2xl border border-line bg-elevated/70 px-4 py-3">
                <p className="text-[10px] uppercase tracking-[0.22em] text-like">Dato</p>
                <p key={`${current.id}-${factIndex}`} className="animate-fade-in mt-1 text-sm text-ink/90">
                  {fact}
                </p>
                <div className="mt-2 flex gap-1" aria-hidden="true">
                  {facts.map((_, position) => (
                    <span
                      key={position}
                      className={cn(
                        "h-0.5 flex-1 rounded-full transition-colors",
                        position === factIndex % facts.length ? "bg-like/80" : "bg-white/[0.14]",
                      )}
                    />
                  ))}
                </div>
              </div>

              {trivia?.fact ? (
                <div className="mt-3 rounded-2xl border border-line/60 bg-obsidian/35 px-4 py-3">
                  <p className="flex items-center gap-2 text-[11px] font-medium text-like">
                    <BookOpen size={12} aria-hidden="true" />
                    Sabías que…
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink/90">{trivia.fact}</p>
                  {trivia.source ? (
                    <p className="mt-2">
                      <a
                        href={trivia.source.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-muted underline-offset-2 hover:text-like hover:underline"
                      >
                        {trivia.about && trivia.about !== "La canción"
                          ? `leer sobre ${trivia.about}`
                          : "leer el artículo"}
                      </a>
                    </p>
                  ) : null}
                </div>
              ) : null}

              {/* Controles */}
              <div className="mt-5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={prev}
                  aria-label="Canción anterior"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line text-muted transition-colors hover:border-white/25 hover:text-ink"
                >
                  <SkipBack size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => (playing ? audioRef.current?.pause() : playCurrent())}
                  aria-label={playing ? "Pausar" : "Reproducir"}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-like text-obsidian shadow-focus transition-transform hover:scale-105"
                >
                  {playing ? (
                    <Pause size={17} style={{ fill: "#09090B" }} aria-hidden="true" />
                  ) : (
                    <Play size={17} style={{ fill: "#09090B" }} aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={next}
                  aria-label="Canción siguiente"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line text-muted transition-colors hover:border-white/25 hover:text-ink"
                >
                  <SkipForward size={15} aria-hidden="true" />
                </button>

                <div className="ml-1 h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-line">
                  <div
                    className="h-full rounded-full bg-like transition-[width] duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setMuted((value) => !value)}
                  aria-pressed={muted}
                  aria-label={muted ? "Activar sonido" : "Silenciar"}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line text-muted transition-colors hover:border-white/25 hover:text-ink"
                >
                  {muted ? <VolumeX size={15} aria-hidden="true" /> : <Volume2 size={15} aria-hidden="true" />}
                </button>
              </div>

              {blocked ? (
                <button
                  type="button"
                  onClick={playCurrent}
                  className="mt-3 inline-flex items-center gap-2 rounded-full border border-like/40 bg-like/10 px-3 py-1.5 text-[11px] font-semibold text-like transition-colors hover:border-like/80"
                >
                  <Play size={12} aria-hidden="true" /> Activar sonido
                </button>
              ) : null}
            </div>

            {/* Cola de la biblioteca */}
            <aside className="surface-card rounded-3xl p-5">
              <p className="text-[10px] uppercase tracking-[0.22em] text-muted">A continuación</p>
              {upcoming.length > 0 ? (
                <ul className="mt-3 space-y-1">
                  {upcoming.map((track, offset) => (
                    <li key={track.id}>
                      <button
                        type="button"
                        onClick={() => setIndex((index + 1 + offset) % tracks.length)}
                        className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-white/[0.04]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={track.coverUrl}
                          alt=""
                          loading="lazy"
                          className="h-10 w-10 shrink-0 rounded-lg border border-line object-cover"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium text-ink">{track.title}</span>
                          <span className="block truncate text-[11px] text-muted">{track.artist}</span>
                        </span>
                        <span className="font-display text-sm text-muted/50">{offset + 1}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-muted">Es la última. Cuando acabe, volverá a empezar por la primera.</p>
              )}

              <p className="mt-4 border-t border-line pt-4 text-[11px] leading-relaxed text-muted/80">
                Suena primero lo último que guardaste. Cada canción dura 30 segundos, que es el
                avance que ofrecen los servicios de música.
              </p>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
