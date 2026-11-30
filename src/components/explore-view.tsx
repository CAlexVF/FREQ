"use client";

import { LayoutGrid, Layers, RefreshCw, Shuffle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet, apiSend } from "@/lib/client-api";
import { SwipeDeck } from "@/components/swipe-deck";
import { TrackCard } from "@/components/track-card";
import { ErrorBanner, SectionHeading, SkeletonCard, SkeletonDeck, Spinner } from "@/components/ui";
import { useAppUser, useTrackModal } from "@/components/user-context";
import { appendUnique, cn } from "@/lib/utils";
import type { ExploreResponse, InteractionResponse, TrackDTO } from "@/types/music";

type DeckView = "deck" | "grid";
type Verdict = "like" | "pass";

/** Tamaño máximo de la cola: el lote se rellena antes de que se agote. */
const MAX_QUEUE = 24;
/** Se pide un lote nuevo cuando quedan pocas tarjetas, sin tocar la de arriba. */
const PREFETCH_AT = 4;

export function ExploreView() {
  const { invertSwipe } = useAppUser();
  const { track: modalTrack, openTrack } = useTrackModal();
  const [tracks, setTracks] = useState<TrackDTO[]>([]);
  const [view, setView] = useState<DeckView>("deck");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // La cola vive también en un ref para leerla siempre actualizada sin
  // depender de re-renders (veredictos y lotes se encadenan muy rápido).
  const queueRef = useRef<TrackDTO[]>([]);
  // Todo lo que ya se entregó en esta sesión: ni los lotes nuevos ni un
  // guardado fallido pueden devolver una tarjeta que ya salió.
  const servedRef = useRef(new Set<string>());
  const inflightRef = useRef(false);

  const commitQueue = useCallback((next: TrackDTO[]) => {
    queueRef.current = next;
    setTracks(next);
  }, []);

  const appendBatch = useCallback(
    (incoming: TrackDTO[]) => {
      const { queue, added } = appendUnique(queueRef.current, incoming, servedRef.current, MAX_QUEUE);
      if (added > 0) commitQueue(queue);
      return added;
    },
    [commitQueue],
  );

  const load = useCallback(
    async (silent = false) => {
      // Un lote a la vez: dos respuestas en paralelo se pisaban entre sí.
      if (inflightRef.current) return;
      inflightRef.current = true;
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const data = await apiGet<ExploreResponse>("/api/discover/explore");
        let added = appendBatch(data.tracks);
        // Sin cola y sin nada nuevo (catálogo pequeño): se permite repetir
        // antes que dejar al usuario con la pantalla vacía.
        if (added === 0 && queueRef.current.length === 0 && servedRef.current.size > 0) {
          servedRef.current.clear();
          added = appendBatch(data.tracks);
        }
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "No pudimos cargar Explorar. Prueba otra vez.");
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

  const handleDecision = async (track: TrackDTO, verdict: Verdict) => {
    // Optimista: la tarjeta ya salió volando, así que abandona la cola al
    // instante y la petición viaja en segundo plano sin frenar el siguiente swipe.
    servedRef.current.add(track.id);
    const remaining = queueRef.current.filter((item) => item.id !== track.id);
    commitQueue(remaining);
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
      if (!queueRef.current.some((item) => item.id === track.id)) {
        commitQueue([...queueRef.current, track]);
      }
      setError(decisionError instanceof Error ? decisionError.message : "No pudimos guardar tu decisión. Prueba otra vez.");
    } finally {
      setSaving(false);
    }
  };

  const openInModal = (track: TrackDTO) => {
    openTrack(track, () => {
      servedRef.current.add(track.id);
      commitQueue(queueRef.current.filter((item) => item.id !== track.id));
    });
  };

  return (
    <div className="animate-fade-up">
      <SectionHeading
        title="Explorar"
        description="Canciones al azar, sin recomendaciones de por medio."
        actions={
          <>
            <div className="inline-flex rounded-full border border-line bg-surface p-1">
              <button
                type="button"
                onClick={() => setView("deck")}
                aria-pressed={view === "deck"}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors",
                  view === "deck" ? "bg-ink text-obsidian" : "text-muted hover:text-ink",
                )}
              >
                <Layers size={12} aria-hidden="true" /> Una a una
              </button>
              <button
                type="button"
                onClick={() => setView("grid")}
                aria-pressed={view === "grid"}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors",
                  view === "grid" ? "bg-ink text-obsidian" : "text-muted hover:text-ink",
                )}
              >
                <LayoutGrid size={12} aria-hidden="true" /> Todas
              </button>
            </div>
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
              Otras canciones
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
        view === "deck" ? (
          <SkeletonDeck />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <SkeletonCard key={index} />
            ))}
          </div>
        )
      ) : tracks.length === 0 ? (
        <div className="surface-card flex flex-col items-center gap-3 rounded-2xl px-6 py-16 text-center">
          <Shuffle size={22} className="text-muted" aria-hidden="true" />
          <h3 className="font-display text-2xl text-ink">No quedan más por aquí</h3>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-2 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-obsidian"
          >
            Ver otras canciones
          </button>
        </div>
      ) : view === "deck" ? (
        <SwipeDeck
          tracks={tracks}
          invertSwipe={invertSwipe}
          busy={saving}
          paused={Boolean(modalTrack)}
          onDecision={(track, verdict) => void handleDecision(track, verdict)}
          onOpen={openInModal}
        />
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
          {tracks.map((track) => (
            <TrackCard key={track.id} track={track} onOpen={openInModal} />
          ))}
        </div>
      )}
    </div>
  );
}
