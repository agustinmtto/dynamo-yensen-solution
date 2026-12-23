import { migrateSaleEconomics } from "./finance-migration";
import {
  cashRows,
  existingAccount,
  operationKinds,
  cashOperationKinds,
  operationOrigin,
  saleOf,
  saleSettlement,
} from "../finance";
import { migrateVehicles } from "./vehicle-migration";
import { DatabaseSync } from "node:sqlite";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  randomUUID,
  randomBytes,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  operations,
  operationFor,
  fields,
  workshopPaid,
  workshopOutstanding,
  requiredFields,
  mandateFields,
  label,
  links,
  options,
  numeric,
  dates,
  sections,
  type Fields,
  type Item,
} from "../business";
import { seed, clean, type Car } from "../model";
import { catalog as publicCatalog } from "../../src/modules/portal/application/catalog";

const local = process.env.LOCALAPPDATA;
const dir = join(local || ".", "YensenLocal");
const dbFile = join(dir, "gestion.sqlite");
export const enabled = () =>
  !!local &&
  !process.env.VERCEL &&
  existsSync(dbFile) &&
  existsSync(join(dir, "Acceso.txt"));
export const reply = (value: unknown, status = 200) =>
  NextResponse.json(value, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
export function localRequest(req: NextRequest) {
  const host = req.headers.get("host");
  return (
    enabled() &&
    /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host || "") &&
    (!req.headers.get("origin") ||
      req.headers.get("origin") === "http://" + host) &&
    (!req.headers.get("sec-fetch-site") ||
      ["same-origin", "none"].includes(req.headers.get("sec-fetch-site")!))
  );
}
const secret = () => readFileSync(join(dir, "Acceso.txt"), "utf8").trim();
function equal(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
const sign = (s: string) =>
  createHmac("sha256", secret()).update(s).digest("hex");
const cookie = "yensen_session";
export function authenticated(req: NextRequest) {
  const [exp, nonce, sig] = req.cookies.get(cookie)?.value.split(".") || [];
  return (
    !!sig && Number(exp) > Date.now() && equal(sign(exp + "." + nonce), sig)
  );
}
export function session(input: unknown, logout = false) {
  if (!logout && (typeof input !== "string" || !equal(input, secret())))
    return reply({ error: "Clave incorrecta." }, 401);
  const res = reply({ ok: true }),
    ttl = 8 * 3600;
  const token = Date.now() + ttl * 1000 + "." + randomBytes(16).toString("hex");
  res.cookies.set(cookie, logout ? "" : token + "." + sign(token), {
    httpOnly: true,
    sameSite: "strict",
    path: "/api/gestion",
    maxAge: logout ? 0 : ttl,
  });
  return res;
}
export function run<T>(cb: (db: DatabaseSync) => T) {
  const db = new DatabaseSync(dbFile, { open: true });
  try {
    db.exec("PRAGMA busy_timeout=3000");
    migrateVehicles(db);
    migrateSaleEconomics(db);
    return cb(db);
  } finally {
    db.close();
  }
}

// Adapt the archived import on read. Original records remain intact for audit.
export function operationalItem(raw: Item): Item {
  const { sheet, loc, ...r } = raw;
  const v = { ...r.v };
  if (operations[r.kind]) {
    v.operation = operationFor(raw);
    if (typeof v.amount === "number") v.amount = Math.abs(v.amount);
  }
  let issue = r.issue
    .replace(
      "El saldo F difiere de la columna H",
      "El saldo calculado y el informado difieren",
    )
    .replace(
      " · Año irregular",
      /\b\d{5}\b/.test(String(v.name)) ? " · Revisar el año del vehículo" : "",
    )
    .replace(
      "El año de la pestaña y el de la ficha difieren",
      "Los años indicados para esta unidad difieren",
    )
    .replace(
      "Valor adicional sin encabezado",
      "Importe adicional sin identificar",
    )
    .replace(
      "Valores fuera del cuadro mensual",
      "Confirmar el período del ajuste",
    )
    .replace(
      "Dato en columna Auto, no sumado",
      "Confirmar si 928.000 corresponde al costo del trabajo",
    )
    .replace(
      "Tres renglones iguales, confirmar cantidad",
      "Repuestos repetidos. Confirmar cantidad",
    );
  if (r.id === "mv10-3" && v.name === "SALDO" && issue === "Sin concepto")
    issue = "";
  if (r.id === "lav" && issue === "Repetido en la cuenta del lavadero")
    issue = "";
  if (r.id === "mv3-3" && issue && v.name)
    issue = "Confirmar la fecha del conjunto de arreglos";
  if (/^h0-(?:[4-9]|1[0-5])$/.test(r.id) && issue && v.amount == null)
    issue = "Verificar el importe de la serie de cheques";
  issue = issue
    .replace(/dominios/gi, "patentes")
    .replace(/dominio/gi, "patente");
  return { ...r, v, issue };
}
export function rows(db: DatabaseSync, kind?: string): Item[] {
  const raw = kind
    ? db.prepare("SELECT body FROM records WHERE kind=?").all(kind)
    : db.prepare("SELECT body FROM records").all();
  return raw.map((row) => operationalItem(JSON.parse(String(row.body))));
}
const catalog = seed().cars;
export function images(r: Item) {
  const c = catalog.find((x) => x.id === r.id);
  return { photo: c?.photo || r.v.photo, gallery: c?.gallery };
}
export function stock(db: DatabaseSync) {
  return rows(db, "vehiculos")
    .filter((r) => r.v.state === "Disponible")
    .map((r) => {
      const {
        name,
        version = "",
        gear = "",
        fuel = "",
        note = "",
        price = null,
        km = null,
        year = null,
      } = r.v;
      return {
        id: r.id,
        name,
        version,
        gear,
        fuel,
        note,
        price,
        km,
        year,
        state: "Disponible",
        tasks: [],
        ...images(r),
      };
    });
}
export function publicStock(): Car[] | null {
  if (!enabled()) return [];
  try {
    return publicCatalog.parse(run(stock));
  } catch {
    return null;
  }
}
export function change(
  db: DatabaseSync,
  input: {
    id?: string;
    kind: string;
    v: Fields;
    rev?: number;
    resolution?: string;
    mandate?: Fields;
    agreementFile?: string;
    paidNow?: boolean;
    billHistorical?: boolean;
    paidMethod?: string;
    paidAccount?: string;
    paidCheck?: string;
  },
) {
  const fail = (error: string, code = 400) => {
    if (db.isTransaction) db.exec("ROLLBACK");
    return reply({ error }, code);
  };
  if (
    !input ||
    !Object.hasOwn(sections, input.kind) ||
    typeof input.v !== "object" ||
    !input.v
  )
    return fail("Datos incorrectos");
  db.exec("BEGIN IMMEDIATE");
  const { kind } = input,
    all = rows(db),
    old = all.find((x) => x.id === input.id);
  if (input.id && (!old || old.kind !== kind || input.rev !== old.rev))
    return fail(
      "El registro cambió. Actualizá el panel antes de guardar.",
      409,
    );
  if (
    ["ventas", "pagos"].includes(kind) ||
    (!old && ["planes", "mandatos", "precios"].includes(kind))
  )
    return fail("Registrá la operación desde su módulo correspondiente.");
  const v: Fields = { ...old?.v };
  for (const f of [...fields(kind), ...(kind === "cheques" ? ["bankMovement"] : [])]) {
    const a = input.v[f];
    if (a == null || a === "") {
      delete v[f];
      continue;
    }
    if (numeric.includes(f)) {
      if (
        typeof a !== "number" ||
        !Number.isFinite(a) ||
        Math.abs(a) > 1e14 ||
        Math.abs(a * 100 - Math.round(a * 100)) > 0.001
      )
        return fail("Revisá el importe y los decimales.");
      if (["km", "year"].includes(f) && (!Number.isInteger(a) || a < 0))
        return fail("Revisá año y kilometraje.");
      if (a < 0) return fail("Ingresá un importe mayor o igual a cero.");
      if ((f === "price" || kind === "cheques") && a <= 0)
        return fail("El importe debe ser positivo.");
    } else if (typeof a !== "string" || a.length > 2500)
      return fail("Dato no válido.");
    if (
      dates.includes(f) &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(String(a)) ||
        !Number.isFinite(Date.parse(String(a))) ||
        new Date(String(a)).toISOString().slice(0, 10) !== a)
    )
      return fail("Fecha inválida.");
    if (links[f] && !all.some((z) => z.id === a && z.kind === links[f]))
      return fail("Vínculo incorrecto.");
    // El prototipo admitía programación manual. Mantener su contrato
    // histórico separado del selector operativo de Gestión.
    const allowed =
      f === "status" && (kind === "cuotas" || kind === "vencimientos")
        ? ["Por confirmar", "Programado", "Registrado", "Anulado"]
        : options(kind, f);
    if (
      allowed &&
      !allowed.includes(String(a)) &&
      a !== old?.v[f]
    )
      return fail("Opción no válida.");
    v[f] = typeof a === "string" ? a.trim() : a;
  }

  if (kind === "gastos" && v.date) v.period = String(v.date).slice(0, 7);
  if (kind === "cuentas" && old?.v.settlement === "Mandato")
    return fail("La liquidación pertenece a una venta por mandato.");
  if (
    v.operationId &&
    !all.some(
      (x) =>
        x.id === v.operationId &&
        (kind === "cuentas" ? cashOperationKinds : operationKinds).includes(
          x.kind,
        ),
    )
  )
    return fail("Seleccioná una operación válida.");
  if (
    kind === "cheques" &&
    old?.v.operationId &&
    old.v.operationId !== v.operationId
  )
    return fail("El cheque ya está asociado a su operación.");
  if (kind === "cheques") {
    if (!["Propio", "Tercero"].includes(String(v.category)))
      return fail("Seleccioná el tipo de cheque.");
    if (v.category === "Tercero") {
      delete v.account;
      delete v.beneficiary;
      if (
        ![
          "Por confirmar",
          "En cartera",
          "Entregado",
          "Depositado",
          "Cobrado",
          "Rechazado",
          "Anulado",
        ].includes(String(v.status))
      )
        return fail("Elegí un estado de cheque recibido.");
    }
    if (v.category === "Propio") {
      delete v.bank;
      delete v.received;
      delete v.issuer;
      if (
        ![
          "Por confirmar",
          "Emitido",
          "Entregado",
          "Debitado",
          "Rechazado",
          "Anulado",
        ].includes(String(v.status))
      )
        return fail("Elegí un estado de cheque emitido.");
      if (!old && (!v.account || !v.beneficiary))
        return fail("Completá cuenta bancaria y destinatario.");
    }
    if (["Cobrado", "Debitado"].includes(String(v.status))) {
      if (
        !v.settlementDate ||
        !(v.category === "Propio" ? v.account : v.settlementAccount)
      )
        return fail("Indicá la fecha y la cuenta del cobro o débito.");
      const matched = all.filter(
        (x) =>
          x.kind === "cuentas" &&
          clean(String(x.v.account)) ===
            clean(
              String(v.category === "Propio" ? v.account : v.settlementAccount),
            ) &&
          x.v.date === v.settlementDate &&
          x.v.amount === v.amount &&
          x.v.operation === (v.category === "Propio" ? "Egreso" : "Ingreso"),
      );
      if (
        v.bankMovement &&
        (!matched.some((x) => x.id === v.bankMovement) ||
          all.some(
            (x) =>
              x.id !== old?.id &&
              x.kind === "cheques" &&
              x.v.bankMovement === v.bankMovement,
          ))
      )
        return fail("El movimiento bancario no coincide o ya está vinculado.");
      if (
        !v.bankMovement &&
        matched.length &&
        !matched.some((x) => x.v.operationId === old?.id && old?.id)
      )
        return fail(
          "Ya existe un movimiento con la misma fecha, cuenta e importe. Elegilo para evitar duplicarlo.",
        );
    } else delete v.bankMovement;
  }
  if (kind === "cuentas") {
    if (v.account) v.account = existingAccount(all, v.account) || v.account;
    if (
      old &&
      all.some(
        (x) =>
          x.kind === "cheques" &&
          x.v.bankMovement === old.id &&
          ["Cobrado", "Debitado"].includes(String(x.v.status)),
      ) &&
      ["amount", "date", "account", "operation"].some((f) => old.v[f] !== v[f])
    )
      return fail(
        "El movimiento está conciliado con un cheque. Actualizá el cheque primero.",
      );
    const derived = cashRows(all.filter((x) => x.id !== old?.id)).filter(
      (x) => x.v.generated && x.id !== old?.id,
    );
    const same = (x: Item) =>
      clean(String(x.v.account)) === clean(String(v.account)) &&
      x.v.operation === v.operation &&
      x.v.date === v.date &&
      x.v.amount === v.amount;
    if (v.operationId) {
      const generated = derived.find(
        (x) =>
          x.v.operationId === v.operationId ||
          (x.v.sale === v.operationId && same(x)),
      );
      if (generated && (!old || !same(generated)))
        return fail("La operación ya tiene un movimiento de caja generado.");
      if (
        all.some(
          (x) =>
            x.kind === "cuentas" &&
            x.id !== old?.id &&
            x.v.operationId === v.operationId &&
            !x.v.settlement,
        )
      )
        return fail("La operación ya está vinculada a un movimiento.");
    } else if (!old && derived.some(same))
      return fail(
        "Ya hay un movimiento generado con estos datos. Consultá la operación vinculada.",
      );
  }
  if (kind === "vehiculos") {
    if (
      old?.v.state === "Vendido" &&
      all.some((x) => x.kind === "ventas" && x.v.car === old.id) &&
      v.entryType !== old.v.entryType
    )
      return fail("El tipo de ingreso pertenece a una venta registrada.");
    if (v.brand && v.model) v.name = String(v.brand) + " " + String(v.model);
    if (v.state === "Vendido" && old?.v.state !== "Vendido")
      return fail("Registrá la venta desde Ventas.");
    if (
      old?.v.state === "Vendido" &&
      v.state !== "Vendido" &&
      all.some((x) => x.kind === "ventas" && x.v.car === old.id)
    )
      return fail("La unidad tiene una venta registrada.");
  }
  if (old?.v.plan && v.plan !== old.v.plan)
    return fail("La cuota está asociada a su plan.");
  if (old?.v.car && v.car !== old.v.car)
    return fail("El vehículo asociado no puede modificarse.");
  if (
    kind === "planes" &&
    old?.v.sale &&
    (v.client !== old.v.client ||
      v.car !== old.v.car ||
      v.opening !== old.v.opening)
  )
    return fail("La financiación pertenece a su venta.");

  if (kind === "trabajos") {
    const bill =
      !old || old.v.billing === "Facturado" || input.billHistorical === true;
    if (bill) {
      if (
        !v.shop ||
        !v.date ||
        !v.car ||
        !v.name ||
        typeof v.amount !== "number"
      )
        return fail(
          "Completá vehículo, trabajo, taller, fecha e importe facturado.",
        );
      if (
        v.invoice &&
        all.some(
          (x) =>
            x.id !== old?.id &&
            x.v.shop === v.shop &&
            x.v.invoice &&
            clean(String(x.v.invoice)) === clean(String(v.invoice)) &&
            ((x.kind === "trabajos" && x.v.billing === "Facturado") ||
              (x.kind === "movimientos" &&
                x.v.operation === "Factura del taller")),
        )
      )
        return fail("La factura ya está registrada en este taller.");
      if (old?.v.billing === "Facturado") {
        const paid = workshopPaid(old, all);
        if (Number(v.amount) < paid)
          return fail(
            "El importe facturado no puede quedar por debajo de los pagos registrados.",
          );
        if (paid > 0 && v.shop !== old.v.shop)
          return fail("El arreglo ya tiene pagos en ese taller.");
      }
      v.billing = "Facturado";
    }
  }
  if (kind === "movimientos") {
    if (!old && v.operation !== "Pago al taller")
      return fail("Las facturas se registran al cargar el arreglo.");
    if (old?.v.operation && v.operation !== old.v.operation)
      return fail("El tipo de movimiento ya está registrado.");
    if (
      (old?.v.work && v.work !== old.v.work) ||
      (old?.v.charge && v.charge !== old.v.charge)
    )
      return fail("El pago ya está vinculado a una factura.");
    if (v.operation === "Pago al taller") {
      if (v.work && v.charge)
        return fail("Seleccioná un solo arreglo o factura.");
      if (!old && !v.work && !v.charge)
        return fail("Seleccioná el arreglo o la factura a pagar.");
      if (!old && (!v.date || typeof v.amount !== "number" || v.amount <= 0))
        return fail("Indicá fecha e importe del pago.");
      if (v.work || v.charge) {
        const target = all.find(
          (x) =>
            x.id === (v.work || v.charge) &&
            x.kind === (v.work ? "trabajos" : "movimientos"),
        );
        if (
          !target ||
          target.v.shop !== v.shop ||
          (v.work
            ? target.v.billing !== "Facturado"
            : target.v.operation !== "Factura del taller")
        )
          return fail("La factura no corresponde al taller seleccionado.");
        if (
          typeof v.amount !== "number" ||
          v.amount <= 0 ||
          v.amount > workshopOutstanding(target, all, old?.id)
        )
          return fail("El pago supera el saldo pendiente de la factura.");
      }
    } else if (old) {
      const paid = workshopPaid(old, all);
      if (paid > 0 && (Number(v.amount) < paid || old.v.shop !== v.shop))
        return fail("La factura tiene pagos asociados.");
    }
  }
  if (["gastos", "movimientos", "cuotas", "vencimientos"].includes(kind)) {
    if (v.check && !v.method) v.method = "Cheque";
    if (v.destination === "Titular") {
      delete v.account;
      delete v.check;
    } else if (v.method === "Efectivo") {
      v.account = "Caja";
    } else if (v.method === "Transferencia") {
      const account = existingAccount(all, v.account, true);
      if (!account) return fail("Elegí una cuenta bancaria existente.");
      v.account = account;
    } else if (["Cheque", "Pendiente"].includes(String(v.method))) {
      delete v.account;
    }
    if (v.method === "Cheque" && !v.check && v.destination !== "Titular")
      return fail("Seleccioná el cheque.");
    if (v.method && v.method !== "Cheque") delete v.check;
    if (v.method === "Pendiente" && kind !== "gastos")
      return fail("Elegí una forma de pago registrada.");
  }
  if (kind === "creditos" && v.account && !v.date)
    return fail("Indicá la fecha de acreditación del préstamo.");

  if (
    kind === "cuotas" &&
    v.status === "Registrado" &&
    v.allocation === "Comisión" &&
    v.destination !== "Titular"
  ) {
    const current = {
      id: old?.id || "",
      kind,
      v,
      rev: 1,
      issue: "",
      suggest: "",
    };
    const sale = saleOf(current, all);
    if (!sale)
      return fail("La imputación a comisión requiere una venta por mandato.");
    const e = saleSettlement(sale, all);
    const allocated = all
      .filter(
        (x) =>
          x.id !== old?.id &&
          x.v.allocation === "Comisión" &&
          x.v.destination !== "Titular" &&
          (x.kind === "pagos" ||
            (x.kind === "cuotas" && x.v.status === "Registrado")) &&
          saleOf(x, all)?.id === sale.id,
      )
      .reduce((n, x) => n + Number(x.v.amount || 0), 0);
    if (
      !e.isMandate ||
      e.commission == null ||
      Math.round((allocated + Number(v.amount || 0)) * 100) >
        Math.round(e.commission * 100)
    )
      return fail("El cobro supera la comisión acordada.");
  }
  if (
    old &&
    all.some((x) => x.kind === "cuentas" && x.v.operationId === old.id) &&
    ["gastos", "movimientos", "cuotas", "vencimientos", "creditos"].includes(
      kind,
    ) &&
    ["amount", "date", "account", "method", "status", "destination"].some(
      (f) => v[f] !== old.v[f],
    )
  )
    return fail(
      "La operación está conciliada con un movimiento de caja. Desvinculalo antes de modificar el cobro o pago.",
    );
  if (kind === "cuotas" && v.destination === "Titular") {
    const sale = saleOf(
      { id: old?.id || "", kind, v, rev: 1, issue: "", suggest: "" },
      all,
    );
    if (!sale) return fail("El pago directo necesita una venta por mandato.");
    const context = saleSettlement(
      sale,
      all.filter((x) => x.id !== old?.id),
    );
    if (
      !context.isMandate ||
      context.commission == null ||
      Number(v.amount) > context.pending
    )
      return fail("El pago al titular supera su saldo.");
  }
  const missing = requiredFields(kind, v).filter(
    (f) => v[f] == null || v[f] === "",
  );
  // Historic records can retain missing fields; new entries and mandated sales use complete data.
  if (!old && missing.length)
    return fail(
      "Completá " + missing.map((f) => label(kind, f)).join(", ") + ".",
    );
  if (
    old &&
    missing.some(
      (f) =>
        (old.v[f] != null && old.v[f] !== "") ||
        (["cuotas", "vencimientos"].includes(kind) &&
          v.status !== old.v.status &&
          ["date", "due", "amount"].includes(f)),
    )
  )
    return fail(
      "Completá " + missing.map((f) => label(kind, f)).join(", ") + ".",
    );
  if (operations[kind] && !v.operation)
    return fail("Elegí el tipo de operación.");
  if (kind === "trabajos") {
    delete v.quantity;
    delete v.unitPrice;
  }
  if (
    kind === "vehiculos" &&
    !old?.v.photo &&
    typeof input.v.photo === "string" &&
    /^data:image\/webp;base64,[a-zA-Z0-9+/=]+$/.test(input.v.photo) &&
    input.v.photo.length < 1600000
  )
    v.photo = input.v.photo;
  if (
    ["vehiculos", "clientes", "mecanicos", "creditos"].includes(kind) &&
    !v.name
  )
    return fail("Completá el nombre.");
  if (
    kind === "vehiculos" &&
    (!v.state ||
      (v.state === "Disponible" &&
        !v.photo &&
        !catalog.some((c) => c.id === old?.id)))
  )
    return fail("Para publicar hace falta una foto.");
  if (kind === "cheques") {
    if (!v.category || !v.status || (!old && (!v.name || !v.due || !v.amount)))
      return fail("Completá los datos del cheque.");
    if (
      v.name &&
      all.some(
        (x) =>
          x.id !== old?.id &&
          x.kind === kind &&
          ["category", "name", "account", "bank", "issuer"].every(
            (k) => clean(String(x.v[k] || "")) === clean(String(v[k] || "")),
          ),
      )
    )
      return fail("Ese cheque ya existe.");
  }
  if (
    (kind === "planes" && !v.client) ||
    (kind === "cuotas" && !v.plan) ||
    (kind === "movimientos" && !v.shop) ||
    (kind === "vencimientos" && !v.credit) ||
    (kind === "trabajos" && !v.car)
  )
    return fail("Seleccioná el registro asociado.");
  if (
    ["cuotas", "vencimientos"].includes(kind) &&
    (!v.status || (v.status === "Registrado" && v.amount == null))
  )
    return fail("Indicá el estado y el importe del movimiento registrado.");
  if (
    (kind === "planes" && v.opening == null) ||
    (["cuentas", "movimientos"].includes(kind) && v.amount == null)
  )
    return fail("Completá el importe.");

  const vehicle =
    kind === "mandatos"
      ? all.find((x) => x.id === v.car && x.kind === "vehiculos")
      : undefined;
  const activeFor = (car: unknown) =>
    all.find(
      (x) =>
        x.kind === "mandatos" &&
        x.v.car === car &&
        x.v.status === "Activo" &&
        x.id !== old?.id,
    );
  const mandateErrors = (m: Fields) => {
    if (
      requiredFields("mandatos", m)
        .filter((f) => f !== "car")
        .some((f) => m[f] == null || m[f] === "")
    )
      return "Completá los datos obligatorios del mandato.";
    if (
      !["Activo", "Vendido", "Devuelto", "Cancelado", "Vencido"].includes(
        String(m.status),
      )
    )
      return "Estado de mandato inválido.";
    for (const f of ["name", "phone", "tax", "agreement", "note", "buyer"]) {
      if (
        m[f] != null &&
        (typeof m[f] !== "string" || String(m[f]).trim().length > 2500)
      )
        return "Revisá los datos del titular y del acuerdo.";
    }
    for (const f of [
      "date",
      "due",
      ...(m.status === "Vendido" ? ["saleDate"] : []),
    ]) {
      const d = String(m[f]);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(d) ||
        !Number.isFinite(Date.parse(d)) ||
        new Date(d).toISOString().slice(0, 10) !== d
      )
        return "Fecha inválida en el mandato.";
    }
    if (String(m.due) < String(m.date))
      return "El vencimiento debe ser posterior al inicio.";
    if (m.status === "Vendido" && String(m.saleDate) < String(m.date))
      return "La fecha de venta debe ser posterior al inicio.";
    for (const f of [
      "agreedPrice",
      "commission",
      ...(m.status === "Vendido" ? ["salePrice"] : []),
    ]) {
      if (
        typeof m[f] !== "number" ||
        !Number.isFinite(m[f]) ||
        Number(m[f]) < 0 ||
        Number(m[f]) > 1e14 ||
        Math.abs(Number(m[f]) * 100 - Math.round(Number(m[f]) * 100)) > 0.001
      )
        return "Revisá los importes del mandato.";
    }
    if (
      !["Porcentaje", "Importe fijo"].includes(String(m.commissionType)) ||
      (m.commissionType === "Porcentaje" && Number(m.commission) > 100)
    )
      return "Revisá la comisión del mandato.";
    if (
      Number(m.agreedPrice) <= 0 ||
      (m.status === "Vendido" && Number(m.salePrice) <= 0)
    )
      return "El precio debe ser mayor a cero.";
    return "";
  };
  let extra: Item | undefined;
  if (kind === "vehiculos") {
    const active = activeFor(old?.id);
    if (
      active &&
      (v.entryType !== "Mandato de venta" ||
        ["Vendido", "Fuera de stock"].includes(String(v.state)))
    )
      return fail(
        "Cerrá el mandato desde Mandatos para actualizar el estado del vehículo.",
      );
    if (
      v.entryType === "Mandato de venta" &&
      !active &&
      !all.some(
        (x) =>
          x.kind === "mandatos" &&
          x.v.car === old?.id &&
          ["Vendido", "Devuelto", "Cancelado", "Vencido"].includes(
            String(x.v.status),
          ),
      )
    ) {
      if (!input.mandate) return fail("Completá el mandato de venta.");
      const m: Fields = { status: "Activo" };
      for (const f of mandateFields) {
        const a = input.mandate[f];
        if (a != null && a !== "") m[f] = a;
      }
      const error = mandateErrors(m);
      if (error) return fail(error);
      if (v.state === "Vendido" || v.state === "Fuera de stock")
        return fail("Elegí un estado de ingreso válido.");
      extra = {
        id: randomUUID(),
        kind: "mandatos",
        v: m,
        rev: 1,
        issue: "",
        suggest: "",
      };
    }
  }
  if (kind === "mandatos") {
    if (
      old?.v.sale &&
      ["status", "saleDate", "salePrice", "buyer"].some(
        (f) => v[f] !== old.v[f],
      )
    )
      return fail("Los datos de venta se guardan en la operación registrada.");
    if (v.status === "Vendido" && old?.v.status !== "Vendido")
      return fail("Registrá la venta desde Ventas.");
    if (v.status !== "Por confirmar") {
      const error = mandateErrors(v);
      if (error) return fail(error);
      if (!vehicle) return fail("Elegí el vehículo del mandato.");
      if (activeFor(vehicle.id))
        return fail("El vehículo ya tiene un mandato activo.");
      if (old?.v.car && old.v.car !== v.car && old.v.status === "Activo")
        return fail("No se puede cambiar el vehículo de un mandato activo.");
      if (v.status === "Activo" && vehicle.v.state === "Vendido")
        return fail("El vehículo ya está vendido.");
      if (old?.v.status === "Vendido" && v.status !== "Vendido")
        return fail("El mandato vendido está cerrado.");
      const state =
        v.status === "Vendido"
          ? "Vendido"
          : ["Devuelto", "Cancelado", "Vencido"].includes(String(v.status))
            ? "Fuera de stock"
            : vehicle.v.state === "Fuera de stock"
              ? "En preparación"
              : vehicle.v.state;
      extra = {
        ...vehicle,
        rev: vehicle.rev + 1,
        v: { ...vehicle.v, entryType: "Mandato de venta", state },
      };
    }
  }

  if (input.agreementFile) {
    if (
      !/^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/.test(
        input.agreementFile,
      ) ||
      input.agreementFile.length > 950000
    )
      return fail("Adjuntá un PDF de hasta 700 KB.");
    if (kind === "mandatos") v.agreementFile = input.agreementFile;
    else if (extra?.kind === "mandatos")
      extra.v.agreementFile = input.agreementFile;
  }
  if (!Object.keys(v).length) return fail("Completá el registro.");
  const row: Item = old
    ? { ...old, v, rev: old.rev + 1 }
    : {
        id: randomUUID(),
        kind,
        v,
        rev: 1,
        issue: "",
        suggest: "",
        sheet: "",
        loc: "",
      };
  if (row.suggest && v.car === row.suggest) row.suggest = "";
  if (
    typeof input.resolution === "string" &&
    input.resolution.trim() &&
    input.resolution.length < 1000
  ) {
    row.v.resolution = input.resolution.trim();
    row.issue = "";
    row.suggest = "";
  }

  if (
    kind === "trabajos" &&
    row.v.billing === "Facturado" &&
    input.paidNow === true &&
    (!old || old.v.billing !== "Facturado") &&
    Number(v.amount) > 0
  ) {
    if (
      input.paidMethod &&
      !["Efectivo", "Transferencia", "Cheque"].includes(input.paidMethod)
    )
      return fail("Elegí una forma de pago.");
    const paidAccount =
      input.paidMethod === "Efectivo"
        ? "Caja"
        : existingAccount(all, input.paidAccount, true);
    if (input.paidMethod === "Transferencia" && !paidAccount)
      return fail("Elegí una cuenta bancaria existente.");
    if (input.paidMethod === "Cheque" && !input.paidCheck)
      return fail("Seleccioná el cheque.");
    extra = {
      id: randomUUID(),
      kind: "movimientos",
      rev: 1,
      issue: "",
      suggest: "",
      v: {
        shop: v.shop,
        work: row.id,
        operation: "Pago al taller",
        name: "Pago completo del arreglo",
        date: v.date,
        amount: v.amount,
        ...(input.paidMethod
          ? {
              method: input.paidMethod,
              ...(input.paidMethod === "Cheque"
                ? {}
                : { account: paidAccount || "Caja" }),
            }
          : {}),
        ...(input.paidCheck ? { check: input.paidCheck } : {}),
      },
    };
  }
  const payment = kind === "trabajos" ? extra : row;
  let linkedCheque: Item | undefined;
  let unlinkedCheque: Item | undefined;
  if (old?.v.check && old.v.check !== payment?.v.check) {
    const previous = all.find(
      (x) =>
        x.kind === "cheques" &&
        x.id === old.v.check &&
        x.v.operationId === old.id,
    );
    if (previous) {
      if (["Cobrado", "Debitado"].includes(String(previous.v.status)))
        return fail(
          "El cheque ya fue liquidado. Revisá su estado antes de cambiar el pago.",
        );
      unlinkedCheque = {
        ...previous,
        rev: previous.rev + 1,
        v: { ...previous.v },
      };
      delete unlinkedCheque.v.operationId;
    }
  }
  if (payment?.v.check) {
    const check = all.find(
      (x) => x.kind === "cheques" && x.id === payment.v.check,
    );
    if (!check) return fail("El cheque seleccionado no existe.");
    if (!check.v.operationId && !operationOrigin(check, all))
      linkedCheque = {
        ...check,
        rev: check.rev + 1,
        v: { ...check.v, operationId: payment.id },
      };
  }
  const body = JSON.stringify(row);
  db.prepare(
    "INSERT OR REPLACE INTO records(id,kind,body,rev) VALUES(?,?,?,?)",
  ).run(row.id, kind, body, row.rev);
  db.prepare("INSERT INTO changes VALUES(?,?,?,?)").run(
    row.id,
    new Date().toISOString(),
    old ? JSON.stringify(old) : null,
    body,
  );
  if (extra) {
    if (extra.kind === "mandatos") extra.v.car = row.id;
    const previous = all.find((x) => x.id === extra!.id);
    const body = JSON.stringify(extra);
    db.prepare(
      "INSERT OR REPLACE INTO records(id,kind,body,rev) VALUES(?,?,?,?)",
    ).run(extra.id, extra.kind, body, extra.rev);
    db.prepare("INSERT INTO changes VALUES(?,?,?,?)").run(
      extra.id,
      new Date().toISOString(),
      previous ? JSON.stringify(previous) : null,
      body,
    );
  }
  for (const cheque of [linkedCheque, unlinkedCheque]) {
    if (!cheque) continue;
    const previous = all.find((x) => x.id === cheque.id);
    const body = JSON.stringify(cheque);
    db.prepare("UPDATE records SET body=?,rev=? WHERE id=?").run(
      body,
      cheque.rev,
      cheque.id,
    );
    db.prepare("INSERT INTO changes VALUES(?,?,?,?)").run(
      cheque.id,
      new Date().toISOString(),
      JSON.stringify(previous),
      body,
    );
  }
  db.exec("COMMIT");
  return reply({ row, extra, linkedCheque, unlinkedCheque });
}
export async function payload(req: NextRequest, max: number) {
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length") || Infinity) > max
  )
    return null;
  return req.json().catch(() => null);
}
