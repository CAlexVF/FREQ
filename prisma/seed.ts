/**
 * FREQ — seed de datos
 *
 * - 42 pistas reales y variadas (rock, metal, electrónica, indie, hip-hop,
 *   jazz, synthwave, pop, soul, shoegaze, latin).
 * - Carátulas HD y previews de 30 s resueltas desde la API pública de iTunes
 *   (sin clave). Si no hay red o SEED_USE_ITUNES=false, se genera una portada
 *   SVG determinista para que nada quede vacío.
 * - 5 usuarios críticos con calificaciones que alimentan los rankings Top.
 * - El usuario demo arranca con biblioteca, notas y un descarte para que
 *   Explorar e Indagar funcionen desde el primer segundo.
 *
 * Uso: `npx prisma db seed`
 */

import { PrismaClient, SwipeAction } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const USE_ITUNES = (process.env.SEED_USE_ITUNES ?? "true").toLowerCase() !== "false";
const DEMO_EMAIL = "demo@freq.app";
const DEMO_PASSWORD = "freqdemo123";
const CRITIC_PASSWORD = "freqdemo123";

/* -------------------------------------------------------------------------- */
/* Utilidades locales                                                         */
/* -------------------------------------------------------------------------- */

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function shortHash(value: string): string {
  let hash = 5381;
  for (let i = 0; i < value.length; i += 1) hash = (hash * 33) ^ value.charCodeAt(i);
  return (hash >>> 0).toString(36);
}

function buildExternalId(artist: string, title: string): string {
  const base = `${slugify(artist)}--${slugify(title)}`;
  return base.length > 96 ? `${base.slice(0, 88)}-${shortHash(base)}` : base;
}

const PALETTES: Array<[string, string]> = [
  ["#0B1220", "#10B981"],
  ["#160B1F", "#8B5CF6"],
  ["#1A1005", "#F59E0B"],
  ["#1A0A0E", "#EF4444"],
  ["#06161B", "#22D3EE"],
  ["#101014", "#64748B"],
];

function placeholderCover(artist: string, title: string): string {
  const hash = shortHash(`${artist}::${title}`);
  const palette = PALETTES[parseInt(hash.slice(0, 3), 36) % PALETTES.length] ?? PALETTES[0];
  const [start, end] = palette;
  const initials = `${slugify(artist).charAt(0)}${slugify(title).charAt(0)}`.toUpperCase() || "FQ";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${start}"/><stop offset="1" stop-color="${end}"/></linearGradient></defs><rect width="600" height="600" fill="url(#g)"/><circle cx="300" cy="300" r="196" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="2"/><text x="300" y="352" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="148" fill="rgba(255,255,255,0.9)">${initials}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/* -------------------------------------------------------------------------- */
/* Catálogo                                                                   */
/* -------------------------------------------------------------------------- */

interface SeedTrack {
  artist: string;
  title: string;
  album: string;
  releaseYear: number;
  genres: string[];
  youtubeVideoId: string | null;
  /** Notas de la comunidad simulada (1 voto por crítico). */
  ratings: number[];
  /** Interacciones recientes → alimentan "Top Día". */
  spotlight?: boolean;
}

const TRACKS: SeedTrack[] = [
  { artist: "Nirvana", title: "Smells Like Teen Spirit", album: "Nevermind", releaseYear: 1991, genres: ["Grunge", "Alternative Rock"], youtubeVideoId: "hTWKbfoikeg", ratings: [5, 4.5, 5, 4, 4.5], spotlight: true },
  { artist: "Radiohead", title: "Creep", album: "Pablo Honey", releaseYear: 1992, genres: ["Alternative Rock", "Britpop"], youtubeVideoId: "XFkzRNyygfk", ratings: [4, 4.5, 3.5] },
  { artist: "Radiohead", title: "Weird Fishes/Arpeggi", album: "In Rainbows", releaseYear: 2007, genres: ["Art Rock", "Post-Rock"], youtubeVideoId: null, ratings: [5, 5, 4.5, 4.5] },
  { artist: "Queens of the Stone Age", title: "No One Knows", album: "Songs for the Deaf", releaseYear: 2002, genres: ["Stoner Rock", "Hard Rock"], youtubeVideoId: "s88r_q7oufE", ratings: [4.5, 4, 5] },
  { artist: "Metallica", title: "Enter Sandman", album: "Metallica", releaseYear: 1991, genres: ["Thrash Metal", "Heavy Metal"], youtubeVideoId: "CDl9ZMfj6aE", ratings: [4, 3.5, 4.5, 4] },
  { artist: "Black Sabbath", title: "Paranoid", album: "Paranoid", releaseYear: 1970, genres: ["Heavy Metal", "Hard Rock"], youtubeVideoId: "0qanF-91aJo", ratings: [5] },
  { artist: "Arctic Monkeys", title: "Do I Wanna Know?", album: "AM", releaseYear: 2013, genres: ["Indie Rock", "Garage Rock"], youtubeVideoId: "bpOSxM0rNPM", ratings: [4.5, 4, 4.5, 5], spotlight: true },
  { artist: "Tame Impala", title: "The Less I Know The Better", album: "Currents", releaseYear: 2015, genres: ["Psychedelic Pop", "Neo-Psychedelia"], youtubeVideoId: "sBzrzS1Ag_g", ratings: [5, 4.5, 4.5], spotlight: true },
  { artist: "David Bowie", title: "Heroes", album: "\"Heroes\"", releaseYear: 1977, genres: ["Art Rock", "Glam Rock"], youtubeVideoId: "lXgkuM2NhYI", ratings: [5, 4.5, 5] },
  { artist: "Fleetwood Mac", title: "Dreams", album: "Rumours", releaseYear: 1977, genres: ["Soft Rock", "Pop Rock"], youtubeVideoId: "mrZRURcb1cM", ratings: [4.5, 4, 4.5] },
  { artist: "The Cure", title: "Just Like Heaven", album: "Kiss Me, Kiss Me, Kiss Me", releaseYear: 1987, genres: ["Post-Punk", "New Wave"], youtubeVideoId: "n3nPiBai66M", ratings: [4.5, 5] },
  { artist: "Joy Division", title: "Love Will Tear Us Apart", album: "Love Will Tear Us Apart", releaseYear: 1980, genres: ["Post-Punk", "Cold Wave"], youtubeVideoId: "zuuObGsB0No", ratings: [5, 4.5, 4] },
  { artist: "New Order", title: "Blue Monday", album: "Power, Corruption & Lies", releaseYear: 1983, genres: ["Synth-pop", "Post-Punk"], youtubeVideoId: "FYH8DsU2WCk", ratings: [4.5, 4], spotlight: true },
  { artist: "Depeche Mode", title: "Enjoy the Silence", album: "Violator", releaseYear: 1990, genres: ["Synth-pop", "New Wave"], youtubeVideoId: "aGSKrC7dGcY", ratings: [5, 4.5, 4.5] },
  { artist: "Tears for Fears", title: "Everybody Wants to Rule the World", album: "Songs from the Big Chair", releaseYear: 1985, genres: ["New Wave", "Synth-pop"], youtubeVideoId: "aGCdKdEgHNA", ratings: [4.5, 5, 4] },
  { artist: "Kate Bush", title: "Running Up That Hill (A Deal with God)", album: "Hounds of Love", releaseYear: 1985, genres: ["Art Pop", "Sophisti-Pop"], youtubeVideoId: "wp43OdtAAkM", ratings: [5, 4.5, 5, 4.5] },
  { artist: "Michael Jackson", title: "Billie Jean", album: "Thriller", releaseYear: 1982, genres: ["Pop", "Funk"], youtubeVideoId: "Zi_XLOBDo_Y", ratings: [5, 5, 4.5] },
  { artist: "Prince", title: "Purple Rain", album: "Purple Rain", releaseYear: 1984, genres: ["Pop Rock", "Funk"], youtubeVideoId: "TvnYmWpD_T8", ratings: [4.5, 5] },
  { artist: "a-ha", title: "Take On Me", album: "Hunting High and Low", releaseYear: 1985, genres: ["Synth-pop", "New Wave"], youtubeVideoId: "djV11Xbc914", ratings: [4.5, 4, 4] },
  { artist: "Rick Astley", title: "Never Gonna Give You Up", album: "Whenever You Need Somebody", releaseYear: 1987, genres: ["Dance-Pop", "Synth-pop"], youtubeVideoId: "dQw4w9WgXcQ", ratings: [3.5, 4, 3] },
  { artist: "The Weeknd", title: "Blinding Lights", album: "After Hours", releaseYear: 2019, genres: ["Synthwave", "Pop"], youtubeVideoId: "4NRXx6U8ABQ", ratings: [4.5, 4, 4.5, 5], spotlight: true },
  { artist: "Billie Eilish", title: "bad guy", album: "When We All Fall Asleep, Where Do We Go?", releaseYear: 2019, genres: ["Alternative Pop", "Electropop"], youtubeVideoId: "DyDfgMOUjCI", ratings: [4, 3.5, 4] },
  { artist: "Lana Del Rey", title: "Video Games", album: "Born to Die", releaseYear: 2011, genres: ["Baroque Pop", "Dream Pop"], youtubeVideoId: "cE6wxDqdOV0", ratings: [4.5, 4.5, 4] },
  { artist: "Amy Winehouse", title: "Back to Black", album: "Back to Black", releaseYear: 2006, genres: ["Soul", "Rhythm and Blues"], youtubeVideoId: "TJAfLE39ZZ8", ratings: [5, 4.5, 5] },
  { artist: "Frank Ocean", title: "Pink + White", album: "Blonde", releaseYear: 2016, genres: ["Alternative R&B", "Neo-Soul"], youtubeVideoId: "uzS3WG6__G4", ratings: [4.5, 5, 4.5], spotlight: true },
  { artist: "Childish Gambino", title: "Redbone", album: "Awaken, My Love!", releaseYear: 2016, genres: ["Funk", "Psychedelic Soul"], youtubeVideoId: "Kp7eSUU9oy8", ratings: [4.5, 4, 4.5] },
  { artist: "Kendrick Lamar", title: "HUMBLE.", album: "DAMN.", releaseYear: 2017, genres: ["Hip-Hop", "Conscious Hip-Hop"], youtubeVideoId: "tvTRZJ-4EyI", ratings: [4.5, 4.5, 5, 4] },
  { artist: "Outkast", title: "Hey Ya!", album: "Speakerboxxx/The Love Below", releaseYear: 2003, genres: ["Hip-Hop", "Pop Rap"], youtubeVideoId: "PWgvGjAhvIw", ratings: [4.5, 4, 5] },
  { artist: "Gorillaz", title: "Feel Good Inc.", album: "Demon Days", releaseYear: 2005, genres: ["Alternative Hip-Hop", "Trip-Hop"], youtubeVideoId: "HyHNuVaZJ-k", ratings: [4.5, 4.5, 4] },
  { artist: "Daft Punk", title: "Get Lucky", album: "Random Access Memories", releaseYear: 2013, genres: ["French House", "Disco"], youtubeVideoId: "5NV6Rdv1a3I", ratings: [4.5, 5, 4.5, 4], spotlight: true },
  { artist: "Daft Punk", title: "One More Time", album: "Discovery", releaseYear: 2000, genres: ["French House", "Dance"], youtubeVideoId: "FGBhQbmPwH8", ratings: [4.5, 4, 4.5] },
  { artist: "Kavinsky", title: "Nightcall", album: "OutRun", releaseYear: 2010, genres: ["Synthwave", "Electro"], youtubeVideoId: "MV_3Dpw-BRY", ratings: [4.5, 4.5] },
  { artist: "Massive Attack", title: "Teardrop", album: "Mezzanine", releaseYear: 1998, genres: ["Trip-Hop", "Downtempo"], youtubeVideoId: "u7K72X4eo_s", ratings: [5, 4.5, 4.5] },
  { artist: "Skrillex", title: "Bangarang", album: "Bangarang", releaseYear: 2011, genres: ["Dubstep", "Electro House"], youtubeVideoId: "YJVVMKUXbGk", ratings: [3.5, 4, 3.5] },
  { artist: "Aphex Twin", title: "Windowlicker", album: "Windowlicker", releaseYear: 1999, genres: ["IDM", "Experimental"], youtubeVideoId: null, ratings: [4.5, 4, 5] },
  { artist: "Boards of Canada", title: "Roygbiv", album: "Music Has the Right to Children", releaseYear: 1998, genres: ["Ambient", "IDM"], youtubeVideoId: null, ratings: [4.5, 5, 4], spotlight: true },
  { artist: "Miles Davis", title: "So What", album: "Kind of Blue", releaseYear: 1959, genres: ["Jazz", "Modal Jazz"], youtubeVideoId: null, ratings: [5, 4.5, 5] },
  { artist: "John Coltrane", title: "Giant Steps", album: "Giant Steps", releaseYear: 1960, genres: ["Jazz", "Hard Bop"], youtubeVideoId: null, ratings: [4.5, 5] },
  { artist: "Mazzy Star", title: "Fade Into You", album: "So Tonight That I Might See", releaseYear: 1993, genres: ["Dream Pop", "Alternative Rock"], youtubeVideoId: null, ratings: [4.5, 4, 4.5] },
  { artist: "Slowdive", title: "Alison", album: "Souvlaki", releaseYear: 1993, genres: ["Shoegaze", "Dream Pop"], youtubeVideoId: null, ratings: [4.5, 4] },
  { artist: "Soda Stereo", title: "De Música Ligera", album: "Canción Animal", releaseYear: 1990, genres: ["Rock en Español", "Alternative Rock"], youtubeVideoId: null, ratings: [5, 4.5] },
  { artist: "The Midnight", title: "Sunset", album: "Endless Summer", releaseYear: 2016, genres: ["Synthwave", "Dream Pop"], youtubeVideoId: null, ratings: [4, 4.5] },
];

const CRITICS = [
  { username: "vinyl_vera", email: "vera@freq.app" },
  { username: "crate_digger", email: "digger@freq.app" },
  { username: "midnight_fm", email: "midnight@freq.app" },
  { username: "lowfi_lena", email: "lena@freq.app" },
  { username: "genre_ghost", email: "ghost@freq.app" },
];

const DEMO_LIBRARY: Array<{ artist: string; title: string; rating: number; swipe: SwipeAction; inLibrary: boolean }> = [
  { artist: "Tame Impala", title: "The Less I Know The Better", rating: 5, swipe: SwipeAction.LIKE, inLibrary: true },
  { artist: "Massive Attack", title: "Teardrop", rating: 4.5, swipe: SwipeAction.LIKE, inLibrary: true },
  { artist: "Amy Winehouse", title: "Back to Black", rating: 5, swipe: SwipeAction.LIKE, inLibrary: true },
  { artist: "Arctic Monkeys", title: "Do I Wanna Know?", rating: 4, swipe: SwipeAction.LIKE, inLibrary: true },
  { artist: "Boards of Canada", title: "Roygbiv", rating: 4.5, swipe: SwipeAction.LIKE, inLibrary: true },
  { artist: "New Order", title: "Blue Monday", rating: 4, swipe: SwipeAction.LIKE, inLibrary: true },
  { artist: "Skrillex", title: "Bangarang", rating: 2, swipe: SwipeAction.DISLIKE, inLibrary: false },
];

/* -------------------------------------------------------------------------- */
/* Enriquecimiento desde iTunes (público, sin clave)                          */
/* -------------------------------------------------------------------------- */

interface ITunesResult {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  releaseDate?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  primaryGenreName?: string;
}

interface Artwork {
  coverUrl: string;
  previewUrl: string | null;
  album: string | null;
  releaseYear: number | null;
  itunesGenre: string | null;
}

async function lookupArtwork(track: SeedTrack): Promise<Artwork> {
  const fallback: Artwork = {
    coverUrl: placeholderCover(track.artist, track.title),
    previewUrl: null,
    album: track.album,
    releaseYear: track.releaseYear,
    itunesGenre: null,
  };
  if (!USE_ITUNES) return fallback;

  const term = encodeURIComponent(`${track.artist} ${track.title}`);
  const url = `https://itunes.apple.com/search?term=${term}&media=music&entity=song&limit=5`;

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return fallback;
    const payload = (await response.json()) as { results?: ITunesResult[] };
    const results = payload.results ?? [];
    if (results.length === 0) return fallback;

    const artistKey = slugify(track.artist).split("-")[0] ?? "";
    const titleKey = slugify(track.title);
    const match =
      results.find((item) => {
        const itemArtist = slugify(item.artistName ?? "");
        const itemTitle = slugify(item.trackName ?? "");
        return itemArtist.includes(artistKey) && (itemTitle.includes(titleKey) || titleKey.includes(itemTitle));
      }) ?? results[0];

    if (!match) return fallback;

    const cover = match.artworkUrl100?.replace(/\d+x\d+bb/, "600x600bb") ?? fallback.coverUrl;
    const year = match.releaseDate ? new Date(match.releaseDate).getFullYear() : null;

    return {
      coverUrl: cover,
      previewUrl: match.previewUrl ?? null,
      album: track.album || match.collectionName || null,
      releaseYear: track.releaseYear || (Number.isFinite(year) ? year : null),
      itunesGenre: match.primaryGenreName ?? null,
    };
  } catch {
    return fallback;
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function run(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      const item = items[index];
      if (item === undefined) continue;
      results[index] = await worker(item, index);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, run));
  return results;
}

/* -------------------------------------------------------------------------- */
/* Seed                                                                       */
/* -------------------------------------------------------------------------- */

async function main(): Promise<void> {
  console.log("🎧 FREQ seed — preparando datos…");
  console.log(
    USE_ITUNES
      ? "   Carátulas/previews: iTunes Search API (pública)"
      : "   Carátulas/previews: portadas SVG locales (sin red)",
  );

  const [demoHash, criticHash] = await Promise.all([
    bcrypt.hash(DEMO_PASSWORD, 10),
    bcrypt.hash(CRITIC_PASSWORD, 10),
  ]);

  const demo = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: {},
    create: { username: "demo", email: DEMO_EMAIL, passwordHash: demoHash },
  });

  const critics = [];
  for (const critic of CRITICS) {
    const user = await prisma.user.upsert({
      where: { email: critic.email },
      update: {},
      create: { username: critic.username, email: critic.email, passwordHash: criticHash },
    });
    critics.push(user);
  }

  const now = Date.now();
  const hour = 60 * 60 * 1000;
  const day = 24 * hour;

  const artworks = await mapWithConcurrency(TRACKS, 4, async (track) => lookupArtwork(track));
  const trackIds = new Map<string, string>();

  for (let index = 0; index < TRACKS.length; index += 1) {
    const seed = TRACKS[index];
    const artwork = artworks[index];
    if (!seed || !artwork) continue;

    const externalId = buildExternalId(seed.artist, seed.title);
    const genres = artwork.itunesGenre
      ? Array.from(new Set([...seed.genres, artwork.itunesGenre]))
      : seed.genres;

    const row = await prisma.track.upsert({
      where: { externalId },
      update: {
        title: seed.title,
        artist: seed.artist,
        album: artwork.album,
        releaseYear: artwork.releaseYear,
        coverUrl: artwork.coverUrl,
        previewUrl: artwork.previewUrl,
        youtubeVideoId: seed.youtubeVideoId,
        genres,
      },
      create: {
        externalId,
        title: seed.title,
        artist: seed.artist,
        album: artwork.album,
        releaseYear: artwork.releaseYear,
        coverUrl: artwork.coverUrl,
        previewUrl: artwork.previewUrl,
        youtubeVideoId: seed.youtubeVideoId,
        genres,
      },
    });

    trackIds.set(externalId, row.id);

    // Votos de la comunidad simulada.
    for (let voteIndex = 0; voteIndex < seed.ratings.length; voteIndex += 1) {
      const rating = seed.ratings[voteIndex];
      const critic = critics[(index + voteIndex) % critics.length];
      if (rating === undefined || !critic) continue;

      const hoursAgo = seed.spotlight
        ? 1 + ((index * 3 + voteIndex) % 20)
        : 48 + ((index * 11 + voteIndex * 7) % (300 * 24));

      const updatedAt = new Date(now - hoursAgo * hour);

      await prisma.userInteraction.upsert({
        where: { userId_trackId: { userId: critic.id, trackId: row.id } },
        update: {
          rating,
          swipeAction: rating >= 3 ? SwipeAction.LIKE : SwipeAction.DISLIKE,
          inLibrary: rating >= 4,
          updatedAt,
        },
        create: {
          userId: critic.id,
          trackId: row.id,
          rating,
          swipeAction: rating >= 3 ? SwipeAction.LIKE : SwipeAction.DISLIKE,
          inLibrary: rating >= 4,
          updatedAt,
        },
      });
    }
  }

  // Biblioteca del usuario demo (semilla de Indagar + exclusiones de Explorar).
  for (let index = 0; index < DEMO_LIBRARY.length; index += 1) {
    const entry = DEMO_LIBRARY[index];
    if (!entry) continue;
    const externalId = buildExternalId(entry.artist, entry.title);
    const trackId = trackIds.get(externalId);
    if (!trackId) continue;

    await prisma.userInteraction.upsert({
      where: { userId_trackId: { userId: demo.id, trackId } },
      update: {
        rating: entry.rating,
        swipeAction: entry.swipe,
        inLibrary: entry.inLibrary,
        updatedAt: new Date(now - (index + 1) * day),
      },
      create: {
        userId: demo.id,
        trackId,
        rating: entry.rating,
        swipeAction: entry.swipe,
        inLibrary: entry.inLibrary,
        updatedAt: new Date(now - (index + 1) * day),
      },
    });
  }

  const [trackCount, interactionCount, userCount] = await Promise.all([
    prisma.track.count(),
    prisma.userInteraction.count(),
    prisma.user.count(),
  ]);

  console.log(`✅ Seed completo: ${trackCount} pistas, ${userCount} usuarios, ${interactionCount} interacciones.`);
  console.log(`   Demo: ${DEMO_EMAIL} / ${DEMO_PASSWORD} (o botón «Acceso Demo»).`);
}

main()
  .catch((error) => {
    console.error("❌ Seed fallido:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
