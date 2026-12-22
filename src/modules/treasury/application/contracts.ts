import { z } from "zod";

const text = (max: number) => z.string().trim().min(1).max(max);
const optional = (max: number) => z.string().trim().max(max).optional();
const id = z.uuid();
const version = z.coerce.number().int().positive();
const motivo = text(300);
const fecha = z.iso.date();
export const amount = z
  .string()
  .trim()
  .regex(/^\d{1,16}([.,]\d{1,2})?$/)
  .refine((value) => /[1-9]/.test(value))
  .transform((value) => value.replace(",", "."));
const sentido = z.enum(["ingreso", "egreso"]);
const check = {
  numero: text(40)
    .regex(/^[a-zA-Z0-9 -]+$/)
    .refine((value) => /[a-zA-Z0-9]/.test(value)),
  importe: amount,
  vencimiento: fecha,
  emision: z.union([fecha, z.literal("")]).transform((value) => value || null),
};
export const command = z.discriminatedUnion("accion", [
  z
    .object({
      accion: z.literal("cuenta"),
      nombre: text(100),
      tipo: z.enum(["caja", "banco"]),
      banco: optional(100),
      referencia: optional(120),
    })
    .refine((v) => (v.tipo === "banco") === !!v.banco),
  z.object({
    accion: z.enum(["baja", "restaurar"]),
    cuenta_id: id,
    version,
    motivo,
  }),
  z.object({
    accion: z.enum(["apertura", "ajuste", "bancario"]),
    cuenta_id: id,
    fecha,
    importe: amount,
    sentido,
    motivo,
  }),
  z.object({ accion: z.literal("revertir"), id, fecha, motivo }),
  z.object({
    accion: z.literal("propio"),
    ...check,
    cuenta_id: id,
    beneficiario: optional(120),
  }),
  z.object({
    accion: z.literal("tercero"),
    ...check,
    banco: text(100),
    librador: text(120),
    recibido_de: optional(120),
  }),
  z.object({
    accion: z.enum(["depositar", "entregar", "anular"]),
    id,
    version,
    motivo,
  }),
]);
const nullable = z.string().nullable();
const money = z.string().regex(/^-?\d+\.\d{2}$/);
export const book = z.object({
  hoy: fecha,
  permisos: z.array(z.string()),
  cuentas: z.array(
    z.object({
      id,
      nombre: z.string(),
      tipo: z.enum(["caja", "banco"]),
      banco: nullable,
      referencia: nullable,
      version,
      motivo: nullable,
      saldo: money,
      permite_apertura: z.boolean(),
    }),
  ),
  movimientos: z.array(
    z.object({
      id,
      cuenta_id: id,
      cuenta: z.string(),
      fecha,
      sentido,
      importe: money,
      clase: z.enum([
        "apertura",
        "ajuste",
        "bancario",
        "operacion",
        "reversion",
      ]),
      detalle: z.string(),
      reversa_de_id: id.nullable(),
      revertido_por: id.nullable(),
      autor: z.string(),
      reversible: z.boolean(),
    }),
  ),
  cheques: z.array(
    z.object({
      id,
      tipo: z.enum(["propio", "tercero"]),
      numero: z.string(),
      banco: z.string(),
      librador: nullable,
      cuenta: nullable,
      recibido_de: nullable,
      beneficiario: nullable,
      importe: money,
      emision: fecha.nullable(),
      vencimiento: fecha,
      estado: z.enum([
        "emitido",
        "cartera",
        "entregado",
        "depositado",
        "cobrado",
        "debitado",
        "anulado",
      ]),
      version,
      eventos: z.array(
        z.object({
          estado: z.string(),
          fecha: z.string(),
          autor: z.string(),
          motivo: nullable,
        }),
      ),
    }),
  ),
});
export type Book = z.infer<typeof book>;
export function ars(value: string) {
  const [units, cents] = value.split(".");
  return (
    "ARS " +
    BigInt(units)
      .toLocaleString("es-AR")
      .replace(/^0$/, value.startsWith("-") ? "-0" : "0") +
    "," +
    cents
  );
}
