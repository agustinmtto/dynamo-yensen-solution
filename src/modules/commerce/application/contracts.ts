import { z } from "zod";
import { amount } from "../../treasury/application/contracts";
const id = z.uuid(),
  fecha = z.iso.date(),
  version = z.coerce.number().int().positive();
const name = z.string().trim().min(1).max(120);
const money = z.string().regex(/^\d+\.\d{2}$/);
const option = z.object({ id, nombre: z.string() });
export const view = z.enum([
  "ventas",
  "cobro",
  "trabajo",
  "gasto",
  "credito",
  "agenda",
  "conciliar",
]);
export type View = z.infer<typeof view>;
export const directory = z.object({
  hoy: fecha,
  permisos: z.array(z.string()),
  personas: option.array().default([]),
  stock: option.extend({ version }).array().default([]),
  cuentas: option
    .extend({ tipo: z.enum(["caja", "banco"]) })
    .array()
    .default([]),
  cheques: option
    .extend({ tipo: z.enum(["propio", "tercero"]) })
    .array()
    .default([]),
  filas: z.array(
    option.extend({
      fecha,
      importe: money,
      version: version.optional(),
      saldo: money.nullish(),
      comision: money.nullish(),
      reservado: money.nullish(),
      por_recibir: money.nullish(),
      deuda_taller: money.nullish(),
      preparacion: money.nullish(),
      movimientos: option.array().nullish(),
    }),
  ),
});
export type Directory = z.infer<typeof directory>;
const payment = z.object({
  medio: z.enum(["efectivo", "transferencia", "permuta", "cheque"]),
  importe: amount,
  cuenta_id: id.optional(),
  cheque_id: id.optional(),
  destino: z.enum(["yensen", "titular"]).optional(),
  imputacion: z.enum(["automatica", "titular", "comision"]).optional(),
  referencia: name.optional(),
  marca: name.max(60).optional(),
  modelo: name.max(100).optional(),
  patente: name.max(16).optional(),
});
const concept = { fecha, concepto: name, importe: amount };
const command = z.discriminatedUnion("accion", [
  z
    .object({
      accion: z.literal("venta"),
      fecha,
      ingreso_id: id,
      version,
      comprador_id: id.optional(),
      nuevo_comprador: name.optional(),
      precio_base: amount,
      modalidad_interes: z.enum(["fija", "porcentual"]),
      valor_interes: z
        .string()
        .regex(/^\d{1,14}([.,]\d{1,4})?$/)
        .transform((s) => s.replace(",", ".")),
      cantidad_cuotas: z.coerce.number().int().min(1).max(120).optional(),
      primer_vencimiento: fecha.optional(),
      anticipos: payment.array().max(20),
    })
    .refine((d) => !!d.comprador_id !== !!d.nuevo_comprador),
  z.object({ accion: z.literal("trabajo"), id, persona_id: id, ...concept }),
  z.object({
    accion: z.literal("gasto"),
    persona_id: id.optional(),
    categoria: name.max(80),
    ...concept,
  }),
  z.object({
    accion: z.literal("credito"),
    persona_id: id,
    vencimiento: fecha.optional(),
    ...concept,
  }),
  z.object({ accion: z.enum(["cargo_credito", "cargo_plan"]), id, ...concept }),
  z.object({
    accion: z.literal("conciliar"),
    id,
    version,
    cuenta_id: id,
    fecha,
    movimiento_id: id.optional(),
  }),
  payment.extend({
    accion: z.enum([
      "pagar_gasto",
      "pagar_trabajo",
      "pagar_credito",
      "desembolso",
      "cobro",
      "liquidacion",
    ]),
    id,
    fecha,
  }),
]);
export function parseCommand(form: FormData) {
  const values = Object.entries(Object.fromEntries(form)).filter(
    ([, v]) => v !== "",
  );
  const data = Object.fromEntries(values);
  const [ingreso_id, version] = String(data.unidad).split("/");
  const anticipos = form
    .getAll("linea")
    .map((line) =>
      Object.fromEntries(
        values
          .filter(([key]) => key.startsWith(line + "."))
          .map(([key, v]) => [key.slice(String(line).length + 1), v]),
      ),
    );
  return command.safeParse({
    ...data,
    ...(data.accion === "venta" ? { ingreso_id, version, anticipos } : {}),
  });
}
