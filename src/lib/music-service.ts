import type { Track } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { buildExternalId, pickRandom, shortHash, slugify, unique } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/* Tipos                                                                      */
/* -------------------------------------------------------------------------- */

export type TrackSource = "itunes" | "deezer" | "lastfm" | "database";

export interface ExternalTrack {
  externalId: string;
  title: string;
  artist: string;
  album: string | null;
  releaseYear: number | null;
  coverUrl: string;
  previewUrl: string | null;
  youtubeVideoId: string | null;
  genres: string[];
  source: TrackSource;
}

export interface SimilarTrackSeed {
  name: string;
  artist: string;
  match: number;
}

/* -------------------------------------------------------------------------- */
/* Caché en memoria + fetch resiliente                                        */
/* -------------------------------------------------------------------------- */

interface MemoEntry {
  expires: number;
  value: unknown;
}

const memo = new Map<string, MemoEntry>();
const MEMO_TTL_MS = 10 * 60 * 1000;
const MEMO_MAX_ENTRIES = 240;
const REQUEST_TIMEOUT_MS = 4000;

async function fetchJson<T>(url: string, ttlMs = MEMO_TTL_MS): Promise<T | null> {
  const cached = memo.get(url);
  if (cached && cached.expires > Date.now()) return cached.value as T;

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;

    const value = (await response.json()) as T;
    if (memo.size >= MEMO_MAX_ENTRIES) memo.clear();
    memo.set(url, { expires: Date.now() + ttlMs, value });
    return value;
  } catch {
    return null;
  }
}

function lastFmKey(): string | null {
  return process.env.LASTFM_API_KEY?.trim() || null;
}

function youtubeKey(): string | null {
  return process.env.YOUTUBE_API_KEY?.trim() || null;
}

/* -------------------------------------------------------------------------- */
/* Catálogo: iTunes Search (público)                                          */
/* -------------------------------------------------------------------------- */

const ITUNES_SEARCH = "https://itunes.apple.com/search";
const DEEZER_SEARCH = "https://api.deezer.com/search";
const DEEZER_ALBUM = "https://api.deezer.com/album";

interface ITunesSong {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  releaseDate?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  primaryGenreName?: string;
}

interface ITunesResponse {
  resultCount?: number;
  results?: ITunesSong[];
}

function upgradeArtwork(url?: string): string | null {
  if (!url) return null;
  return url.replace(/\d+x\d+bb/, "600x600bb");
}

function mapITunesSong(item: ITunesSong): ExternalTrack | null {
  if (!item.trackName || !item.artistName) return null;
  const cover = upgradeArtwork(item.artworkUrl100);
  if (!cover) return null;
  const year = item.releaseDate ? new Date(item.releaseDate).getFullYear() : null;

  return {
    externalId: buildExternalId(item.artistName, item.trackName),
    title: item.trackName,
    artist: item.artistName,
    album: item.collectionName ?? null,
    releaseYear: Number.isFinite(year) ? year : null,
    coverUrl: cover,
    previewUrl: item.previewUrl ?? null,
    youtubeVideoId: null,
    genres: item.primaryGenreName ? [item.primaryGenreName] : [],
    source: "itunes",
  };
}

export async function searchItunes(term: string, limit = 12): Promise<ExternalTrack[]> {
  const url = `${ITUNES_SEARCH}?term=${encodeURIComponent(term)}&media=music&entity=song&limit=${limit}&country=US`;
  const payload = await fetchJson<ITunesResponse>(url);
  return (payload?.results ?? [])
    .map(mapITunesSong)
    .filter((track): track is ExternalTrack => track !== null);
}

/* -------------------------------------------------------------------------- */
/* Catálogo: Deezer Public API (sin clave)                                    */
/* -------------------------------------------------------------------------- */

interface DeezerTrack {
  id?: number;
  title?: string;
  preview?: string;
  artist?: { name?: string };
  album?: {
    id?: number;
    title?: string;
    cover_xl?: string;
    cover_big?: string;
    cover_medium?: string;
  };
}

interface DeezerSearchResponse {
  data?: DeezerTrack[];
}

interface DeezerAlbumResponse {
  release_date?: string;
  genres?: { data?: Array<{ name?: string }> };
}

function mapDeezerTrack(item: DeezerTrack): ExternalTrack | null {
  const title = item.title;
  const artist = item.artist?.name;
  if (!title || !artist) return null;
  const cover = item.album?.cover_xl ?? item.album?.cover_big ?? item.album?.cover_medium;
  if (!cover) return null;

  return {
    externalId: buildExternalId(artist, title),
    title,
    artist,
    album: item.album?.title ?? null,
    releaseYear: null,
    coverUrl: cover,
    previewUrl: item.preview ?? null,
    youtubeVideoId: null,
    genres: [],
    source: "deezer",
  };
}

export async function searchDeezer(term: string, limit = 12): Promise<ExternalTrack[]> {
  const url = `${DEEZER_SEARCH}?q=${encodeURIComponent(term)}&limit=${limit}`;
  const payload = await fetchJson<DeezerSearchResponse>(url);
  return (payload?.data ?? [])
    .map(mapDeezerTrack)
    .filter((track): track is ExternalTrack => track !== null);
}

/** Géneros + año de un álbum de Deezer (usado para enriquecer metadatos). */
export async function getDeezerAlbumMeta(albumId?: number): Promise<{ genres: string[]; releaseYear: number | null }> {
  if (!albumId) return { genres: [], releaseYear: null };
  const payload = await fetchJson<DeezerAlbumResponse>(`${DEEZER_ALBUM}/${albumId}`);
  const genres = (payload?.genres?.data ?? [])
    .map((genre) => genre.name)
    .filter((name): name is string => Boolean(name));
  const year = payload?.release_date ? new Date(payload.release_date).getFullYear() : null;
  return { genres: unique(genres), releaseYear: Number.isFinite(year) ? year : null };
}

/**
 * Búsqueda híbrida: iTunes manda, Deezer rellena si iTunes devuelve poco.
 * Ambas consultas salen a la vez, así el respaldo no suma una espera extra.
 */
export async function searchCatalog(term: string, limit = 12): Promise<ExternalTrack[]> {
  const clean = term.trim();
  if (clean.length < 2) return [];

  const itunesPromise = searchItunes(clean, limit);
  const deezerPromise = searchDeezer(clean, limit);

  const itunes = await itunesPromise;
  if (itunes.length >= Math.min(limit, 4)) return dedupeByExternalId(itunes).slice(0, limit);

  const deezer = await deezerPromise;
  return dedupeByExternalId([...itunes, ...deezer]).slice(0, limit);
}

function dedupeByExternalId(tracks: ExternalTrack[]): ExternalTrack[] {
  const seen = new Set<string>();
  const result: ExternalTrack[] = [];
  for (const track of tracks) {
    if (seen.has(track.externalId)) continue;
    seen.add(track.externalId);
    result.push(track);
  }
  return result;
}

/* -------------------------------------------------------------------------- */
/* Last.fm: similitud y etiquetas                                             */
/* -------------------------------------------------------------------------- */

const LASTFM_ENDPOINT = "https://ws.audioscrobbler.com/2.0/";

interface LastFmSimilarResponse {
  similartracks?: {
    track?: Array<{ name?: string; match?: string; artist?: { name?: string } }>;
  };
}

interface LastFmInfoResponse {
  track?: { toptags?: { tag?: Array<{ name?: string }> } };
  artist?: { tags?: { tag?: Array<{ name?: string }> } };
}

export async function getSimilarTracks(
  artist: string,
  title: string,
  limit = 8,
): Promise<SimilarTrackSeed[]> {
  const key = lastFmKey();
  if (!key) return [];

  const url = `${LASTFM_ENDPOINT}?method=track.getSimilar&artist=${encodeURIComponent(artist)}&track=${encodeURIComponent(title)}&api_key=${key}&format=json&limit=${limit}&autocorrect=1`;
  const payload = await fetchJson<LastFmSimilarResponse>(url, 24 * 60 * 60 * 1000);
  const items = payload?.similartracks?.track ?? [];

  return items
    .map((item) => ({
      name: item.name ?? "",
      artist: item.artist?.name ?? "",
      match: Number(item.match ?? 0),
    }))
    .filter((item) => item.name.length > 0 && item.artist.length > 0);
}

export async function getTrackTags(artist: string, title: string): Promise<string[]> {
  const key = lastFmKey();
  if (!key) return [];

  const url = `${LASTFM_ENDPOINT}?method=track.getInfo&artist=${encodeURIComponent(artist)}&track=${encodeURIComponent(title)}&api_key=${key}&format=json&autocorrect=1`;
  const payload = await fetchJson<LastFmInfoResponse>(url, 24 * 60 * 60 * 1000);
  return unique(
    (payload?.track?.toptags?.tag ?? [])
      .map((tag) => tag.name)
      .filter((name): name is string => Boolean(name)),
  ).slice(0, 5);
}

export async function getArtistTags(artist: string): Promise<string[]> {
  const key = lastFmKey();
  if (!key) return [];

  const url = `${LASTFM_ENDPOINT}?method=artist.getInfo&artist=${encodeURIComponent(artist)}&api_key=${key}&format=json&autocorrect=1`;
  const payload = await fetchJson<LastFmInfoResponse>(url, 24 * 60 * 60 * 1000);
  return unique(
    (payload?.artist?.tags?.tag ?? [])
      .map((tag) => tag.name)
      .filter((name): name is string => Boolean(name)),
  ).slice(0, 5);
}

/* -------------------------------------------------------------------------- */
/* YouTube Data API v3: videoclip oficial                                     */
/* -------------------------------------------------------------------------- */

interface YouTubeSearchResponse {
  items?: Array<{ id?: { videoId?: string } }>;
}

export async function findYouTubeVideoId(artist: string, title: string): Promise<string | null> {
  const key = youtubeKey();
  if (!key) return null;

  const query = `${artist} ${title} official video`;
  const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&maxResults=1&q=${encodeURIComponent(query)}&key=${key}`;
  const payload = await fetchJson<YouTubeSearchResponse>(url, 24 * 60 * 60 * 1000);
  return payload?.items?.[0]?.id?.videoId ?? null;
}

/** Completa `youtubeVideoId` en los primeros resultados (si hay clave). */
export async function attachYouTubeVideos(
  tracks: ExternalTrack[],
  max = 3,
): Promise<ExternalTrack[]> {
  if (!youtubeKey()) return tracks;

  return Promise.all(
    tracks.map(async (track, index) => {
      if (index >= max || track.youtubeVideoId) return track;
      const videoId = await findYouTubeVideoId(track.artist, track.title);
      return videoId ? { ...track, youtubeVideoId: videoId } : track;
    }),
  );
}

/* -------------------------------------------------------------------------- */
/* Caché persistente en PostgreSQL                                            */
/* -------------------------------------------------------------------------- */

const COVER_PALETTES: Array<[string, string]> = [
  ["#0B1220", "#10B981"],
  ["#160B1F", "#8B5CF6"],
  ["#1A1005", "#F59E0B"],
  ["#1A0A0E", "#EF4444"],
  ["#06161B", "#22D3EE"],
  ["#101014", "#64748B"],
];

/** Portada SVG determinista cuando una API no devuelve artwork. */
export function placeholderCover(artist: string, title: string): string {
  const hash = shortHash(`${artist}::${title}`);
  const palette = COVER_PALETTES[parseInt(hash.slice(0, 3), 36) % COVER_PALETTES.length] ?? COVER_PALETTES[0];
  const [start, end] = palette;
  const initials = `${slugify(artist).charAt(0)}${slugify(title).charAt(0)}`.toUpperCase() || "FQ";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${start}"/><stop offset="1" stop-color="${end}"/></linearGradient></defs><rect width="600" height="600" fill="url(#g)"/><circle cx="300" cy="300" r="196" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="2"/><text x="300" y="352" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="148" fill="rgba(255,255,255,0.9)">${initials}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

interface CacheOptions {
  resolveVideo?: boolean;
}

/**
 * Guarda pistas externas en la caché con **dos consultas en total**, sin
 * importar cuántas pistas traiga el lote: una lectura de las ya cacheadas y
 * una inserción masiva del resto. Las filas existentes se devuelven intactas
 * (nunca se pisan datos aprendidos con valores nuevos de una búsqueda).
 */
export async function cacheExternalTracks(
  tracks: ExternalTrack[],
  options: CacheOptions = {},
): Promise<Track[]> {
  const prepared = options.resolveVideo
    ? await attachYouTubeVideos(dedupeByExternalId(tracks))
    : dedupeByExternalId(tracks);
  if (prepared.length === 0) return [];

  const externalIds = prepared.map((track) => track.externalId);

  let existing: Track[] = [];
  try {
    existing = await prisma.track.findMany({ where: { externalId: { in: externalIds } } });
  } catch {
    // Caché caída: mejor no devolver nada que romper la búsqueda entera.
    return [];
  }

  const known = new Set(existing.map((row) => row.externalId));
  const missing = prepared.filter((track) => !known.has(track.externalId));

  let created: Track[] = [];
  if (missing.length > 0) {
    try {
      created = await prisma.track.createManyAndReturn({
        data: missing.map((track) => ({
          externalId: track.externalId,
          title: track.title,
          artist: track.artist,
          album: track.album,
          releaseYear: track.releaseYear,
          coverUrl: track.coverUrl || placeholderCover(track.artist, track.title),
          previewUrl: track.previewUrl,
          youtubeVideoId: track.youtubeVideoId,
          genres: track.genres,
        })),
        skipDuplicates: true,
      });
    } catch {
      created = [];
    }
  }

  const byExternalId = new Map([...existing, ...created].map((row) => [row.externalId, row]));
  return prepared
    .map((track) => byExternalId.get(track.externalId))
    .filter((row): row is Track => Boolean(row));
}

/* -------------------------------------------------------------------------- */
/* Descubrimiento externo                                                     */
/* -------------------------------------------------------------------------- */

const DISCOVERY_GENRES = [
  "shoegaze",
  "neo-soul",
  "post-punk",
  "ambient techno",
  "city pop",
  "afrobeat",
  "math rock",
  "trip hop",
  "dream pop",
  "drum and bass",
  "bossa nova",
  "hyperpop",
  "jazz fusion",
  "synthwave",
  "garage rock",
  "lo-fi hip hop",
  "industrial",
  "bluegrass",
  "dub",
  "post-rock",
];

const DISCOVERY_ERAS = ["", "80s", "90s", "2000s", "2010s", "2020s"];

/**
 * Lote fresco desde el catálogo público mezclando un género y una época al azar.
 * Se usa cuando la base de datos no alcanza a llenar la cola de Explorar.
 */
export async function fetchFreshDiscoveries(limit = 8): Promise<ExternalTrack[]> {
  const genre = pickRandom(DISCOVERY_GENRES) ?? "shoegaze";
  const era = pickRandom(DISCOVERY_ERAS) ?? "";
  const primaryTerm = `${genre} ${era}`.trim();

  const secondaryGenre = pickRandom(DISCOVERY_GENRES) ?? "dream pop";
  const [primary, secondary] = await Promise.all([
    searchCatalog(primaryTerm, limit + 4),
    searchCatalog(secondaryGenre, 6),
  ]);

  const pool = dedupeByExternalId([...primary, ...secondary]);
  return attachYouTubeVideos(pool).then((tracks) => tracks.slice(0, limit));
}

export interface SimilarDiscovery extends ExternalTrack {
  reason: string;
}

/**
 * Similitud Last.fm → metadatos reproducibles (iTunes/Deezer).
 * Sin `LASTFM_API_KEY` devuelve una lista vacía y el flujo sigue con la DB.
 */
export async function fetchSimilarDiscoveries(
  seeds: Array<{ artist: string; title: string }>,
  limit = 4,
): Promise<SimilarDiscovery[]> {
  if (seeds.length === 0 || !lastFmKey()) return [];

  const similar: Array<{ artist: string; title: string; seed: { artist: string; title: string }; match: number }> = [];

  for (const seed of seeds.slice(0, 3)) {
    const items = await getSimilarTracks(seed.artist, seed.title, 4);
    for (const item of items) {
      similar.push({ artist: item.artist, title: item.name, seed, match: item.match });
    }
  }

  const candidates = similar.sort((a, b) => b.match - a.match).slice(0, limit);
  const resolved = await Promise.all(
    candidates.map(async (candidate) => {
      const found = await searchCatalog(`${candidate.artist} ${candidate.title}`, 1);
      const track = found[0];
      if (!track) return null;
      return {
        ...track,
        reason: `Porque te gustó “${candidate.seed.title}”`,
      } satisfies SimilarDiscovery;
    }),
  );

  return resolved.filter((item): item is SimilarDiscovery => item !== null);
}

/* -------------------------------------------------------------------------- */
/* Búsqueda resuelta (buscador global)                                        */
/* -------------------------------------------------------------------------- */

const resolveMemo = new Map<string, { expires: number; value: Track[] }>();
const RESOLVE_TTL_MS = 60 * 1000;
const RESOLVE_MAX = 80;
const resolveInflight = new Map<string, Promise<Track[]>>();

async function resolveExternalUncached(term: string, limit: number): Promise<Track[]> {
  const found = await searchCatalog(term, limit);
  if (found.length === 0) return [];
  return cacheExternalTracks(found);
}

/**
 * Resuelve un texto libre a pistas cacheadas (buscador global).
 * Memoiza 60 s y comparte peticiones en vuelo: teclear rápido no dispara
 * escrituras repetidas contra la base.
 */
export async function resolveExternalQuery(term: string, limit = 15): Promise<Track[]> {
  const key = `${term.trim().toLowerCase()}::${limit}`;
  const hit = resolveMemo.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;

  const running = resolveInflight.get(key);
  if (running) return running;

  const request = resolveExternalUncached(term, limit)
    .then((rows) => {
      if (resolveMemo.size >= RESOLVE_MAX) resolveMemo.clear();
      resolveMemo.set(key, { expires: Date.now() + RESOLVE_TTL_MS, value: rows });
      return rows;
    })
    .finally(() => {
      resolveInflight.delete(key);
    });

  resolveInflight.set(key, request);
  return request;
}
