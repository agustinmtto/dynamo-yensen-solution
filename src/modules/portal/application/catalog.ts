import { z } from "zod";

// Solo los campos de lectura que necesita la vidriera del prototipo.
export const catalog = z.array(
  z
    .object({
      id: z.string().min(1),
      name: z.string().trim().min(1),
      version: z
        .string()
        .nullish()
        .transform((value) => value ?? ""),
      year: z.number().int().nullable(),
      km: z.number().nonnegative().nullable(),
      price: z.number().nonnegative().nullable(),
      gear: z
        .string()
        .nullish()
        .transform((value) => value ?? ""),
      fuel: z
        .string()
        .nullish()
        .transform((value) => value ?? ""),
      state: z.literal("Disponible"),
      photo: z
        .string()
        .nullish()
        .transform((value) => value ?? undefined),
      gallery: z.array(z.string()).optional(),
      note: z
        .string()
        .nullish()
        .transform((value) => value ?? undefined),
    })
    .transform((unit) => ({ ...unit, tasks: [] })),
);
