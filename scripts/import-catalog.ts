/**
 * FREQ — importador de catálogo
 *
 * Trae pistas reales desde la base pública de iTunes (sin clave): título,
 * artista, álbum, año, carátula 600×600, preview de 30 s y género.
 *
 * - Lista curada de artistas agrupados por género, para que el catálogo tenga
 *   la misma mezcla que el resto de la app (rock, metal, electrónica, hip-hop,
 *   jazz, soul, latin, ambient…).
 * - Deduplica por `externalId` (slug artista–título), así que es idempotente:
 *   se puede relanzar y solo añade lo que falte.
 * - Respeta el límite de iTunes (~20 llamadas/min) con 3 s entre búsquedas.
 * - Guarda un checkpoint en `scripts/.import-state.json` para reanudar.
 *
 * Uso: `npm run db:import`  (o `npx tsx scripts/import-catalog.ts`)
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/* --------------------------- Entorno antes de Prisma --------------------------- */

const ENV_PATH = path.join(process.cwd(), ".env");
if (!process.env.DATABASE_URL && existsSync(ENV_PATH)) process.loadEnvFile(ENV_PATH);

const STATE_PATH = path.join(process.cwd(), "scripts", ".import-state.json");

/* -------------------------------- Configuración ------------------------------- */

const ITUNES_SEARCH = "https://itunes.apple.com/search";
/** Máximo de pistas por artista: variedad en vez de una discografía entera. */
const PER_ARTIST_LIMIT = 14;
/** ~20 llamadas por minuto (límite público de iTunes). */
const REQUEST_DELAY_MS = 3000;
const REQUEST_TIMEOUT_MS = 12000;

/** Resultados de karaoke/tributo que iTunes colará en algunas búsquedas. */
const BLOCKED = /karaoke|tribute|made famous|in the style of|originally performed|cover version|lullaby rendition/i;

/* ---------------------------------- Catálogo ---------------------------------- */

const GENRE_GROUPS: Array<{ genre: string; artists: string[] }> = [
  {
    genre: "Alternative Rock",
    artists: [
      "Radiohead", "Nirvana", "Pixies", "The Smashing Pumpkins", "Pearl Jam",
      "Soundgarden", "Alice in Chains", "Stone Temple Pilots", "Foo Fighters",
      "Weezer", "Beck", "Modest Mouse", "Cage the Elephant", "The White Stripes",
      "The Black Keys", "Queens of the Stone Age", "Muse", "Placebo", "Creed",
      "Live", "Bush", "Silverchair", "Feeder", "Ash",
    ],
  },
  {
    genre: "Indie Rock",
    artists: [
      "Arctic Monkeys", "The Strokes", "Interpol", "The Killers", "Franz Ferdinand",
      "The National", "Arcade Fire", "Vampire Weekend", "LCD Soundsystem", "Bloc Party",
      "Editors", "Foals", "Two Door Cinema Club", "Alt-J", "Gorillaz", "Blur",
      "Oasis", "Pulp", "Suede", "The Verve", "Kasabian", "Elbow", "Death Cab for Cutie",
      "Fleet Foxes", "Bon Iver", "Sufjan Stevens", "Phoebe Bridgers", "Big Thief",
      "Mitski", "Japanese Breakfast", "Car Seat Headrest", "Alvvays", "Wallows",
    ],
  },
  {
    genre: "Grunge",
    artists: ["Mudhoney", "Hole", "L7", "Screaming Trees", "Temple of the Dog", "Mad Season"],
  },
  {
    genre: "Post-Punk",
    artists: [
      "Joy Division", "New Order", "The Cure", "Bauhaus", "Siouxsie and the Banshees",
      "The Smiths", "The Jesus and Mary Chain", "Echo & the Bunnymen", "Gang of Four",
      "Killing Joke", "Fontaines D.C.", "IDLES", "Shame", "Squid", "Wire", "The Fall",
      "Magazine", "Public Image Ltd.", "The Chameleons", "Death in June",
    ],
  },
  {
    genre: "New Wave",
    artists: [
      "Depeche Mode", "Duran Duran", "Tears for Fears", "a-ha", "Pet Shop Boys",
      "The Human League", "Eurythmics", "Blondie", "Talking Heads", "Gary Numan",
      "Soft Cell", "A Flock of Seagulls", "Simple Minds", "Orchestral Manoeuvres in the Dark",
      "Yazoo", "Kraftwerk", "The B-52's", "The Cars", "INXS", "The Police",
    ],
  },
  {
    genre: "Shoegaze",
    artists: [
      "My Bloody Valentine", "Slowdive", "Ride", "Lush", "Chapterhouse", "Cocteau Twins",
      "DIIV", "Nothing", "Whirr", "Drop Nineteens", "Ringo Deathstarr", "Beach House",
    ],
  },
  {
    genre: "Dream Pop",
    artists: ["Mazzy Star", "Cigarettes After Sex", "Men I Trust", "Beach Fossils", "Wild Nothing", "Real Estate"],
  },
  {
    genre: "Trip-Hop",
    artists: [
      "Massive Attack", "Portishead", "Tricky", "Sneaker Pimps", "UNKLE", "Morcheeba",
      "Lamb", "Air", "Bonobo", "Zero 7", "Thievery Corporation", "Nightmares on Wax",
    ],
  },
  {
    genre: "Electronic",
    artists: [
      "Daft Punk", "Aphex Twin", "Boards of Canada", "Burial", "Four Tet", "Jamie xx",
      "Fred again..", "Flume", "ODESZA", "Justice", "The Chemical Brothers", "The Prodigy",
      "Fatboy Slim", "Moby", "Röyksopp", "Disclosure", "Bicep", "Floating Points",
      "Jon Hopkins", "Brian Eno", "Tycho", "Com Truise", "Deadmau5", "Calvin Harris",
      "Caribou", "Mount Kimbie", "Moderat", "Nicolas Jaar", "Peggy Gou", "Charlotte de Witte",
      "Richie Hawtin", "Jeff Mills", "Maceo Plex", "Boris Brejcha",
    ],
  },
  {
    genre: "Ambient",
    artists: [
      "Nils Frahm", "Max Richter", "Ólafur Arnalds", "Ludovico Einaudi", "Hania Rani",
      "Ryuichi Sakamoto", "Sigur Rós", "Explosions in the Sky", "Mogwai", "Hammock",
      "This Will Destroy You", "Godspeed You! Black Emperor", "Erik Satie", "Hiroshi Yoshimura",
    ],
  },
  {
    genre: "Synthwave",
    artists: [
      "Kavinsky", "The Midnight", "Gunship", "Perturbator", "Carpenter Brut", "Vangelis",
      "FM-84", "Timecop1983", "Trevor Something", "Dance with the Dead", "Magic Sword",
    ],
  },
  {
    genre: "Drum and Bass",
    artists: ["Pendulum", "Chase & Status", "Sub Focus", "Noisia", "Netsky", "High Contrast", "Camo & Krooked"],
  },
  {
    genre: "Dubstep",
    artists: ["Skrillex", "Knife Party", "Zomboy", "Excision", "Flux Pavilion", "Rusko", "Benga"],
  },
  {
    genre: "Heavy Metal",
    artists: [
      "Metallica", "Iron Maiden", "Black Sabbath", "Judas Priest", "Motörhead", "Slayer",
      "Megadeth", "Anthrax", "Pantera", "Sepultura", "Slipknot", "Korn", "Deftones",
      "System of a Down", "Tool", "Rammstein", "Opeth", "Gojira", "Mastodon", "Lamb of God",
      "Trivium", "Avenged Sevenfold", "Dream Theater", "Meshuggah", "Periphery", "Children of Bodom",
      "In Flames", "Arch Enemy", "Dimmu Borgir", "Cannibal Corpse",
    ],
  },
  {
    genre: "Punk Rock",
    artists: [
      "Ramones", "The Clash", "Sex Pistols", "Green Day", "Blink-182", "The Offspring",
      "Sum 41", "My Chemical Romance", "Fall Out Boy", "Paramore", "Jimmy Eat World",
      "Rise Against", "NOFX", "Bad Religion", "Pennywise", "Fugazi", "Minor Threat",
    ],
  },
  {
    genre: "Hip-Hop",
    artists: [
      "Kendrick Lamar", "J. Cole", "Drake", "Kanye West", "Jay-Z", "Nas",
      "The Notorious B.I.G.", "2Pac", "Wu-Tang Clan", "A Tribe Called Quest", "Outkast",
      "Missy Elliott", "Lauryn Hill", "Tyler, The Creator", "Childish Gambino",
      "Travis Scott", "Denzel Curry", "Little Simz", "J Dilla", "MF DOOM", "Mac Miller",
      "Nujabes", "Mos Def", "Common", "De La Soul", "Digable Planets", "Earl Sweatshirt",
      "JPEGMAFIA", "Freddie Gibbs", "Pusha T", "Vince Staples", "Danny Brown", "Run the Jewels",
    ],
  },
  {
    genre: "Alternative R&B",
    artists: [
      "Frank Ocean", "The Weeknd", "SZA", "Anderson .Paak", "Erykah Badu", "D'Angelo",
      "Maxwell", "Jill Scott", "Daniel Caesar", "H.E.R.", "Brent Faiyaz", "Steve Lacy",
      "Jorja Smith", "Cleo Sol", "Sampha", "James Blake", "Miguel", "Usher", "Alicia Keys",
      "Beyoncé", "Rihanna",
    ],
  },
  {
    genre: "Pop",
    artists: [
      "Michael Jackson", "Prince", "Madonna", "Whitney Houston", "Mariah Carey", "Lady Gaga",
      "Dua Lipa", "Ariana Grande", "Harry Styles", "Billie Eilish", "Taylor Swift",
      "Olivia Rodrigo", "Lorde", "Charli XCX", "Carly Rae Jepsen", "Robyn", "ABBA",
      "Queen", "Elton John", "David Bowie", "Kate Bush", "Fleetwood Mac", "George Michael",
      "Cyndi Lauper", "Kylie Minogue", "Britney Spears", "Sabrina Carpenter", "Chappell Roan",
      "Gracie Abrams", "Tate McRae", "Troye Sivan", "Laufey",
    ],
  },
  {
    genre: "Soul",
    artists: [
      "Stevie Wonder", "Marvin Gaye", "Al Green", "Sam Cooke", "Otis Redding",
      "Aretha Franklin", "Nina Simone", "Etta James", "Amy Winehouse", "Adele", "Sade",
      "Bill Withers", "Curtis Mayfield", "Isaac Hayes", "The Temptations", "The Supremes",
      "James Brown", "Luther Vandross", "Teddy Pendergrass", "Barry White", "Minnie Riperton",
    ],
  },
  {
    genre: "Funk",
    artists: [
      "Jamiroquai", "Earth, Wind & Fire", "Chic", "Rick James", "Parliament", "Funkadelic",
      "The Meters", "Vulfpeck", "Incognito", "Kool & the Gang", "Sly & the Family Stone",
      "Average White Band", "Tower of Power",
    ],
  },
  {
    genre: "Disco",
    artists: ["Donna Summer", "Bee Gees", "Gloria Gaynor", "Chaka Khan", "Diana Ross", "Sister Sledge", "KC and the Sunshine Band"],
  },
  {
    genre: "Jazz",
    artists: [
      "Miles Davis", "John Coltrane", "Bill Evans", "Thelonious Monk", "Charles Mingus",
      "Herbie Hancock", "Wayne Shorter", "Chet Baker", "Stan Getz", "Dave Brubeck",
      "Oscar Peterson", "Ella Fitzgerald", "Louis Armstrong", "Duke Ellington",
      "Count Basie", "Sonny Rollins", "Art Blakey", "Kamasi Washington", "Robert Glasper",
      "Esperanza Spalding", "Snarky Puppy", "BADBADNOTGOOD", "Billie Holiday",
      "Sarah Vaughan", "Dexter Gordon", "Lee Morgan", "Eric Dolphy",
    ],
  },
  {
    genre: "Bossa Nova",
    artists: [
      "Antônio Carlos Jobim", "João Gilberto", "Astrud Gilberto", "Caetano Veloso",
      "Gilberto Gil", "Gal Costa", "Jorge Ben Jor", "Sergio Mendes", "Cesária Évora",
      "Chico Buarque", "Elis Regina", "Milton Nascimento",
    ],
  },
  {
    genre: "Rock en Español",
    artists: [
      "Soda Stereo", "Gustavo Cerati", "Luis Alberto Spinetta", "Babasónicos",
      "Andrés Calamaro", "Charly García", "Fito Páez", "Los Fabulosos Cadillacs",
      "Café Tacvba", "Caifanes", "Zoé", "Natalia Lafourcade", "Julieta Venegas", "Maná",
      "Juanes", "Shakira", "Bomba Estéreo", "Los Jaivas", "Mon Laferte", "Silvio Rodríguez",
      "Mercedes Sosa", "Los Prisioneros", "Enanitos Verdes", "Héroes del Silencio",
      "Jarabe de Palo", "Bersuit Vergarabat", "Divididos", "Patricio Rey y sus Redonditos de Ricota",
    ],
  },
  {
    genre: "Latin Pop",
    artists: [
      "Bad Bunny", "Rosalía", "Karol G", "J Balvin", "Daddy Yankee", "Don Omar", "Ozuna",
      "Rauw Alejandro", "Peso Pluma", "Los Ángeles Azules", "Selena", "Juan Gabriel",
      "José José", "Vicente Fernández", "Marc Anthony", "Romeo Santos", "Feid",
      "Anuel AA", "Myke Towers", "Nicky Jam",
    ],
  },
  {
    genre: "Salsa",
    artists: ["Rubén Blades", "Willie Colón", "Héctor Lavoe", "Celia Cruz", "Fania All-Stars", "El Gran Combo", "Tito Puente"],
  },
  {
    genre: "Reggae",
    artists: [
      "Bob Marley", "Peter Tosh", "Jimmy Cliff", "Toots and the Maytals", "UB40",
      "Damian Marley", "Burning Spear", "Steel Pulse", "Inner Circle",
    ],
  },
  {
    genre: "Afrobeat",
    artists: ["Fela Kuti", "Burna Boy", "Wizkid", "Tems", "Rema", "Asake", "Tony Allen", "Seun Kuti"],
  },
  {
    genre: "Folk",
    artists: [
      "Bob Dylan", "Neil Young", "Joni Mitchell", "Leonard Cohen", "Nick Drake",
      "Jeff Buckley", "Elliott Smith", "Iron & Wine", "José González", "Damien Rice",
      "Glen Hansard", "The Lumineers", "Mumford & Sons", "Hozier", "Fleet Foxes",
      "First Aid Kit", "The Tallest Man on Earth", "Sufjan Stevens",
    ],
  },
  {
    genre: "Country",
    artists: [
      "Johnny Cash", "Willie Nelson", "Dolly Parton", "Chris Stapleton", "Kacey Musgraves",
      "Zach Bryan", "Tyler Childers", "Gillian Welch", "Sturgill Simpson", "Jason Isbell",
      "Townes Van Zandt", "Hank Williams", "Patsy Cline", "Emmylou Harris",
    ],
  },
];

/* --------------------------------- Utilidades --------------------------------- */

interface ImportTrack {
  externalId: string;
  title: string;
  artist: string;
  album: string | null;
  releaseYear: number | null;
  coverUrl: string;
  previewUrl: string;
  youtubeVideoId: null;
  genres: string[];
}

interface ITunesSong {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  releaseDate?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  primaryGenreName?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^the /, "");
}

/** El resultado pertenece al artista buscado (evita versiones de otros). */
function matchesArtist(resultArtist: string, query: string): boolean {
  const result = normalizeName(resultArtist);
  const target = normalizeName(query);
  if (!result || !target) return false;
  if (result === target) return true;
  return result.includes(target) || target.includes(result);
}

function loadState(): Set<string> {
  try {
    if (!existsSync(STATE_PATH)) return new Set();
    const parsed = JSON.parse(readFileSync(STATE_PATH, "utf8")) as { done?: string[] };
    return new Set(parsed.done ?? []);
  } catch {
    return new Set();
  }
}

function saveState(done: Set<string>): void {
  writeFileSync(STATE_PATH, JSON.stringify({ done: Array.from(done).sort() }, null, 2));
}

/* --------------------------------- Búsqueda ---------------------------------- */

async function searchArtist(artist: string): Promise<ITunesSong[]> {
  const url =
    `${ITUNES_SEARCH}?term=${encodeURIComponent(artist)}` +
    `&media=music&entity=song&attribute=artistTerm&limit=25&country=US`;

  const response = await fetch(url, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`iTunes respondió ${response.status}`);

  const payload = (await response.json()) as { results?: ITunesSong[] };
  return payload.results ?? [];
}

/* ----------------------------------- Main ------------------------------------ */

async function main(): Promise<void> {
  const { prisma } = await import("../src/lib/prisma");
  const { buildExternalId, unique } = await import("../src/lib/utils");

  const state = loadState();
  const pending: Array<{ artist: string; genre: string }> = [];
  const seenArtists = new Set<string>();

  for (const group of GENRE_GROUPS) {
    for (const artist of group.artists) {
      const key = normalizeName(artist);
      if (seenArtists.has(key)) continue;
      seenArtists.add(key);
      if (state.has(key)) continue;
      pending.push({ artist, genre: group.genre });
    }
  }

  const before = await prisma.track.count();
  console.log(`🎧 Importación de catálogo — ${pending.length} artistas pendientes (${state.size} ya hechos).`);
  console.log(`   Pistas actuales en la base: ${before}`);
  console.log(`   Ritmo: 1 búsqueda cada ${REQUEST_DELAY_MS / 1000}s (~20/min, límite de iTunes).\n`);

  let added = 0;
  let processed = 0;
  let failures = 0;

  for (const { artist, genre } of pending) {
    processed += 1;
    const label = `[${processed}/${pending.length}] ${artist}`;

    try {
      const results = await searchArtist(artist);
      const picked = new Map<string, ImportTrack>();

      for (const item of results) {
        const title = item.trackName?.trim();
        const artistName = item.artistName?.trim();
        const cover = item.artworkUrl100?.replace(/\d+x\d+bb/, "600x600bb");
        if (!title || !artistName || !cover) continue;
        if (!matchesArtist(artistName, artist)) continue;
        if (BLOCKED.test(title) || BLOCKED.test(item.collectionName ?? "")) continue;
        if (!item.previewUrl) continue;

        const externalId = buildExternalId(artistName, title);
        if (picked.has(externalId)) continue;

        const year = item.releaseDate ? new Date(item.releaseDate).getFullYear() : null;
        picked.set(externalId, {
          externalId,
          title,
          artist: artistName,
          album: item.collectionName?.trim() || null,
          releaseYear: Number.isFinite(year) ? year : null,
          coverUrl: cover,
          previewUrl: item.previewUrl,
          youtubeVideoId: null,
          genres: unique(
            [genre, item.primaryGenreName?.trim()].filter((value): value is string => Boolean(value)),
          ),
        });
      }

      const batch = Array.from(picked.values()).slice(0, PER_ARTIST_LIMIT);
      if (batch.length === 0) {
        console.log(`${label} → sin resultados utilizables`);
      } else {
        // Inserción masiva + dedupe: dos consultas por artista en vez de una
        // por pista (la importación es ~5× más rápida así).
        const existing = await prisma.track.findMany({
          where: { externalId: { in: batch.map((track) => track.externalId) } },
          select: { externalId: true },
        });
        const known = new Set(existing.map((row) => row.externalId));
        const fresh = batch.filter((track) => !known.has(track.externalId));
        if (fresh.length > 0) {
          await prisma.track.createMany({ data: fresh, skipDuplicates: true });
        }
        added += fresh.length;
        console.log(`${label} → ${fresh.length} nuevas (${batch.length - fresh.length} ya existían)`);
      }

      state.add(normalizeName(artist));
      saveState(state);
    } catch (error) {
      failures += 1;
      console.log(`${label} → fallo: ${error instanceof Error ? error.message : String(error)}`);
    }

    if (processed < pending.length) await sleep(REQUEST_DELAY_MS);
  }

  const [after, artistCount] = await Promise.all([
    prisma.track.count(),
    prisma.track.findMany({ select: { artist: true }, distinct: ["artist"] }).then((rows) => rows.length),
  ]);

  console.log(`\n✅ Importación terminada: ${after} pistas (${after - before} nuevas), ${artistCount} artistas, ${failures} fallos.`);
  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error("❌ Importación interrumpida:", error);
  process.exitCode = 1;
});
