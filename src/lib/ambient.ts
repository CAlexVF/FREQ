/**
 * Luz ambiental del escenario: cada género propone una paleta, un ritmo de
 * pulso y una forma. No se analiza el audio (los previews vienen de CDNs
 * externos sin CORS), así que el "tempo" es una aproximación por familia.
 */

export type AmbientMood = "pulse" | "flow" | "drift";

export interface AmbientProfile {
  mood: AmbientMood;
  colors: [string, string, string];
  /** Segundos por latido/deriva: cuanto menor, más movido. */
  speed: number;
  /** 0..1: cuánta luz se permite. */
  intensity: number;
}

interface AmbientRule {
  pattern: RegExp;
  profile: AmbientProfile;
}

const RULES: AmbientRule[] = [
  {
    pattern: /(metal|hardcore|thrash|punk|grunge|hard rock|stoner)/i,
    profile: {
      mood: "pulse",
      colors: [
        "rgba(244, 63, 94, 0.55)",
        "rgba(249, 115, 22, 0.38)",
        "rgba(168, 85, 247, 0.26)",
      ],
      speed: 0.85,
      intensity: 1,
    },
  },
  {
    pattern: /(drum and bass|d\&b|dnb|dubstep|breakbeat|garage)/i,
    profile: {
      mood: "pulse",
      colors: [
        "rgba(34, 211, 238, 0.5)",
        "rgba(16, 185, 129, 0.42)",
        "rgba(99, 102, 241, 0.3)",
      ],
      speed: 0.75,
      intensity: 1,
    },
  },
  {
    pattern: /(electronic|electro|techno|house|edm|synthwave|industrial)/i,
    profile: {
      mood: "pulse",
      colors: [
        "rgba(34, 211, 238, 0.48)",
        "rgba(168, 85, 247, 0.45)",
        "rgba(244, 114, 182, 0.25)",
      ],
      speed: 0.95,
      intensity: 0.95,
    },
  },
  {
    pattern: /(hip.hop|rap|trap)/i,
    profile: {
      mood: "pulse",
      colors: [
        "rgba(245, 158, 11, 0.5)",
        "rgba(244, 63, 94, 0.35)",
        "rgba(139, 92, 246, 0.32)",
      ],
      speed: 1.05,
      intensity: 0.9,
    },
  },
  {
    pattern: /(ambient|new age|meditation|drone|downtempo|chill)/i,
    profile: {
      mood: "drift",
      colors: [
        "rgba(20, 184, 166, 0.4)",
        "rgba(59, 130, 246, 0.36)",
        "rgba(139, 92, 246, 0.24)",
      ],
      speed: 9,
      intensity: 0.8,
    },
  },
  {
    pattern: /(dream pop|shoegaze|trip.hop|slowcore|ballad|baladas|r&b|rnb|soul|soft rock)/i,
    profile: {
      mood: "drift",
      colors: [
        "rgba(236, 72, 153, 0.4)",
        "rgba(139, 92, 246, 0.38)",
        "rgba(251, 191, 36, 0.18)",
      ],
      speed: 8,
      intensity: 0.85,
    },
  },
  {
    pattern: /(jazz|blues|folk|acoustic|classical|orchestral|piano|lo.?fi|post.rock)/i,
    profile: {
      mood: "drift",
      colors: [
        "rgba(245, 158, 11, 0.34)",
        "rgba(16, 185, 129, 0.3)",
        "rgba(99, 102, 241, 0.2)",
      ],
      speed: 7,
      intensity: 0.75,
    },
  },
  {
    pattern: /(indie|britpop|pop|alternative|psychedelic|neo.psychedelia|art rock|new wave|synth.pop)/i,
    profile: {
      mood: "flow",
      colors: [
        "rgba(16, 185, 129, 0.4)",
        "rgba(56, 189, 248, 0.32)",
        "rgba(244, 114, 182, 0.22)",
      ],
      speed: 4,
      intensity: 0.75,
    },
  },
  {
    pattern: /(rock|garage|glam|funk|disco|reggae|ska|country|latin|world)/i,
    profile: {
      mood: "flow",
      colors: [
        "rgba(16, 185, 129, 0.38)",
        "rgba(99, 102, 241, 0.34)",
        "rgba(245, 158, 11, 0.2)",
      ],
      speed: 3.6,
      intensity: 0.8,
    },
  },
];

const DEFAULT_PROFILE: AmbientProfile = {
  mood: "flow",
  colors: [
    "rgba(16, 185, 129, 0.38)",
    "rgba(99, 102, 241, 0.34)",
    "rgba(245, 158, 11, 0.18)",
  ],
  speed: 4,
  intensity: 0.7,
};

/**
 * El género primario pesa el doble que los secundarios: "Trip-Hop, Downtempo,
 * Electronic" debe sonar a deriva, no a pista de baile. Empate: gana el orden
 * de la tabla (los perfiles más específicos están arriba).
 */
export function resolveAmbientProfile(genres: string[]): AmbientProfile {
  let best = DEFAULT_PROFILE;
  let bestScore = 0;

  genres.forEach((genre, index) => {
    const weight = index === 0 ? 2 : 1;
    for (const rule of RULES) {
      if (!rule.pattern.test(genre)) continue;
      if (weight > bestScore) {
        best = rule.profile;
        bestScore = weight;
      }
    }
  });

  return best;
}

/** Variación estable por pista: evita que dos canciones del mismo género se vean iguales. */
export function ambientSeed(key: string): number {
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) | 0;
  }
  return Math.abs(hash) % 360;
}
