import { z } from "zod";
export const roles = [
  "cliente",
  "titular",
  "proveedor",
  "taller",
  "acreedor",
] as const;
const optional = (limit: number) =>
  z
    .string()
    .trim()
    .max(limit)
    .transform((s) => s || null);
const person = z.object({
  nombre: z.string().trim().min(1).max(120),
  tipo: z.enum(["humana", "juridica"]),
  documento_fiscal: z
    .string()
    .trim()
    .regex(/^(?:[0-9]{11})?$/)
    .transform((s) => s || null),
  telefono: optional(40),
  localidad: optional(100),
  notas: optional(1000),
  roles: z.array(z.enum(roles)).min(1),
});
const identity = z.object({
  id: z.uuid(),
  version: z.coerce.number().int().positive(),
});
const reason = identity.extend({ motivo: z.string().trim().min(1).max(300) });
export const command = z.discriminatedUnion("accion", [
  person.extend({ accion: z.literal("crear") }),
  person.extend({ ...identity.shape, accion: z.literal("editar") }),
  reason.extend({ accion: z.literal("baja") }),
  reason.extend({ accion: z.literal("restaurar") }),
]);
export const result = z.object({
  permisos: z.array(z.string()),
  filas: z.array(
    person.extend({
      ...identity.shape,
      telefono: z.string().nullable(),
      localidad: z.string().nullable(),
      notas: z.string().nullable(),
      documento_fiscal: z.string().nullable(),
      delete_reason: z.string().nullable(),
      historial: z
        .array(
          z.object({
            autor: z.string(),
            accion: z.string(),
            created_at: z.string(),
            motivo: z.string().nullable(),
          }),
        )
        .nullable(),
    }),
  ),
});
export type Person = z.infer<typeof result>["filas"][number];
