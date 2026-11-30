/**
 * Datos curiosos de una pista traídos de fuera de FREQ.
 *
 * Fuente: Wikipedia (API pública, sin clave). Se puntúan los resultados para
 * quedarse con el artículo de la canción y no con el del álbum; si no hay,
 * se usa el del artista. Se cachea en memoria 24 h por pista.
 */

export interface TriviaSource {
  name: string;
  url: string;
}

export interface TrackTrivia {
  fact: string | null;
  source: TriviaSource | null;
  /** De qué habla el dato: "La canción" o el nombre del artista. */
  about: string | null;
}

interface WikipediaPage {
  pageid?: number;
  title?: string;
  extract?: string;
}

interface WikipediaResponse {
  query?: { pages?: Record<string, WikipediaPage> };
}

const TIMEOUT_MS = 3500;
const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 200;
const USER_AGENT = "FREQ/1.0 (music discovery demo)";
const LANGS = ["es", "en"] as const;

const SONG_WORDS = /(canci[oó]n|sencillo|\bsingle\b|\bsong\b|\btrack\b|compuest|compus|escrita por|grabad|interpretad)/i;
const ALBUM_WORDS = /(álbum|\balbum\b|\bLP\b|\bEP\b)/i;

const memo = new Map<string, { expires: number; value: TrackTrivia }>();

// Wikipedia limita por IP: las consultas salen de una en una con una pausa
// mínima. Un fallo se recuerda poco para poder reintentarlo pronto.
const MIN_GAP_MS = 350;
const EMPTY_TTL_MS = 5 * 60 * 1000;
let lastCallAt = 0;
let queue: Promise<unknown> = Promise.resolve();

function rateLimited<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = MIN_GAP_MS - (Date.now() - lastCallAt);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastCallAt = Date.now();
    return task();
  });
  queue = run.catch(() => undefined);
  return run;
}

const EMPTY: TrackTrivia = { fact: null, source: null, about: null };

/** Minúsculas, sin acentos, sin paréntesis ni corchetes: "Título (Remix)" → "titulo". */
function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Título sin sufijos de remix/versión para volver a buscar si hace falta. */
function baseTitle(title: string): string {
  return (
    title
      .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
      .replace(/\s+-\s+(remaster(ed)?|live|deluxe|edit|version).*$/i, " ")
      .replace(/\s+/g, " ")
      .trim() || title
  );
}

/**
 * Variantes para buscar y comparar: el título tal cual, sin los signos de
 * paréntesis pero conservando sus palabras («(I Know) I'm Losing You» →
 * «I Know I'm Losing You») y sin el sufijo entre paréntesis («Tainted Love
 * (Paul Dakeyne Remix)» → «Tainted Love»).
 */
function titleVariants(title: string): string[] {
  if (!/[()[\]]|\s-\s/.test(title)) return [title];

  const unwrapped = title.replace(/[()[\]]/g, " ").replace(/\s+/g, " ").trim();
  const variants = [title, unwrapped, baseTitle(title)]
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
  return [...new Set(variants)];
}

/** Recorta a una o dos frases legibles; el intro de Wikipedia suele ser largo. */
function shorten(text: string): string | null {
  const clean = text
    // Wikipedia en español entrecomilla los títulos con «»: sobran en la ficha.
    .replace(/[«»]/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .trim();
  if (clean.length < 40) return null;

  const sentences = clean.match(/[^.!?]+[.!?]+/g) ?? [clean];
  let result = "";
  for (const sentence of sentences) {
    if (result.length > 0 && result.length + sentence.length > 220) break;
    result += sentence;
    if (result.length >= 110) break;
  }

  const trimmed = result.trim();
  if (!trimmed) return null;
  return trimmed.length > 260 ? `${trimmed.slice(0, 257).trimEnd()}…` : trimmed;
}

async function searchWikipedia(term: string, lang: string, limit = 5): Promise<WikipediaPage[]> {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    prop: "extracts",
    exintro: "1",
    explaintext: "1",
    redirects: "1",
    gsrnamespace: "0",
    gsrlimit: String(limit),
    gsrsearch: term,
    generator: "search",
  });

  const request = () =>
    rateLimited(() =>
      fetch(`https://${lang}.wikipedia.org/w/api.php?${params.toString()}`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: "application/json", "User-Agent": USER_AGENT },
        cache: "no-store",
      }),
    );

  try {
    let response = await request();

    // 429 = demasiadas peticiones desde esta IP: una espera y un reintento.
    if (response.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      response = await request();
    }
    if (!response.ok) return [];

    const payload = (await response.json()) as WikipediaResponse;
    return Object.values(payload.query?.pages ?? {}).filter((page) => Boolean(page.extract));
  } catch {
    return [];
  }
}

/**
 * Cuanto más se parezca el artículo a la canción (título y vocabulario de
 * sencillo), mejor. Un artículo de álbum nunca supera a uno de canción.
 */
function scoreSongPage(page: WikipediaPage, variants: string[], artist: string): number {
  const pageTitle = normalize(page.title ?? "");
  const extract = page.extract ?? "";
  const haystack = normalize(extract);

  let score = 0;
  const exact = variants.some((variant) => normalize(variant) === pageTitle);
  const prefix = variants.some((variant) => {
    const key = normalize(variant);
    return key.length > 3 && pageTitle.startsWith(key);
  });
  if (exact) score += 4;
  else if (prefix) score += 2;
  if (haystack.includes(normalize(artist))) score += 2;

  const songHits = SONG_WORDS.test(extract);
  if (songHits) score += 2;
  else if (ALBUM_WORDS.test(extract)) score -= 4;

  return score;
}

function bestSongPage(pages: WikipediaPage[], variants: string[], artist: string): WikipediaPage | null {
  let best: WikipediaPage | null = null;
  let bestScore = 0;

  for (const page of pages) {
    // Sin título coincidente no es la canción: podría ser el álbum homónimo.
    const pageTitle = normalize(page.title ?? "");
    const titleMatch = variants.some((variant) => {
      const key = normalize(variant);
      return pageTitle === key || (key.length > 3 && pageTitle.startsWith(key));
    });
    if (!titleMatch) continue;

    const score = scoreSongPage(page, variants, artist);
    if (score > bestScore) {
      best = page;
      bestScore = score;
    }
  }

  return bestScore >= 4 ? best : null;
}

function artistPage(pages: WikipediaPage[], artist: string): WikipediaPage | null {
  const key = normalize(artist);
  return (
    pages.find((page) => normalize(page.title ?? "") === key && Boolean(page.extract)) ?? null
  );
}

function articleUrl(title: string, lang: string): string {
  return `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
}

function dedupe(pages: WikipediaPage[]): WikipediaPage[] {
  const seen = new Set<string>();
  return pages.filter((page) => {
    const key = page.pageid ? String(page.pageid) : (page.title ?? "");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function lookup(title: string, artist: string): Promise<TrackTrivia> {
  const variants = titleVariants(title);

  // Fase 1: artículo de la canción en cualquier idioma. Se prueban las
  // variantes de una en una (parando al primer acierto): menos llamadas y sin
  // ráfagas que disparen el límite por IP de Wikipedia.
  for (const lang of LANGS) {
    for (const variant of variants) {
      const pages = dedupe(await searchWikipedia(`${variant} ${artist}`, lang));
      const songPage = bestSongPage(pages, variants, artist);
      if (songPage?.extract && songPage.title) {
        const fact = shorten(songPage.extract);
        if (fact) {
          return {
            fact,
            about: "La canción",
            source: { name: `Wikipedia (${lang})`, url: articleUrl(songPage.title, lang) },
          };
        }
      }
    }
  }

  // Fase 2: sin artículo propio de la canción, el contexto del artista.
  for (const lang of LANGS) {
    const band = artistPage(await searchWikipedia(artist, lang, 3), artist);
    if (band?.extract && band.title) {
      const fact = shorten(band.extract);
      if (fact) {
        return {
          fact,
          about: band.title,
          source: { name: `Wikipedia (${lang})`, url: articleUrl(band.title, lang) },
        };
      }
    }
  }

  return EMPTY;
}

export async function getTrackTrivia(track: { title: string; artist: string }): Promise<TrackTrivia> {
  const key = `${track.artist.toLowerCase()}::${track.title.toLowerCase()}`;
  const cached = memo.get(key);
  if (cached && cached.expires > Date.now()) return cached.value;

  const value = await lookup(track.title, track.artist);

  if (memo.size >= MAX_ENTRIES) memo.clear();
  memo.set(key, {
    expires: Date.now() + (value.fact ? TTL_MS : EMPTY_TTL_MS),
    value,
  });
  return value;
}
