# FREQ

Plataforma web de **descubrimiento, reproducción y calificación musical**: una mezcla entre
*Rate Your Music* y el gesto *swipe* de Tinder, con una interfaz oscura y editorial donde las
carátulas y los vídeos son los protagonistas. La portada es un **lobby sonoro** que reproduce
lo que ya guardaste.

---

## Funcionalidad

- **Lobby** (`/`) — suena tu biblioteca, una canción detrás de otra (avances de 30 s), con
  progreso, datos de la pista y un dato curioso de Wikipedia con enlace al artículo. Si la
  biblioteca está vacía, invita a guardar la primera canción en Explorar.
- **Explorar** (`/explorar`) — descubrimiento aleatorio, sin recomendaciones de por medio. Dos
  modos: **Una a una** (baraja deslizable) y **Todas** (cuadrícula). Excluye lo ya evaluado.
- **Indagar** (`/indagar`) — recomendaciones a partir de lo que guardaste o puntuaste, con el
  motivo visible en cada tarjeta («Porque te gustó…», «Suena a…», «Un cambio de aire…»). Si
  todavía no hay historial, muestra un estado de arranque en frío.
- **Top** (`/top`) — lo mejor votado **hoy / este mes / este año / siempre**, con filtro de
  género y **media bayesiana** (`score = (v/(v+m))·R + (m/(v+m))·C`, `m = 3`).
- **Mi Biblioteca** (`/library`) — filtro por género, orden por fecha, nota o título, cambio de
  estrellas al instante y eliminación de canciones.
- **Buscador global** (`⌘K` / `Ctrl+K`) — consulta la caché local y, cuando hace falta, el
  catálogo público (iTunes, Deezer, Last.fm).
- **Ficha de canción** — reproductor de YouTube (*IFrame Player API*) con conmutador a *Modo
  Audio* (avance de 30 s con progreso), ficha técnica, géneros clicables, media comunitaria,
  **calificación de 0.5 a 5.0** y **swipe** con física de arrastre.
- **Acceso demo de 1 clic** en `/login`, sin registro previo.
- Perfil con **interruptor para invertir la dirección del swipe**.
- Atajos: `←` descartar · `→` guardar · `Space` play/pausa · `Esc` cerrar · `⌘K`/`Ctrl+K` buscador.

---

## Stack

| Capa | Tecnología |
| --- | --- |
| Framework | Next.js 15 (App Router) + React 19 + TypeScript estricto |
| UI | Tailwind CSS · Lucide React · Framer Motion |
| Datos | PostgreSQL (Supabase / Neon / local) + Prisma ORM |
| Validación | Zod (endpoints y formularios) |
| Auth | Auth.js / NextAuth v5 (credenciales + demo) |
| Música | Last.fm · YouTube Data API v3 · iTunes Search · Deezer Public API |
| Datos curiosos | Wikipedia REST API (resumen del artículo) |

---

## Arranque local

Requisitos: **Node.js 20+** y un PostgreSQL accesible (local, Supabase o Neon).

```bash
# 1. Dependencias
npm install

# 2. Variables de entorno
cp .env.example .env        # Windows: copy .env.example .env
#    → edita DATABASE_URL, DIRECT_URL y AUTH_SECRET

# 3. Esquema en la base de datos
npx prisma db push

# 4. Datos iniciales (catálogo, usuarios demo y votos comunitarios)
npx prisma db seed

# 5. Servidor de desarrollo
npm run dev
```

Abre <http://localhost:3000>: sin sesión te lleva a `/login`; con sesión, al Lobby.

Genera `AUTH_SECRET` con:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

### Credenciales

| Usuario | Email | Contraseña |
| --- | --- | --- |
| Demo | `demo@freq.app` | `freqdemo123` |
| Críticos del seed | `vera@freq.app`, `digger@freq.app`, `midnight@freq.app`, `lena@freq.app`, `ghost@freq.app` | `freqdemo123` |

El botón **«Probar demo»** crea o entra en el usuario demo sin escribir nada. El seed deja al
demo con 7 canciones en biblioteca, notas y un descarte para que **Indagar** funcione de
inmediato.

### Scripts

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | `prisma generate` + build de producción |
| `npm start` | Servidor de producción |
| `npm run typecheck` | TypeScript en modo estricto (`tsc --noEmit`) |
| `npm run db:push` | Sincroniza el esquema Prisma con la base de datos |
| `npm run db:seed` | Ejecuta `prisma/seed.ts` |
| `npm run db:import` | Importa catálogo desde el script `scripts/import-catalog.ts` (reanudable) |
| `npm run db:studio` | Prisma Studio |

---

## Variables de entorno

Ver `.env.example` para la lista comentada.

| Variable | Obligatoria | Uso |
| --- | --- | --- |
| `DATABASE_URL` | Sí | Cadena PostgreSQL del runtime (pooler en Supabase) |
| `DIRECT_URL` | Sí | Conexión directa para `db push`, migraciones y seed |
| `AUTH_SECRET` | Sí | Firma de sesiones de Auth.js |
| `AUTH_TRUST_HOST` | Recomendada (`true`) | Confiar en el host de despliegue (Vercel) |
| `LASTFM_API_KEY` | No | Similitud de pistas/artistas y etiquetas |
| `YOUTUBE_API_KEY` | No | Resolver el videoclip oficial cuando falta `youtubeVideoId` |
| `SEED_USE_ITUNES` | No (`true`) | Enriquecer el seed con carátulas HD y avances |

> **Sin claves externas la app funciona igual.** `src/lib/music-service.ts` cae automáticamente
> en **iTunes Search** y **Deezer** (públicas, sin API key) y, para lo demás, en la base de
> datos sembrada. Todas las pistas consultadas se cachean en PostgreSQL.

---

## Arquitectura

```text
src/
├── app/
│   ├── (auth)/login/page.tsx        # Credenciales + acceso demo
│   ├── (auth)/register/page.tsx
│   ├── api/
│   │   ├── auth/[...nextauth]/route.ts
│   │   ├── auth/register/route.ts   # Alta de usuario (bcrypt + Zod)
│   │   ├── discover/explore/route.ts
│   │   ├── discover/dig/route.ts
│   │   ├── tracks/top/route.ts
│   │   ├── tracks/search/route.ts
│   │   ├── interactions/route.ts    # POST swipe/rating/inLibrary · DELETE quitar
│   │   ├── library/route.ts
│   │   ├── me/route.ts              # Perfil + invertSwipe
│   │   └── trivia/route.ts          # Dato curioso de una pista (autenticado)
│   ├── explorar/page.tsx
│   ├── indagar/page.tsx
│   ├── top/page.tsx
│   ├── library/page.tsx
│   ├── layout.tsx                   # Proveedor global + luz ambiental
│   ├── globals.css
│   └── page.tsx                     # Lobby (portada)
├── components/
│   ├── navbar.tsx                   # 5 vistas, buscador global, menú de perfil
│   ├── lobby.tsx                    # Portada sonora + dato curioso
│   ├── ambient-stage.tsx            # Luz de fondo reactiva
│   ├── track-modal.tsx              # vídeo/audio + swipe + nota + teclado
│   ├── swipe-deck.tsx               # pila con Framer Motion
│   ├── star-rating.tsx              # medias estrellas 0.5–5.0
│   ├── track-card.tsx
│   ├── search-dialog.tsx
│   ├── explore-view.tsx · dig-view.tsx · top-view.tsx · library-view.tsx
│   ├── login-form.tsx · register-form.tsx
│   ├── app-provider.tsx · user-context.tsx
│   └── ui.tsx
├── lib/
│   ├── prisma.ts
│   ├── auth.ts
│   ├── music-service.ts             # Last.fm + YouTube + iTunes/Deezer + caché DB
│   ├── trivia.ts                    # Wikipedia + limpieza de texto + caché
│   ├── ambient.ts                   # Pulso y forma de la luz ambiental
│   ├── ranking.ts                   # media bayesiana + ventanas temporales
│   ├── tracks.ts                    # DTOs, agregados y claves foráneas de sesión
│   ├── validators.ts                # esquemas Zod
│   ├── require-user.ts
│   ├── client-api.ts
│   └── utils.ts
└── types/
    ├── music.ts
    └── next-auth.d.ts
```

### Modelo de datos

```prisma
enum SwipeAction { LIKE DISLIKE NONE }

model User { id, username @unique, email @unique, passwordHash, invertSwipe, createdAt }

model Track {
  id, externalId @unique, title, artist, album?, releaseYear?,
  coverUrl, previewUrl?, youtubeVideoId?, genres String[], createdAt
  @@index([artist]) @@index([title]) @@index([createdAt])
}

model UserInteraction {
  id, userId, trackId, swipeAction, rating Float?, inLibrary, updatedAt
  @@unique([userId, trackId])
  @@index([updatedAt, rating])   // rankings por ventana temporal
  @@index([userId, inLibrary])   // biblioteca por usuario
  @@index([trackId])
}
```

### Endpoints

| Método | Ruta | Notas |
| --- | --- | --- |
| `GET/POST` | `/api/auth/[...nextauth]` | Auth.js v5 |
| `POST` | `/api/auth/register` | Zod + bcrypt |
| `GET` | `/api/discover/explore` | Lote aleatorio sin interacciones previas |
| `GET` | `/api/discover/dig` | Cola de recomendaciones con `reason`; `coldStart` si no hay historial |
| `GET` | `/api/tracks/top?period=day\|month\|year\|all&genre=` | Media bayesiana |
| `GET` | `/api/tracks/search?q=` | Caché local + catálogo público (se persiste) |
| `GET` | `/api/trivia?trackId=` | Dato curioso de Wikipedia, con caché y limpieza de texto |
| `POST` | `/api/interactions` | `{ trackId, swipeAction?, rating?, inLibrary? }` |
| `DELETE` | `/api/interactions?trackId=` | Quitar de biblioteca |
| `GET` | `/api/library?genre=&sort=recent\|rating\|title` | Biblioteca del usuario |
| `GET/PATCH` | `/api/me` | Perfil, estadísticas e `invertSwipe` |

Todas las rutas privadas responden `401` sin sesión y validan el cuerpo con Zod.

---

## Despliegue en Vercel + Supabase

1. **Crea el proyecto en Supabase** → *Project Settings → Database*.
   - `DATABASE_URL`: **Connection Pooler** (Transaction, puerto `6543`) con
     `?pgbouncer=true&connection_limit=1&sslmode=require`. Es la URL del runtime.
   - `DIRECT_URL`: host **directo** (puerto `5432`). Solo la usan `prisma db push`,
     las migraciones y el seed.

   ```env
   DATABASE_URL="postgresql://postgres.[ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1&sslmode=require"
   DIRECT_URL="postgresql://postgres:[password]@db.[ref].supabase.co:5432/postgres"
   ```

   En local, apunta ambas variables a tu propio Postgres.

   > Si el host directo (`db.[ref].supabase.co`) no resuelve por DNS —habitual en
   > proyectos nuevos, que lo exponen solo por IPv6— usa el **Session Pooler**
   > como `DIRECT_URL`: `postgresql://postgres.[ref]:[password]@aws-1-[region].pooler.supabase.com:5432/postgres`.
   > Ese endpoint acepta DDL, así que `db push` y el seed funcionan igual.

2. **Aplica el esquema y el seed** desde tu máquina:

   ```bash
   npx prisma db push
   npx prisma db seed
   ```

3. **Importa el repositorio en Vercel** (framework detectado: Next.js; build
   `npm run build`, que ya ejecuta `prisma generate`).

4. **Variables de entorno en Vercel**:

   | Key | Valor |
   | --- | --- |
   | `DATABASE_URL` | Connection string del pooler (6543) de Supabase |
   | `DIRECT_URL` | Connection string directa (5432) de Supabase |
   | `AUTH_SECRET` | Secreto aleatorio de 32 bytes en base64 |
   | `AUTH_TRUST_HOST` | `true` |
   | `AUTH_URL` | `https://tu-dominio.vercel.app` |
   | `LASTFM_API_KEY`, `YOUTUBE_API_KEY` | Opcionales |

5. **Deploy**. Tras el primer despliegue, el botón demo funciona sin configuración extra
   (crea el usuario `demo@freq.app` si no existe).

> Nota: si prefieres historial de migraciones en lugar de `db push`, ejecuta
> `npx prisma migrate dev --name init` en local y luego `npx prisma migrate deploy` en CI/Vercel.

---

## Decisiones de diseño

- **`externalId` estable** (`hash(artista+título)` o ISRC) para que la caché nunca duplique pistas.
- **La sesión manda**: todas las consultas se filtran por `session.user.id`; nunca por IDs del
  cliente. El swipe invertido se aplica en la UI y el servidor recibe la acción explícita.
- **Ranking robusto**: la media bayesiana exige 3 votos (`m = 3`) antes de confiar plenamente en
  una media; `C` se recalcula con los votos del periodo seleccionado.
- **Caché en dos capas**: memoria (10 min, para ráfagas de búsqueda) y PostgreSQL (`Track`), con
  upserts que nunca sobreescriben metadatos aprendidos con valores vacíos.
- **Dato curioso con caché**: Wikipedia se consulta por la canción y, si no hay artículo, por el
  artista; los aciertos se guardan 24 h y los vacíos 5 min para no repetir llamadas.
- **Degradación limpia**: si Last.fm o YouTube no están configurados, el flujo no falla: la cola
  de Indagar usa afinidad por género/artista en base de datos y el modal cae a *Modo Audio*.
