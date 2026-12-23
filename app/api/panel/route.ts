import { agreementData, unitData } from "./inventory";
import { attachmentId } from "./attachment";
import { cents, decimal } from "../../ars";
import { day, dateLabel } from "../../model";
import sharp from "sharp";
import { z } from "zod";
import { sessionClient } from "../../../src/server/supabase";
import type { Json } from "../../../src/server/database.types";
import type { Fields } from "../../business";
import { listPages, paginatePanelList } from "../../gestion/listData";
import { book } from "../../../src/modules/treasury/application/contracts";

const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const denied = () => reply({ error: "Ingresá al panel." }, 401);
type Client = NonNullable<Awaited<ReturnType<typeof sessionClient>>>;
async function activeAccounts(client: Client) {
  const result = book.safeParse((await client.rpc("listar_caja", {})).data);
  return result.success
    ? result.data.cuentas
        .filter((a) => !a.motivo)
        .map(({ id, nombre, tipo, banco, version }) => ({ id, nombre, tipo, banco, version }))
    : [];
}
const fields = z.record(z.string(), z.union([z.string(), z.number()]));
const panelResponse = z.object({
  rows: z.array(z.object({
    id: z.uuid(), kind: z.string(), rev: z.number().int(),
    issue: z.string(), suggest: z.string(), v: fields,
  })),
  permissions: z.array(z.string()),
  creditors: z.array(z.object({ id: z.uuid(), name: z.string() })),
  anulables: z.record(z.uuid(), z.uuid()),
  vinculos: z.record(z.uuid(), fields),
});
async function read(client: Client) {
  const { data, error } = await client.rpc("panel");
  if (error || !data) return null;
  const parsed = panelResponse.safeParse(data);
  if (!parsed.success) return null;
  const { vinculos: relations, anulables: cancellations, ...store } = parsed.data;
  const files = await client.rpc("archivos_panel");
  const meta = z
    .object({
      documentos: z.record(z.uuid(), z.string()).nullable(),
      privadas: z.record(z.uuid(), z.uuid()).nullable(),
      fotos: z.record(z.uuid(), z.uuid()).nullable(),
    })
    .safeParse(files.data);
  if (!meta.success) return null;
  const checks = store.rows.some((r) => r.kind === "cheques")
    ? z
        .record(z.uuid(), z.record(z.string(), z.string()))
        .parse((await client.rpc("cheques_panel")).data)
    : {};
  for (const row of store.rows) {
    if (row.kind === "cheques" || row.kind === "cuentas")
      Object.assign(row.v, relations[row.id]);
    if (row.kind === "cuentas" && cancellations[row.id])
      row.v.cancelPayment = cancellations[row.id];
    if (row.kind === "cheques") Object.assign(row.v, checks[row.id]);
    const photo = meta.data.fotos?.[row.id],
      pdf = meta.data.documentos?.[row.id];
    if (photo && row.kind === "vehiculos")
      row.v.photo = "/api/catalogo/foto/" + photo;
    else if (row.kind === "vehiculos" && meta.data.privadas?.[row.id])
      row.v.photo = "/api/panel/foto/" + meta.data.privadas[row.id];
    if (row.kind === "cuentas" && typeof row.v.name === "string")
      row.v.name = row.v.name.replace(/^desembolso\b/i, "Crédito");
    if (pdf && row.kind === "mandatos")
      row.v.agreementFile = "/stock/documento?ruta=" + encodeURIComponent(pdf);
    if (
      [
        "pagos",
        "cuotas",
        "movimientos",
        "creditos",
        "gastos",
        "cheques",
      ].includes(row.kind)
    )
      row.v.libroReal = 1;
    if (row.kind === "vencimientos" && row.v.operation === "Pago de crédito")
      row.v.operation = "Pago del crédito";
    if (row.kind === "pagos" && row.v.method === "Permuta")
      row.v.method = "Vehículo recibido";
    if (row.v.entryType === "Mandato") row.v.entryType = "Mandato de venta";
    if (row.v.state === "Retirado") row.v.state = "Fuera de stock";
    if (row.v.commissionType === "Monto fijo")
      row.v.commissionType = "Importe fijo";
  }
  return store;
}
export async function GET(request: Request) {
  const client = await sessionClient();
  if (!client) return denied();
  const user = (await client.auth.getUser()).data.user;
  if (!user) return denied();
  if (request.headers.has("x-actor") && request.headers.get("x-actor") !== user.id) return denied();
  const receipt = request.headers.get("x-recibo");
  if (receipt !== null) {
    if (!z.uuid().safeParse(receipt).success) return reply({}, 400);
    const { data, error } = await client.rpc("peticion_confirmada", {
      p_clave: receipt,
    });
    return error || typeof data !== "boolean"
      ? reply({}, 503)
      : reply({ confirmed: data });
  }
  const params = new URL(request.url).searchParams;
  if (params.has("people")) {
    const page = Number(params.get("page") ?? "0");
    if (!Number.isInteger(page) || page < 0 || page > 100000)
      return reply({ error: "Página inválida." }, 400);
    const { data, error } = await client.rpc("listar_personas", {
      papelera: params.get("people") === "trash", pagina: page,
    });
    return error ? reply({ error: "No tenés permiso para consultar estas personas." }, 403) : reply(data);
  }
  if (params.has("list")) {
    const selection = z.object({
      list: z.enum(listPages),
      query: z.string().max(250),
      filter: z.string().max(250),
      page: z.coerce.number().int().min(0).max(100000),
    }).safeParse({
      list: params.get("list"), query: params.get("query") ?? "",
      filter: params.get("filter") ?? "", page: params.get("page") ?? "0",
    });
    if (!selection.success) return reply({ error: "Revisá la búsqueda y la página del listado." }, 400);
    const snapshot = await read(client);
    if (!snapshot) return denied();
    const { list, query, filter, page } = selection.data;
    return reply(paginatePanelList(snapshot.rows, list, query, filter, page));
  }
  const history = params.get("history");
  if (history !== null) {
    const id = z.uuid().safeParse(history);
    if (!id.success) return reply([], 400);
    const { data, error } = await client.rpc("historial_panel", {
      registro: id.data,
    });
    return reply(data ?? [], error ? 403 : 200);
  }
  const data = await read(client);
  return data
    ? reply({ ...data, actor: user.id, accounts: await activeAccounts(client) })
    : denied();
}
const money = z
  .union([z.number(), z.string()])
  .refine((v) => Number.isSafeInteger(cents(v)));
const input = z.object({
  action: z.string().optional(),
  release: z.boolean().optional(),
  paidNow: z.boolean().optional(),
  paidMethod: z.string().optional(),
  paidAccount: z.string().optional(),
  paidCheck: z.string().optional(),
  agreementFile: z.string().optional(),
  id: z.string().optional(),
  rev: z.number().optional(),
  kind: z.string().optional(),
  v: fields.optional(),
  mandate: fields.optional(),
  car: z.uuid().optional(),
  client: z.uuid().optional(),
  customer: fields.optional(),
  payments: fields.array().max(20).optional(),
  price: money.refine((v) => cents(v) > 0).optional(),
  date: z.string().optional(),
  installments: z.number().optional(),
  firstDue: z.string().optional(),
  interestMode: z.string().optional(),
  interestValue: money.optional(),
  account: z.string().optional(),
  amount: money.optional(),
  sale: z.uuid().optional(),
});
export async function POST(req: Request) {
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    req.headers.get("sec-fetch-site") === "cross-site" ||
    Number(req.headers.get("content-length")) > 2800000
  )
    return reply({}, 403);
  const client = await sessionClient(true);
  if (!client) return denied();
  const raw: unknown = await req.json().catch(() => null);
  const login = z
    .object({
      action: z.literal("login"),
      email: z.email(),
      key: z.string().min(1),
    })
    .safeParse(raw);
  if (login.success) {
    const { error } = await client.auth.signInWithPassword({
      email: login.data.email,
      password: login.data.key,
    });
    return error
      ? reply({ error: "Revisá el correo y la clave de acceso." }, 401)
      : reply({});
  }
  const user = (await client.auth.getUser()).data.user;
  if (!user) return denied();
  if (req.headers.has("x-actor") && req.headers.get("x-actor") !== user.id)
    return reply({ error: "Cambió la sesión. Volvé a abrir Gestión." }, 409);
  const parsed = input.safeParse(raw);
  if (!parsed.success) return reply({ error: "Revisá los datos." }, 400);
  const d = parsed.data;
  if (d.action === "logout") {
    await client.auth.signOut({ scope: "local" });
    return reply({});
  }
  const key = z.uuid().safeParse(req.headers.get("x-peticion"));
  if (!key.success) return reply({ error: "Actualizá el panel." }, 400);
  if (
    d.action === "sale" &&
    (!d.price || d.payments?.some((p) => !(cents(p.amount) > 0)))
  )
    return reply({ error: "Revisá los importes de la venta." }, 400);
  const clave_peticion = key.data;
  const v = d.v ?? {},
    m = d.mandate ?? {};
  for (const value of [v.amount, v.price, v.opening, m.agreedPrice, m.commission]) {
    if (value !== undefined && value !== "" && !Number.isSafeInteger(cents(value)))
      return reply({ error: "Importe fuera de rango o con más de dos decimales." }, 400);
  }
  const args = (accion: string, datos: Json) => ({
    accion,
    datos,
    clave_peticion,
  });
  const error = (message: string) => reply({ error: message }, 409);
  const current = await read(client);
  if (!current) return denied();
  if (d.kind === "vehiculos") {
    if (v.vehicleId && (!z.uuid().safeParse(v.vehicleId).success || d.id ||
      !current.rows.some(r => r.kind === "vehiculos" && r.v.vehicleId === v.vehicleId &&
        ["Vendido", "Fuera de stock"].includes(String(r.v.state))) ||
      current.rows.some(r => r.kind === "vehiculos" && r.v.vehicleId === v.vehicleId &&
        !["Vendido", "Fuera de stock"].includes(String(r.v.state)))))
      return error("El vehículo ya tiene un ingreso abierto o su ficha cambió. Actualizá Vehículos antes de reingresar.");
    if (d.mandate) {
      if (!String(v.plate ?? "").trim()) return error("Indicá la patente de la unidad en mandato.");
      m.tax = String(m.tax ?? "").replace(/[\s-]/g, "");
      if (!/^\d{11}$/.test(m.tax)) return error("El CUIL/CUIT del titular debe tener 11 dígitos.");
    }
    if (v.entryType !== undefined && !["Propio", "Mandato de venta"].includes(String(v.entryType)))
      return error("Revisá el tipo de ingreso.");
    if (v.state === "Fuera de stock" &&
        (!d.id || d.agreementFile || d.mandate ||
         Object.keys(v).some(k => !["state", "withdrawalReason"].includes(k))))
      return error("Guardá los cambios de la ficha antes de retirar el vehículo.");
    if (m.note) return error("La nota del mandato no se admite. Usá la nota interna del ingreso.");
    if (d.mandate && (d.id || v.entryType !== "Mandato de venta"))
      return error("Revisá el mandato en su propia ficha.");
  }
  let tamano_pdf: number | undefined;
  let pdf_id: string | undefined;
  if (d.kind === "mandatos" && d.id) {
    if (Object.keys(v).some((name) => !["agreement", "phone", "holderRev", "replacementTax", "date", "due", "agreedPrice", "commissionType", "commission"].includes(name)))
      return error("Revisá los datos editables del mandato.");
    if (!d.agreementFile && !Object.keys(v).some(k => k !== "holderRev"))
      return error("No hay cambios para guardar.");
  }
  if (d.agreementFile) {
    if (!((d.kind === "mandatos" && d.id) ||
        (d.kind === "vehiculos" && !d.id && v.entryType === "Mandato de venta")))
      return error("Adjuntá el PDF en la ficha de un mandato.");
    if (
      !/^data:application\/pdf;base64,[a-zA-Z0-9+/]+=*$/.test(d.agreementFile)
    )
      return error("El acuerdo debe ser un PDF.");
    const pdf = Buffer.from(d.agreementFile.split(",")[1], "base64");
    if (
      pdf.length > 700000 ||
      !pdf.subarray(0, 5).equals(Buffer.from("%PDF-")) ||
      !pdf.subarray(-1024).includes("%%EOF")
    )
      return error("Revisá el PDF del acuerdo. El máximo es 700 KB.");
    tamano_pdf = pdf.length;
    pdf_id = attachmentId(user.id, clave_peticion, pdf);
    const upload = await client.storage
      .from("mandatos")
      .upload(pdf_id + "/" + pdf_id + ".pdf", pdf, {
        contentType: "application/pdf",
        upsert: false,
      });
    // Una colisión no confirma el guardado. La RPC verifica el objeto,
    // propietario, tamaño, tipo y clave antes de vincularlo.
    if (upload.error && upload.error.statusCode !== "409" && upload.error.status !== 409)
      return reply({ error: "No se pudo subir el acuerdo." }, 503);
  }
  let foto_id: string | undefined;
  if (d.kind === "vehiculos" && v.photo) {
    if (
      typeof v.photo !== "string" ||
      !v.photo.startsWith("data:image/webp;base64,")
    )
      return error("Formato de foto inválido.");
    const image = await sharp(Buffer.from(v.photo.split(",")[1], "base64"), {
      limitInputPixels: 16000000,
    })
      .webp()
      .toBuffer()
      .catch(() => null);
    if (!image || image.length > 1200000)
      return error("Revisá el tamaño de la imagen.");
    foto_id = attachmentId(user.id, clave_peticion, image);
    const upload = await client.storage
      .from("anuncios")
      .upload(foto_id + ".webp", image, {
        upsert: false,
        contentType: "image/webp",
      });
    if (upload.error && upload.error.statusCode !== "409" && upload.error.status !== 409)
      return reply({ error: "No se pudo subir la foto." }, 503);
  }
  const original = current.rows.find((r) => r.id === (d.car || d.id));
  const optional = (x: unknown) =>
    x === "" || x == null ? undefined : String(x);
  const amount = (x: unknown) => (cents(x) > 0 ? decimal(cents(x)) : undefined);
  if (d.action === "cancelPayment" || d.action === "reverse") {
    const required =
      d.action === "reverse"
        ? ["caja.ver", "caja.ajustar"]
        : ["caja.ver", "comercio.ver", "pagos.anular"];
    if (!required.every((p) => current.permissions?.includes(p)))
      return reply({ error: "Sin permiso para esta operación." }, 403);
    if (
      !d.id ||
      original?.kind !== "cuentas" ||
      typeof v.reason !== "string" ||
      !v.reason.trim() ||
      v.reason.length > 300
    )
      return error("Indicá un movimiento y el motivo de la corrección.");
    if (d.action === "cancelPayment" && !original.v.cancelPayment)
      return error("Este pago no admite anulación simple.");
  }
  if (d.kind === "creditos" && (v.category || v.note))
    return error("El crédito no admite categoría ni observaciones. Actualizá la ficha.");
  if (d.kind === "cuotas" || d.kind === "vencimientos") {
    if (v.status !== "Registrado" || (!d.id && v.due))
      return error("Los vencimientos se generan con la venta o el crédito.");
    if (d.id && (!original || original.kind !== d.kind || original.v.status !== "Programado" ||
      v.operation !== original.v.operation || v.plan !== original.v.plan ||
      v.credit !== original.v.credit || v.due !== original.v.due))
      return error("La cuota cambió. Revisá el saldo pendiente en Agenda.");
    if (v.method === "Cheque" && v.destination === "Titular" && !v.reference)
      return error("Indicá el número de cheque entregado al titular.");
  }
  if (d.kind === "movimientos" && !d.id && !current.rows.some((r) =>
    r.kind === "trabajos" && r.id === v.work && r.v.shop === v.shop))
    return error("Seleccioná un arreglo facturado del taller indicado.");
  if (d.kind === "cuentas" && !d.id &&
      (v.category !== "Saldo inicial" || v.operation !== "Ingreso"))
    return error("Solo se puede registrar el saldo inicial. Los demás movimientos se generan desde cada operación.");
  if (d.kind === "cheques" && v.status === "Anulado" &&
      (typeof v.reason !== "string" || !v.reason.trim() || v.reason.length > 300))
    return error("Indicá el motivo de anulación del cheque.");
  async function command(c: Client) {
    if (d.action === "deletePerson" || d.action === "restorePerson")
      return c.rpc("guardar_persona", args(d.action === "deletePerson" ? "baja" : "restaurar", {
        id: d.id, version: d.rev, motivo: v.reason,
      }));
    if (d.action === "editAccount")
      return c.rpc("operar_caja", args("editar_cuenta", {
        id: d.id, version: d.rev, nombre: v.name, banco: v.bank, motivo: "Edición de cuenta en Gestión"
      }));
    if (d.action === "cancelPayment")
      return c.rpc("anular_pago", {
        pago: String(original?.v.cancelPayment),
        clave_peticion,
        razon: String(v.reason).trim(),
      });
    if (
      d.action === "reverse" &&
      original?.kind === "cuentas" &&
      original.v.reversible === 1 &&
      typeof v.reason === "string" &&
      v.reason.trim()
    )
      return c.rpc(
        "operar_caja",
        args("revertir", {
          id: original.id,
          fecha: v.date,
          motivo: v.reason.trim(),
        }),
      );
    if (d.action === "reserve" && original)
      return c.rpc(
        "operar_stock",
        args(d.release ? "liberar" : "reservar", {
          id: d.id,
          version: d.rev,
        }),
      );
    if (
      d.action === "sale" ||
      d.action === "settleMandate" ||
      [
        "gastos",
        "creditos",
        "trabajos",
        "movimientos",
        "cuotas",
        "vencimientos",
        "cheques",
      ].includes(d.kind ?? "")
    ) {
      const accounts = await activeAccounts(c);
      const account = (id: unknown) => accounts.find((a) => a.id === id)?.id;
      if (!d.action) {
        const fecha =
          optional(v.date) ??
          new Intl.DateTimeFormat("sv-SE", {
            timeZone: "America/Argentina/Buenos_Aires",
          }).format(new Date());
        const importe = amount(v.amount);
        const method = d.paidNow
          ? d.paidMethod
          : d.kind === "creditos" && v.account
            ? accounts.find((a) => a.id === v.account)?.tipo === "caja"
              ? "Efectivo"
              : "Transferencia"
            : v.method;
        const medio = String(method ?? "Transferencia").toLowerCase();
        const pago = {
          medio,
          cuenta_id:
            medio === "cheque" || v.destination === "Titular"
              ? undefined
              : account(d.paidNow ? d.paidAccount : v.account),
          cheque_id: medio === "cheque" ? d.paidCheck || v.check : undefined,
        };
        if (d.kind === "cheques" && d.id && original?.kind === "cheques") {
          const previous = original.v;
          if (previous.status === v.status)
            return c.rpc("operar_caja", args("editar_cheque", {
              id: d.id, version: d.rev, motivo: "Edición de cheque en Gestión",
              numero: v.name, importe: importe ?? previous.amount,
              vencimiento: v.due ?? previous.due, emision: optional(v.date),
              banco: v.bank, librador: v.issuer, beneficiario: v.beneficiary, recibido_de: v.received,
            }));
          if (
            [
              "name",
              "amount",
              "category",
              "bank",
              "due",
              "account",
              "issuer",
              "received",
              "beneficiary",
              "date",
            ].some(
              (k) => v[k] != null && (k === "amount"
                ? cents(v[k]) !== cents(previous[k])
                : String(v[k]) !== String(previous[k] ?? "")),
            )
          )
            return null;
          const base = { id: d.id, version: d.rev };
          if (
            v.status === "Depositado" ||
            v.status === "Entregado" ||
            v.status === "Anulado"
          ) {
            const action =
              v.status === "Depositado"
                ? "depositar"
                : v.status === "Entregado"
                  ? "entregar"
                  : "anular";
            return c.rpc(
              "operar_caja",
              args(action, {
                ...base,
                motivo: action === "anular" ? optional(v.reason) : "Cambio de estado en Gestión · " + v.status,
              }),
            );
          }
          if (
            (v.status === "Cobrado" && previous.category === "Tercero") ||
            (v.status === "Debitado" && previous.category === "Propio")
          ) {
            return c.rpc(
              "operar_comercio",
              args("conciliar", {
                ...base,
                cuenta_id:
                  previous.category === "Propio"
                    ? account(previous.accountId)
                    : account(v.settlementAccount),
                fecha: v.settlementDate,
                movimiento_id: optional(v.settlementMovement),
              }),
            );
          }
          return null;
        }
        if (d.kind === "cheques" && !d.id)
          return c.rpc(
            "operar_caja",
            args(v.category === "Propio" ? "propio" : "tercero", {
              numero: v.name,
              importe,
              vencimiento: v.due,
              emision: optional(v.date),
              banco: v.bank,
              librador: v.issuer,
              cuenta_id: account(v.account),
              beneficiario: v.beneficiary,
              recibido_de: v.received,
            }),
          );
        if (
          ["gastos", "creditos", "trabajos"].includes(d.kind ?? "") &&
          !d.id
        ) {
          const accion =
            d.kind === "gastos"
              ? "gasto"
              : d.kind === "trabajos"
                ? "trabajo"
                : "credito";
          const paid =
            accion === "trabajo"
              ? d.paidNow
              : accion === "credito"
                ? !!v.account
                : !!method && method !== "Pendiente";
          return c.rpc(
            "confirmar_panel",
            args(accion, {
              concepto: v.name,
              fecha,
              importe,
              id: v.car,
              persona_id: accion === "credito" ? optional(v.creditor) : v.shop,
              nuevo_taller: accion === "trabajo" ? optional(v.newShop) : undefined,
              categoria: v.category,
              vencimiento: optional(v.due),
              pago: paid ? pago : undefined,
            }),
          );
        }
        if (
          d.kind === "gastos" &&
          d.id &&
          original?.kind === "gastos" &&
          importe &&
          medio !== "pendiente"
        )
          return c.rpc(
            "operar_comercio",
            args("pagar_gasto", { id: d.id, fecha, importe, ...pago }),
          );
        if (d.kind === "movimientos" && !d.id && v.work)
          return c.rpc(
            "operar_comercio",
            args("pagar_trabajo", { id: v.work, fecha, importe, ...pago }),
          );
        if (
          (d.kind === "cuotas" || d.kind === "vencimientos") &&
          v.status === "Registrado" &&
          (!original || original.v.status === "Programado")
        ) {
          const plan = d.kind === "cuotas",
            cargo = String(v.operation).startsWith("Cargo");
          return c.rpc(
            "operar_comercio",
            args(
              cargo
                ? plan
                  ? "cargo_plan"
                  : "cargo_credito"
                : plan
                  ? "cobro"
                  : "pagar_credito",
              {
                id: plan ? v.plan : v.credit,
                concepto: v.name || v.operation,
                referencia: optional(v.reference),
                fecha,
                importe,
                ...pago,
                destino: v.destination === "Titular" ? "titular" : "yensen",
                imputacion:
                  v.allocation === "Comisión"
                    ? "comision"
                    : v.allocation === "Fondos del titular"
                      ? "titular"
                      : "automatica",
              },
            ),
          );
        }
        return null;
      }
      if (d.action === "disburse" && original?.kind === "creditos") {
        const selected = accounts.find((a) => a.id === v.account);
        if (!selected) return null;
        return c.rpc("operar_comercio", args("desembolso", {
          id: original.id,
          cuenta_id: selected.id,
          medio: selected.tipo === "caja" ? "efectivo" : "transferencia",
          fecha: v.date,
          importe: amount(v.amount),
        }));
      }
      if (d.action === "settleMandate")
        return c.rpc(
          "operar_comercio",
          args("liquidacion", {
            id: d.sale,
            importe: amount(d.amount),
            fecha: d.date,
            medio:
              accounts.find((a) => a.id === d.account)?.tipo === "caja"
                ? "efectivo"
                : "transferencia",
            cuenta_id: accounts.find((a) => a.id === d.account)?.id,
          }),
        );
      if (d.action !== "sale") return null;
      const anticipos = (d.payments ?? []).map((p: Fields) => ({
        medio:
          p.method === "Vehículo recibido"
            ? "permuta"
            : String(p.method).toLowerCase(),
        importe: amount(p.amount),
        cuenta_id:
          p.destination === "Titular" ||
          !["Efectivo", "Transferencia"].includes(String(p.method))
            ? undefined
            : accounts.find(
                (a) =>
                  a.id === p.account &&
                  a.tipo === (p.method === "Efectivo" ? "caja" : "banco"),
              )?.id,
        destino: p.destination === "Titular" ? "titular" : "yensen",
        imputacion:
          p.allocation === "Comisión"
            ? "comision"
            : p.allocation === "Fondos del titular"
              ? "titular"
              : "automatica",
        marca: p.brand,
        modelo: p.model,
        patente: p.plate,
        referencia: p.method === "Cheque"
          ? p.checkNumber
          : ["Efectivo", "Transferencia"].includes(String(p.method))
            ? p.reference
            : undefined,
        numero: p.checkNumber,
        librador: p.issuer,
        banco: p.bank,
        vencimiento: p.due,
      }));
      const financed =
        BigInt(cents(d.price)) >
        anticipos.reduce((n, p) => n + BigInt(cents(p.importe)), 0n);
      return c.rpc(
        "confirmar_panel",
        args("venta", {
          ingreso_id: d.car,
          version: d.rev ?? original?.rev,
          comprador_id: d.client,
          nuevo_comprador: d.customer?.name,
          telefono: d.customer?.phone,
          localidad: d.customer?.city,
          documento: optional(d.customer?.tax),
          precio_base: amount(d.price),
          fecha: d.date,
          anticipos,
          cantidad_cuotas: financed ? d.installments : undefined,
          primer_vencimiento: financed ? d.firstDue : undefined,
          modalidad_interes:
            d.interestMode === "Porcentaje" ? "porcentual" : "fija",
          valor_interes: decimal(cents(d.interestValue ?? 0)),
        }),
      );
    }
    if (d.kind === "cuentas" && !d.id)
      return c.rpc("movimiento_panel", { clave: clave_peticion, datos: v });
    if (d.kind === "mandatos" && d.id)
      return c.rpc("acuerdo_panel", {
        clave: clave_peticion,
        datos: agreementData(d,{tamano_pdf,pdf_id}),
      });
    if (d.kind === "vehiculos") {
      if (v.state === "Fuera de stock" && original)
        return c.rpc(
          "operar_stock",
          args("retirar", {
            id: d.id,
            version: d.rev,
            motivo: v.withdrawalReason,
          }),
        );
      return c.rpc(tamano_pdf ? "acuerdo_panel" : "unidad_panel", {
        clave: clave_peticion,
        datos: unitData(d,{tamano_pdf,pdf_id,foto_id}),
      });
    }
    if (d.kind === "clientes" || d.kind === "mecanicos") {
      if (d.id)
        return c.rpc("editar_contacto", {
          clave: clave_peticion,
          datos: { ...v, id: d.id, version: d.rev },
        });
      return c.rpc(
        "guardar_persona",
        args("crear", {
          nombre: v.name,
          telefono: v.phone,
          notas: v.note,
          localidad: v.city,
          documento_fiscal: optional(v.tax),
          tipo: "humana",
          roles: [d.kind === "clientes" ? "cliente" : "taller"],
        }),
      );
    }
    return null;
  }
  const result = await command(client);
  if (!result)
    return error("Revisá si la ficha cambió y seleccioná una operación válida.");
  if (result.error) {
    const messages: Record<string, string> = {
      apertura_tardia: "La cuenta ya tiene actividad. No admite otro saldo inicial.",
      cheque_invalido: "El cheque ya fue utilizado o su estado no permite este pago. Elegí un cheque vigente.",
      categoria_credito: "Revisá los datos del crédito. La categoría no se admite.",
      cuenta_inactiva: "La cuenta está dada de baja. Elegí una cuenta activa.",
      cuenta_ocupada: "La cuenta tiene saldo o cheques pendientes. Resolvé esos movimientos antes de darla de baja.",
      editar_mandato_aparte: "Abrí la ficha de Mandatos para modificar el acuerdo.",
      fecha_operacion_invalida: "Indicá una fecha válida para la operación.",
      fecha_operacion_futura: "La fecha de la operación no puede ser futura. Hoy es " + dateLabel(day()) + ". Registrala cuando se realice.",
      fecha_anterior_obligacion: "La fecha debe ser igual o posterior a la fecha de la obligación original. Revisá la ficha.",
      fecha_anterior: "La fecha de la operación no puede ser anterior a la del registro original.",
      fecha_reserva: "El vencimiento de la reserva debe ser vigente y estar dentro del mandato, si corresponde.",
      fondos_insuficientes: "La fecha de liquidación debe ser posterior o igual a la venta y el importe no puede superar los fondos disponibles del titular.",
      imputacion_invalida: "La imputación excede el importe pendiente o no corresponde a la operación elegida.",
      mandato_vencido: "El mandato no está vigente en la fecha de venta. Actualizá el acuerdo antes de vender.",
      nota_no_admitida: "Guardá la observación en la nota interna del ingreso.",
      pago_vinculado: "Este registro tiene un pago vinculado. Revisá el origen del pago antes de anular o revertir.",
      persona_inactiva: "La persona está dada de baja. Elegí una persona activa.",
      reserva_ajena: "El vehículo está reservado para otro cliente. Liberá la reserva antes de vender.",
      sin_vigencia: "El mandato no está vigente. Revisá sus fechas antes de continuar.",
      sobrepago: "El importe supera el saldo pendiente.",
      seleccionar_movimiento: "Ya hay un asiento bancario coincidente. Revisá la conciliación antes de duplicar el movimiento.",
      persona_comprometida: "La persona tiene un mandato o reserva activa. Cerrá el compromiso antes de darla de baja.",
      contrato_abierto: "La persona tiene obligaciones pendientes. Resolvé los saldos antes de darla de baja.",
      mandato_cerrado: "El ingreso está cerrado. No se pueden cambiar las condiciones de una operación finalizada.",
      titular_telefono: "Guardá el cambio de titular antes de corregir su teléfono.",
      titular_no_encontrado: "No hay una persona activa con ese documento y rol de titular. Verificá sus datos en Personas.",
      mandato_fechas: "Revisá la vigencia del mandato: debe cubrir el ingreso, la fecha actual y las reservas activas.",
      mandato_importe: "Indicá un precio acordado positivo con hasta dos decimales.",
      mandato_comision: "Revisá la comisión: hasta 100% o un importe fijo que no supere el precio acordado.",
      patente_mandato: "Indicá la patente del vehículo en mandato.",
      costo_inmutable: "El costo de ingreso no se puede corregir desde la ficha.",
      tipo_inmutable: "El tipo de ingreso no puede cambiarse desde la ficha.",
      conflicto_publicacion: "La publicación cambió. Revisá el precio y la descripción actuales antes de guardar.",
      revisar_titular: "El documento ya figura en Personas. Verificá nombre, teléfono y rol de titular.",
      saldo_insuficiente: "Saldo insuficiente en la cuenta para registrar ese egreso.",
      cheque_fecha_futura: "La fecha efectiva de cobro o débito no puede ser futura. Hoy es " + dateLabel(day()) + ". Registrá la conciliación cuando el banco la acredite, con la fecha efectiva.",
      cheque_anticipado: "La fecha de cobro o débito debe ser igual o posterior al vencimiento" + (original?.v.due ? " (" + dateLabel(String(original.v.due)) + ")" : "") + ". Registrá la conciliación cuando el banco la confirme.",
      cuenta_invalida: "Revisá la fecha de apertura y la cuenta elegida.",
      reservado: "Liberá la reserva antes de cambiar el estado.",
      conflicto: "La ficha cambió. Revisá los valores actuales antes de guardar.",
    };
    if (result.error.code === "23505" && d.action === "restorePerson")
      return error("Otra persona activa usa ese documento. Revisá su ficha antes de restaurar.");
    if (result.error.code === "23505" && d.kind === "vehiculos") {
      if (result.error.message.includes("patente_activa"))
        return error("Ya existe un vehículo con esa patente. Buscá su ficha en Vehículos y, si es la misma unidad, registrá un reingreso desde su historial.");
      if (result.error.message.includes("chasis_activo"))
        return error("Ya existe un vehículo con ese chasis. Buscá su ficha en Vehículos y, si es la misma unidad, registrá un reingreso desde su historial.");
    }
    if (result.error.code === "23505" && d.kind === "cheques")
      return error("Ya hay un cheque con ese número y los mismos datos bancarios.");
    if (result.error.code === "23505" && (d.kind === "cuentas" || d.action === "editAccount"))
      return error("Ya existe una cuenta con ese nombre.");
    const message = messages[result.error.message];
    if (message) return error(message);
  }
  if (result.error && (!result.error.code || result.status >= 500))
    return reply({ error: "No se pudo confirmar la operación." }, 503);
  if (result.error?.code === "42501")
    return reply({ error: "Sin permiso para esta operación." }, 403);
  if (result.error) {
    if (result.error.code === "23505")
      return error("Ya existe un registro activo con esos datos identificatorios. Buscá su ficha antes de volver a cargarlo.");
    if (result.error.code === "22007" || result.error.code === "22008")
      return error("Ingresá una fecha válida y revisá su año, mes y día.");
    if (result.error.code === "22003")
      return error("El importe o número excede el rango permitido. Revisá su valor.");
    if (result.error.code === "23503")
      return error("El registro relacionado ya no está disponible. Actualizá Gestión y volvé a seleccionarlo.");
    if (result.error.code === "23502")
      return error("Falta un dato obligatorio. Completá los campos requeridos.");
    if (result.error.code === "23514" || result.error.code === "22023")
      return error("Alguno de los valores no cumple las condiciones de esta operación. Revisá los campos y las fechas del formulario.");
    return reply({ error: "No se pudo completar la operación. Actualizá Gestión y, si persiste, informá el problema con el identificador " + clave_peticion + "." }, 409);
  }
  const updated = await read(client);
  if (!updated) return reply({ error: "No se pudo leer el resultado." }, 503);
  const saved = z.object({ id: z.uuid() }).safeParse(result.data);
  if (!saved.success) return reply({ error: "No se pudo leer el resultado." }, 503);
  const id =
    (d.kind === "gastos" || d.action === "disburse") && d.id
      ? d.id
      : saved.data.id;
  if (!d.action && !updated.rows.some((x) => x.id === id))
    return reply(
      {
        error: "Operación registrada. Actualizá para consultar el movimiento.",
      },
      503,
    );
  return reply({
    // El editor instala esta lectura completa sin pedir el panel por segunda vez.
    actor: user.id,
    permissions: updated.permissions,
    creditors: updated.creditors,
    accounts: d.action === "sale" || d.action === "settleMandate" || d.action === "reserve"
      ? undefined : await activeAccounts(client),
    updates: updated.rows,
    row: updated.rows.find((x) => x.id === (d.sale || id) &&
      (!(d.kind === "clientes" || d.kind === "mecanicos") || x.kind === d.kind)) ,
  });
}
