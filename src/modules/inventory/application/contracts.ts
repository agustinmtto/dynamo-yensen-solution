import { z } from "zod";
const nullable = (n: number) =>
  z
    .string()
    .trim()
    .max(n)
    .nullish()
    .transform((s) => s || null);
const integer = (min: number, max: number) =>
  z.preprocess(
    (x) => (x === "" || x === undefined ? null : x),
    z.coerce.number().int().min(min).max(max).nullable(),
  );
const amount = z
  .string()
  .trim()
  .regex(/^\d{1,16}([.,]\d{1,2})?$/)
  .transform((v) => v.replace(",", "."));
const optionalDate = z
  .union([z.iso.date(), z.literal("")])
  .optional()
  .transform((v) => v || null);
const details = z.object({
  km: integer(0, 2147483647),
  color: nullable(50),
  nota_interna: nullable(1000),
});
const vehicle = z.object({
  marca: z.string().trim().min(1).max(60),
  modelo: z.string().trim().min(1).max(100),
  patente: nullable(16),
  chasis: nullable(32),
  version_modelo: nullable(100),
  anio: integer(1886, 2200),
  carroceria: nullable(50),
  combustible: nullable(50),
  caja: nullable(50),
});
const version = z.coerce.number().int().positive();
const target = z.object({ id: z.uuid(), version });
const reason = z.string().trim().min(1).max(300);
const intake = z.object({
  accion: z.literal("ingresar"),
  fecha_ingreso: z.iso.date(),
  ...details.shape,
});
const terms = z.discriminatedUnion("tipo", [
  z.object({
    tipo: z.literal("propio"),
    costo_ingreso: z
      .union([amount, z.literal("")])
      .optional()
      .transform((v) => v || null),
  }),
  z.object({
    tipo: z.literal("mandato"),
    titular_id: z.uuid(),
    desde: z.iso.date(),
    hasta: z.preprocess((v) => v || undefined, z.iso.date().optional()),
    precio_acordado: amount,
    tipo_comision: z.enum(["fija", "porcentual"]),
    valor_comision: z
      .string()
      .trim()
      .regex(/^\d{1,14}([.,]\d{1,4})?$/)
      .transform((v) => v.replace(",", ".")),
    referencia: nullable(250),
  }),
]);
const entry = intake
  .and(z.union([z.object({ vehiculo_id: z.uuid() }), vehicle]))
  .and(terms);
export const command = z.union([
  entry,
  target.extend({
    accion: z.literal("editar"),
    ...vehicle.shape,
    ...details.shape,
  }),
  target.extend({
    accion: z.literal("reservar"),
    persona_id: z
      .union([z.uuid(), z.literal("")])
      .optional()
      .transform((v) => v || null),
    vencimiento: optionalDate,
  }),
  target.extend({ accion: z.enum(["liberar", "preparacion", "disponible"]) }),
  target.extend({ accion: z.literal("retirar"), motivo: reason }),
  z.object({
    accion: z.enum(["baja", "restaurar"]),
    vehiculo_id: z.uuid(),
    version,
    motivo: reason,
  }),
  target.extend({
    accion: z.enum(["ocultar_pdf", "restaurar_pdf"]),
    documento_id: z.uuid(),
    motivo: reason,
  }),
  target.extend({ accion: z.literal("adjuntar"), mandato_id: z.uuid() }),
]);
const text = z.string().nullable();
const row = z.object({
  id: z.uuid(),
  version: z.number(),
  vehiculo_id: z.uuid(),
  version_vehiculo: z.number(),
  libre: z.boolean(),
  tipo: z.enum(["propio", "mandato"]),
  estado: z.enum(["preparacion", "disponible", "retirado", "vendido"]),
  fecha_ingreso: z.string(),
  fecha_salida: text,
  marca: z.string(),
  modelo: z.string(),
  version_modelo: text,
  anio: z.number().nullable(),
  chasis: text,
  patente: text,
  carroceria: text,
  combustible: text,
  caja: text,
  km: z.number().nullable(),
  color: text,
  costo_ingreso: text,
  nota_interna: text,
  reserva: z.object({ hasta: text, comprador: text }).nullable(),
  mandato: z
    .object({
      id: z.uuid(),
      desde: z.string(),
      hasta: z.string().nullable(),
      estado: z.string(),
      titular: text,
      precio: text,
      comision: text,
      modalidad: text,
      referencia: text,
    })
    .nullable(),
  documentos: z.array(
    z.object({ id: z.uuid(), nombre: z.string(), ruta: text }),
  ),
});
export const stock = z.object({
  permisos: z.array(z.string()),
  hoy: z.iso.date(),
  filas: z.array(row),
});
export const contacts = z.array(
  z.object({
    id: z.uuid(),
    nombre: z.string(),
    localidad: text,
    rol: z.enum(["cliente", "titular"]),
  }),
);
export type Unit = z.infer<typeof row>;
export type Contact = z.infer<typeof contacts>[number];
