import type { Fields } from "../../business";
import type { Database } from "../../../src/server/database.types";

type Draft = { id?: string; rev?: number; v?: Fields; mandate?: Fields };
type Upload = { tamano_pdf?: number; pdf_id?: string; foto_id?: string };
type UnitData = Database["api"]["Functions"]["unidad_panel"]["Args"]["datos"];

// Ausente conserva el valor, vacío borra y cero es un valor explícito.
function nullable(value: Fields[string] | undefined) {
  return value === "" ? null : value;
}
function optional(value: Fields[string] | undefined) {
  return value === "" || value == null ? undefined : String(value);
}
export function agreementData({ id, rev, v = {} }: Draft, upload: Upload) {
  return {
    mandato_id: id,
    version: rev,
    version_titular: v.holderRev,
    telefono: v.phone,
    referencia: v.agreement,
    ...(["replacementTax", "date", "due", "agreedPrice", "commissionType", "commission"].some(k => k in v)
      ? { condiciones: {
          titular_documento: v.replacementTax,
          desde: v.date,
          hasta: nullable(v.due),
          precio_acordado: v.agreedPrice,
          tipo_comision: v.commissionType === undefined ? undefined : v.commissionType === "Porcentaje" ? "porcentual" : "fija",
          valor_comision: v.commission,
        } }
      : {}),
    ...upload,
  } satisfies UnitData;
}
export function unitData(d: Draft, { tamano_pdf, pdf_id, foto_id }: Upload) {
  const v = d.v ?? {},
    m = d.mandate ?? {};
  return {
    tamano_pdf,
    pdf_id,
    foto_id,
    id: d.id || undefined,
    ...(v.vehicleId && !d.id ? { vehiculo_id: v.vehicleId } : {}),
    version: d.rev,
    publicacion_id: v.adId,
    version_publicacion: v.adRev,
    descripcion: v.note,
    chasis: v.chassis,
    version_modelo: nullable(v.modelVersion),
    marca: v.brand,
    modelo: v.model,
    anio: v.year === "" ? null : optional(v.year),
    km: v.km === "" ? null : optional(v.km),
    color: nullable(v.color),
    patente: v.plate,
    caja: nullable(v.gear),
    combustible: nullable(v.fuel),
    carroceria: nullable(v.body),
    nota_interna: nullable(v.internal),
    tipo:
      v.entryType === undefined
        ? undefined
        : v.entryType === "Mandato de venta"
          ? "mandato"
          : "propio",
    costo_ingreso: v.opening === "" ? null : optional(v.opening),
    estado_panel: v.state,
    precio: v.price === "" ? null : optional(v.price),
    mandato: d.mandate,
    desde: m.date,
    hasta: m.due,
    precio_acordado: optional(m.agreedPrice),
    tipo_comision: m.commissionType === "Porcentaje" ? "porcentual" : "fija",
    valor_comision: optional(m.commission),
  } satisfies UnitData;
}
