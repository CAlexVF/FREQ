/** Utilidades sin dependencias externas. */

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

/** Fisher–Yates: mezcla sin sesgo (Explorar no debe tener orden fijo). */
export function shuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function unique<T>(items: readonly T[]): T[] {
  return Array.from(new Set(items));
}

/**
 * Añade pistas inéditas al final de la cola.
 * `served` acumula todo lo entregado en la sesión, así un lote nuevo nunca
 * vuelve a mostrar una tarjeta que el usuario ya vio y la tarjeta de arriba
 * jamás cambia sin un veredicto.
 */
export function appendUnique<T extends { id: string }>(
  queue: readonly T[],
  incoming: readonly T[],
  served: Set<string>,
  max = 24,
): { queue: T[]; added: number } {
  const next = [...queue];
  let added = 0;

  for (const item of incoming) {
    if (next.length >= max) break;
    if (served.has(item.id)) continue;
    served.add(item.id);
    next.push(item);
    added += 1;
  }

  return { queue: next, added };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function pickRandom<T>(items: readonly T[]): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(Math.random() * items.length)];
}

export function formatRating(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return value.toFixed(1);
}

export function formatCount(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return String(value);
}

export function formatYear(value: number | null | undefined): string {
  return value ? String(value) : "—";
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  return `${mins}:${String(whole % 60).padStart(2, "0")}`;
}

/** Identificador estable artista+título (base del `externalId`). */
export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function shortHash(value: string): string {
  let hash = 5381;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 33) ^ value.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
}

export function buildExternalId(artist: string, title: string): string {
  const base = `${slugify(artist)}--${slugify(title)}`;
  return base.length > 96 ? `${base.slice(0, 88)}-${shortHash(base)}` : base;
}
