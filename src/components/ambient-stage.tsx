"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
} from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  ambientSeed,
  resolveAmbientProfile,
  type AmbientProfile,
} from "@/lib/ambient";

interface AmbientReport {
  genres: string[];
  playing: boolean;
  seedKey?: string;
  at: number;
}

interface AmbientContextValue {
  report: (id: string, state: Omit<AmbientReport, "at">) => void;
  clear: (id: string) => void;
}

const AmbientContext = createContext<AmbientContextValue | null>(null);

/**
 * Escenario de luz de fondo: escucha a los reproductores que hay en pantalla
 * (mazo, ficha, top) y se tiñe con el género de lo que está sonando.
 */
export function AmbientStage({ children }: { children: ReactNode }) {
  const [sources, setSources] = useState<Record<string, AmbientReport>>({});
  const [profile, setProfile] = useState<AmbientProfile>(() => resolveAmbientProfile([]));
  const [playing, setPlaying] = useState(false);
  const [seed, setSeed] = useState(0);

  const report = useCallback((id: string, state: Omit<AmbientReport, "at">) => {
    setSources((current) => ({ ...current, [id]: { ...state, at: Date.now() } }));
  }, []);

  const clear = useCallback((id: string) => {
    setSources((current) => {
      if (!(id in current)) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  }, []);

  // Si hay dos reproductores (mazo + ficha), manda el último que sonó.
  const active = useMemo(() => {
    const sounding = Object.values(sources).filter((source) => source.playing);
    if (sounding.length === 0) return null;
    return sounding.reduce((latest, source) => (source.at > latest.at ? source : latest));
  }, [sources]);

  useEffect(() => {
    if (!active) {
      setPlaying(false);
      return;
    }
    setPlaying(true);
    setProfile(resolveAmbientProfile(active.genres));
    setSeed(ambientSeed(active.seedKey ?? active.genres.join("|")));
  }, [active]);

  const contextValue = useMemo<AmbientContextValue>(() => ({ report, clear }), [report, clear]);

  const style = useMemo(
    () =>
      ({
        "--amb-1": profile.colors[0],
        "--amb-2": profile.colors[1],
        "--amb-3": profile.colors[2],
        "--amb-speed": `${profile.speed}s`,
        "--amb-intensity": profile.intensity,
        "--amb-hue": `${(seed % 41) - 20}deg`,
        "--amb-shift": `${((seed % 9) - 4) * 2}%`,
      }) as CSSProperties,
    [profile, seed],
  );

  return (
    <AmbientContext.Provider value={contextValue}>
      <div
        className="ambient"
        data-mood={profile.mood}
        data-playing={playing ? "true" : "false"}
        style={style}
        aria-hidden="true"
      >
        <div className="ambient-sweep" />
        <div className="ambient-glow ambient-glow-1" />
        <div className="ambient-glow ambient-glow-2" />
        <div className="ambient-glow ambient-glow-3" />
        <div className="ambient-rings">
          <span />
          <span />
          <span />
        </div>
      </div>
      {/* El contenido sube sobre la luz: la capa ambiental nunca tapa texto ni controles. */}
      <div className="relative z-10">{children}</div>
    </AmbientContext.Provider>
  );
}

/** Publica lo que suena en un reproductor concreto. */
export function useAmbientSource(
  genres: string[] | undefined,
  playing: boolean,
  seedKey?: string,
) {
  const context = useContext(AmbientContext);
  const id = useId();
  const genreKey = (genres ?? []).join("|");

  useEffect(() => {
    if (!context) return;
    context.report(id, {
      genres: genreKey ? genreKey.split("|") : [],
      playing,
      seedKey,
    });
    return () => context.clear(id);
  }, [context, id, genreKey, playing, seedKey]);
}
