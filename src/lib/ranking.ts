import { round } from "@/lib/utils";
import type { RankingPeriod } from "@/types/music";

/** Mínimo de votos de confianza (m) usado en la media bayesiana. */
export const MIN_VOTES_CONFIDENCE = 3;

/** Media global de reserva si todavía no hay votos en la plataforma. */
export const DEFAULT_GLOBAL_AVERAGE = 3.5;

export const RANKING_PERIODS: Array<{ value: RankingPeriod; label: string; hint: string }> = [
  { value: "day", label: "Hoy", hint: "Últimas 24 horas" },
  { value: "month", label: "Este mes", hint: "Últimos 30 días" },
  { value: "year", label: "Este año", hint: "Últimos 365 días" },
  { value: "all", label: "Siempre", hint: "Todos los votos" },
];

/**
 * Media ponderada bayesiana:
 *   score = (v / (v + m)) * R + (m / (v + m)) * C
 *
 * - R: promedio de la pista
 * - v: número de votos
 * - m: mínimo de votos de confianza
 * - C: promedio global de la plataforma
 *
 * Evita que un único voto de 5.0 lidere el ranking por delante de pistas
 * con muchos votos altos.
 */
export function bayesianScore({
  average,
  votes,
  globalAverage,
  minVotes = MIN_VOTES_CONFIDENCE,
}: {
  average: number;
  votes: number;
  globalAverage: number;
  minVotes?: number;
}): number {
  if (votes <= 0) return round(globalAverage, 4);
  const weight = votes / (votes + minVotes);
  const score = weight * average + (1 - weight) * globalAverage;
  return round(score, 4);
}

/** Fecha de corte (o `null` para histórico) de cada ventana de ranking. */
export function periodStart(period: RankingPeriod, now = new Date()): Date | null {
  const day = 24 * 60 * 60 * 1000;
  switch (period) {
    case "day":
      return new Date(now.getTime() - day);
    case "month":
      return new Date(now.getTime() - 30 * day);
    case "year":
      return new Date(now.getTime() - 365 * day);
    case "all":
    default:
      return null;
  }
}

export function parsePeriod(value: string | null): RankingPeriod {
  if (value === "day" || value === "month" || value === "year" || value === "all") {
    return value;
  }
  return "month";
}
