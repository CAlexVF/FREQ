/**
 * Contratos compartidos entre la API y la interfaz.
 * Todas las rutas serializan pistas con esta forma exacta.
 */

export type SwipeActionValue = "LIKE" | "DISLIKE" | "NONE";

export type RankingPeriod = "day" | "month" | "year" | "all";

export interface UserInteractionDTO {
  swipeAction: SwipeActionValue;
  rating: number | null;
  inLibrary: boolean;
  updatedAt: string;
}

export interface TrackDTO {
  id: string;
  externalId: string;
  title: string;
  artist: string;
  album: string | null;
  releaseYear: number | null;
  coverUrl: string;
  previewUrl: string | null;
  youtubeVideoId: string | null;
  genres: string[];
  averageRating: number | null;
  ratingCount: number;
  userInteraction: UserInteractionDTO | null;
}

export interface TopTrackDTO extends TrackDTO {
  rank: number;
  average: number;
  votes: number;
  score: number;
}

export interface DigTrackDTO extends TrackDTO {
  /** Etiqueta transparente de recomendación. */
  reason: string;
}

/** Pista de la biblioteca lista para el lobby: añade cuándo se guardó. */
export interface LobbyTrackDTO extends TrackDTO {
  savedAt: string;
}

/** Dato externo (Wikipedia) sobre una pista. */
export interface TrackTriviaDTO {
  fact: string | null;
  source: { name: string; url: string } | null;
  about: string | null;
}

export interface AppUserDTO {
  id: string;
  username: string;
  email: string;
  invertSwipe: boolean;
}

/* ------------------------------- Respuestas ------------------------------- */

export interface ExploreResponse {
  tracks: TrackDTO[];
  generatedAt: string;
}

export interface DigResponse {
  coldStart: boolean;
  tracks: DigTrackDTO[];
  seedsCount: number;
  requiredSeeds: number;
  genres: string[];
}

export interface TopResponse {
  period: RankingPeriod;
  genre: string | null;
  globalAverage: number;
  genres: string[];
  tracks: TopTrackDTO[];
}

export interface LibraryResponse {
  items: TrackDTO[];
  genres: string[];
  total: number;
}

export interface SearchResponse {
  tracks: TrackDTO[];
  sources: string[];
}

export interface InteractionResponse {
  interaction: UserInteractionDTO;
  trackId: string;
  averageRating: number | null;
  ratingCount: number;
}

export interface MeResponse {
  user: AppUserDTO;
  stats: {
    library: number;
    rated: number;
    interactions: number;
  };
}
