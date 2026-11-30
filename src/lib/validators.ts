import { z } from "zod";

const emailField = z
  .string()
  .trim()
  .min(3, "Introduce tu email")
  .email("Introduce un email válido")
  .transform((value) => value.toLowerCase());

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Introduce tu contraseña"),
});

export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Mínimo 3 caracteres")
    .max(24, "Máximo 24 caracteres")
    .regex(/^[a-zA-Z0-9_.-]+$/, "Solo letras, números, punto, guion o guion bajo"),
  email: emailField,
  password: z.string().min(8, "Mínimo 8 caracteres").max(72, "Máximo 72 caracteres"),
});

export const swipeActionSchema = z.enum(["LIKE", "DISLIKE", "NONE"]);

export const interactionSchema = z
  .object({
    trackId: z.string().uuid("No encontramos esa canción"),
    swipeAction: swipeActionSchema.optional(),
    rating: z
      .number()
      .min(0.5, "La nota mínima es 0.5")
      .max(5, "La nota máxima es 5.0")
      .multipleOf(0.5, "Incrementos de 0.5")
      .nullable()
      .optional(),
    inLibrary: z.boolean().optional(),
  })
  .refine((value) => value.swipeAction !== undefined || value.rating !== undefined || value.inLibrary !== undefined, {
    message: "Faltan datos para guardar el cambio",
  });

export const meUpdateSchema = z.object({
  invertSwipe: z.boolean(),
});

export const topQuerySchema = z.object({
  period: z.enum(["day", "month", "year", "all"]).catch("month"),
  genre: z.string().trim().min(1).max(60).optional(),
});

export const libraryQuerySchema = z.object({
  genre: z.string().trim().min(1).max(60).optional(),
  sort: z.enum(["recent", "rating", "title"]).catch("recent"),
});

export const searchQuerySchema = z.object({
  q: z.string().trim().min(2, "Escribe al menos 2 caracteres").max(80),
  limit: z.coerce.number().int().min(1).max(30).catch(15),
});

export type InteractionInput = z.infer<typeof interactionSchema>;
