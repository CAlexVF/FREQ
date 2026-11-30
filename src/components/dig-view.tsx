"use client";

import Link from "next/link";
import { Compass, RefreshCw, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiGet, apiSend } from "@/lib/client-api";
import { SwipeDeck } from "@/components/swipe-deck";
import { ErrorBanner, Pill, SectionHeading, SkeletonDeck, Spinner } from "@/components/ui";
import { useAppUser, useTrackModal } from "@/components/user-context";
import { appendUnique } from "@/lib/utils";
import type { DigResponse, DigTrackDTO, InteractionResponse, TrackDTO } from "@/types/music";

type Verdict = "like" | "pass";

/** Tamaño máximo de la cola: el lote se rellena antes de que se agote. */
const MAX_QUEUE = 24;
/** Se pide una cola nueva cuando quedan pocas tarjetas, sin tocar la de arriba. */
const PREFETCH_AT = 4;

export function DigView() {
  const { invertSwipe } = useAppUser();
  const { track: modalTrack, openTrack } = useTrackModal();
  const [data, setData] = useState<DigResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dataRef = useRef<DigResponse | null>(null);
  // Todo lo entregado en esta sesión: evita que un lote nuevo repita tarjetas
  // o cambie la de arriba sin un veredicto.
  const servedRef = useRef(new Set<string>());
  const inflightRef = useRef(false);

  const commitData = useCallback((next: DigResponse | null) => {
    dataRef.current = next;
    setData(next);
  }, []);

  const commitTracks = useCallback(
    (tracks: DigTrackDTO[]) => {
      const current = dataRef.current;
      if (!current) return;
      commitData({ ...current, tracks });
    },
    [commitData],
  );

  const appendBatch = useCallback(
    (incoming: DigTrackDTO[], meta: DigResponse) => {
      const { queue, added } = appendUnique(
        dataRef.current?.tracks ?? [],
        incoming,
        servedRef.current,
        MAX_QUEUE,
      );
      commitData({
        coldStart: meta.coldStart,
        tracks: queue,
        seedsCount: meta.seedsCount,
        requiredSeeds: meta.requiredSeeds,
        genres: meta.genres,
      });
      return added;
    },
    [commitData],
  );

  const load = useCallback(
    async (silent = false) => {
      // Una cola a la vez: respuestas en paralelo se pisaban entre sí.
      if (inflightRef.current) return;
      inflightRef.current = true;
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const response = await apiGet<DigResponse>("/api/discover/dig");
        let added = appendBatch(response.tracks, response);
        // Sin cola y sin nada nuevo (catálogo pequeño): se permite repetir
        // antes que dejar al usuario con la pantalla vacía.
        if (added === 0 && (dataRef.current?.tracks.length ?? 0) === 0 && servedRef.current.size > 0) {
          servedRef.current.clear();
          added = appendBatch(response.tracks, response);
        }
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "No pudimos cargar Indagar. Prueba otra vez.");
      } finally {
        inflightRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [appendBatch],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const reasons = useMemo(() => {
    const map: Record<string, string> = {};
    for (const track of data?.tracks ?? []) map[track.id] = track.reason;
    return map;
  }, [data]);

  const tracks = data?.tracks ?? [];

  const handleDecision = async (track: TrackDTO, verdict: Verdict) => {
    // Optimista: la tarjeta sale de la cola al instante y la petición no
    // bloquea el siguiente gesto.
    servedRef.current.add(track.id);
    const remaining = (dataRef.current?.tracks ?? []).filter((item) => item.id !== track.id);
    commitTracks(remaining);
    setSaving(true);
    setError(null);
    try {
      await apiSend<InteractionResponse>("/api/interactions", "POST", {
        trackId: track.id,
        swipeAction: verdict === "like" ? "LIKE" : "DISLIKE",
        inLibrary: verdict === "like",
      });
      if (remaining.length <= PREFETCH_AT) void load(true);
    } catch (decisionError) {
      // Al final, no al principio: la tarjeta de arriba no salta sola.
      const current = dataRef.current?.tracks ?? [];
      if (!current.some((item) => item.id === track.id)) {
        commitTracks([...current, track as DigTrackDTO]);
      }
      setError(decisionError instanceof Error ? decisionError.message : "No pudimos guardar tu decisión. Prueba otra vez.");
    } finally {
      setSaving(false);
    }
  };

  const openInModal = (track: TrackDTO) => {
    openTrack(track, () => {
      servedRef.current.add(track.id);
      commitTracks((dataRef.current?.tracks ?? []).filter((item) => item.id !== track.id));
    });
  };

  return (
    <div className="animate-fade-up">
      <SectionHeading
        title="Indagar"
        description="Parecido a lo que te gusta, con algún giro inesperado."
        actions={
          <>
            {data && !data.coldStart ? (
              <Pill tone="like">
                <Sparkles size={11} aria-hidden="true" /> Según {data.seedsCount} canciones tuyas
              </Pill>
            ) : null}
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={loading || refreshing}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-[11px] font-medium text-muted transition-colors hover:text-ink disabled:opacity-50"
            >
              {refreshing ? (
                <Spinner className="h-3.5 w-3.5" />
              ) : (
                <RefreshCw size={12} aria-hidden="true" />
              )}
              Cambiar la lista
            </button>
          </>
        }
      />

      {error ? (
        <div className="mb-5">
          <ErrorBanner message={error} />
        </div>
      ) : null}

      {loading ? (
        <SkeletonDeck withReason />
      ) : data?.coldStart ? (
        <div className="surface-card mx-auto max-w-2xl rounded-2xl p-8 text-center">
          <span className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full border border-line bg-elevated text-like">
            <Sparkles size={20} aria-hidden="true" />
          </span>
          <h3 className="font-display text-3xl text-ink">Todavía no te conocemos</h3>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">
            Guarda o puntúa tres canciones y empezaremos a buscarte cosas parecidas.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/explorar"
              className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-obsidian"
            >
              <Compass size={14} aria-hidden="true" /> Descubrir en Explorar
            </Link>
            <Link
              href="/top"
              className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-xs font-medium text-muted transition-colors hover:text-ink"
            >
              Ver el Top
            </Link>
          </div>
        </div>
      ) : tracks.length === 0 ? (
        <div className="surface-card flex flex-col items-center gap-3 rounded-2xl px-6 py-16 text-center">
          <h3 className="font-display text-2xl text-ink">No queda nada en la lista</h3>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-2 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-obsidian"
          >
            Cambiar la lista
          </button>
        </div>
      ) : (
        <>
          <SwipeDeck
            tracks={tracks}
            invertSwipe={invertSwipe}
            busy={saving}
            paused={Boolean(modalTrack)}
            onDecision={(track, verdict) => void handleDecision(track, verdict)}
            onOpen={openInModal}
            reasons={reasons}
          />
          {data && data.seedsCount < data.requiredSeeds ? (
            <p className="mx-auto mt-6 max-w-md text-center text-[11px] text-muted">
              Llevas {data.seedsCount} de {data.requiredSeeds} canciones guardadas o puntuadas. Con
              unas cuantas más afinamos mejor la lista.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
