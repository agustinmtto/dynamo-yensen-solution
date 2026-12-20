import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  choices,
  financingTotals,
  type InterestMode,
  type Fields,
  type Item,
} from "../business";
import { rows, reply } from "./storage";
import { commissionSplit, existingAccount, saleSettlement } from "../finance";

export type SalePayment = {
  method: "Efectivo" | "Transferencia" | "Cheque" | "Vehículo recibido";
  amount: number;
  reference?: string;
  checkNumber?: string;
  issuer?: string;
  due?: string;
  brand?: string;
  model?: string;
  plate?: string;
  tradeCar?: string;
  bank?: string;
  account?: string;
  destination?: "Yensen" | "Titular";
  allocation?: "Automática" | "Comisión" | "Fondos del titular";
};

function validDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
function cents(value: unknown) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value <= 0 ||
    value > 1e12 ||
    Math.abs(value * 100 - Math.round(value * 100)) > 0.001
  )
    throw Error("Revisá los importes.");
  return Math.round(value * 100);
}
function text(value: unknown, field: string) {
  if (typeof value !== "string" || !value.trim() || value.length > 250)
    throw Error("Completá " + field + ".");
  return value.trim();
}
function make(kind: string, v: Fields): Item {
  return { id: randomUUID(), kind, v, rev: 1, issue: "", suggest: "" };
}
function monthly(first: string, offset: number) {
  const [year, month, day] = first.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + offset, 1));
  const last = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  date.setUTCDate(Math.min(day, last));
  return date.toISOString().slice(0, 10);
}

export function registerSale(
  db: DatabaseSync,
  input: {
    car?: string;
    client?: string;
    customer?: Fields;
    date?: string;
    price?: number;
    payments?: SalePayment[];
    installments?: number;
    firstDue?: string;
    interestMode?: InterestMode;
    interestValue?: number;
  },
) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const all = rows(db);
    const vehicle = all.find(
      (r) => r.kind === "vehiculos" && r.id === input.car,
    );
    if (
      !vehicle ||
      !["Disponible", "Reservado", "En preparación"].includes(
        String(vehicle.v.state),
      ) ||
      all.some((r) => r.kind === "ventas" && r.v.car === vehicle.id)
    )
      throw Error("El vehículo ya no está disponible para una venta.");
    if (!["Propio", "Mandato de venta"].includes(String(vehicle.v.entryType)))
      throw Error("Completá el tipo de ingreso en Vehículos antes de vender.");
    const mandate = all.find(
      (r) =>
        r.kind === "mandatos" &&
        r.v.car === vehicle.id &&
        r.v.status === "Activo",
    );
    if (vehicle.v.entryType === "Mandato de venta" && !mandate)
      throw Error("El vehículo necesita un mandato activo.");
    if (!validDate(input.date)) throw Error("Elegí la fecha de venta.");
    const saleDate = input.date;
    if (
      mandate &&
      (saleDate < String(mandate.v.date) || saleDate > String(mandate.v.due))
    )
      throw Error("La fecha de venta está fuera de la vigencia del mandato.");
    const price = cents(input.price);
    const newRows: Item[] = [];
    let client = all.find(
      (r) => r.kind === "clientes" && r.id === input.client,
    );
    if (!client && input.customer) {
      client = make("clientes", {
        name: text(input.customer.name, "el nombre del cliente"),
        phone: text(input.customer.phone, "el teléfono"),
      });
      for (const field of ["city", "tax"])
        if (input.customer[field])
          client.v[field] = text(input.customer[field], field);
      newRows.push(client);
    }
    if (!client) throw Error("Seleccioná un cliente.");
    if (!Array.isArray(input.payments) || input.payments.length > 20)
      throw Error("Revisá los medios de pago.");
    const sale = make("ventas", {
      car: vehicle.id,
      client: client.id,
      date: saleDate,
      amount: price / 100,
      name: String(vehicle.v.name),
      status: "Registrada",
      entryType: vehicle.v.entryType,
    });
    newRows.push(sale);
    let paid = 0,
      direct = 0,
      explicitCommission = 0,
      explicitOwner = 0;
    const plateKey = (value: unknown) =>
      String(value || "")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "");
    const usedChecks = new Set<string>();
    for (const p of input.payments) {
      const amount = cents(p.amount);
      paid += amount;
      if (paid > price) throw Error("Los pagos superan el precio final.");
      const destination = mandate ? p.destination || "Yensen" : "Yensen";
      if (!["Yensen", "Titular"].includes(destination))
        throw Error("Elegí quién recibe el pago.");
      if (destination === "Titular") direct += amount;
      const allocation =
        mandate && destination === "Yensen"
          ? p.allocation || "Automática"
          : "Automática";
      if (
        !["Automática", "Comisión", "Fondos del titular"].includes(allocation)
      )
        throw Error("Revisá la imputación del pago.");
      if (allocation === "Comisión") explicitCommission += amount;
      if (allocation === "Fondos del titular") explicitOwner += amount;
      const payment = make("pagos", {
        sale: sale.id,
        client: client.id,
        car: vehicle.id,
        date: saleDate,
        amount: amount / 100,
        name: p.method,
        method: p.method,
        destination,
        allocation,
      });
      switch (p.method) {
        case "Efectivo":
        case "Transferencia":
          if (destination === "Yensen") {
            const account =
              p.method === "Efectivo"
                ? "Caja"
                : existingAccount(all, p.account, true);
            if (!account) throw Error("Elegí una cuenta bancaria existente.");
            payment.v.account = account;
          }
          if (p.reference) payment.v.note = text(p.reference, "la referencia");
          break;
        case "Cheque": {
          const number = text(p.checkNumber, "el número del cheque");
          const issuer = p.issuer ? text(p.issuer, "el librador") : "";
          const bank = p.bank ? text(p.bank, "el banco") : "";
          if (destination === "Titular") {
            payment.v.note = "Cheque entregado al titular · " + number;
            break;
          }
          if (!validDate(p.due))
            throw Error("Indicá el vencimiento del cheque.");
          const key =
            number + "|" + bank.toLowerCase() + "|" + issuer.toLowerCase();
          if (
            usedChecks.has(key) ||
            all.some(
              (x) =>
                x.kind === "cheques" &&
                String(x.v.name) === number &&
                String(x.v.issuer || "").toLowerCase() === issuer.toLowerCase(),
            )
          )
            throw Error("Ese cheque ya está registrado.");
          usedChecks.add(key);
          const cheque = make("cheques", {
            name: number,
            issuer,
            bank,
            operationId: payment.id,
            received: String(client.v.name),
            client: client.id,
            car: vehicle.id,
            sale: sale.id,
            category: "Tercero",
            status: "En cartera",
            amount: amount / 100,
            due: p.due,
          });
          newRows.push(cheque);
          payment.v.check = cheque.id;
          break;
        }
        case "Vehículo recibido": {
          const brand = text(p.brand, "la marca del vehículo recibido");
          const model = text(p.model, "el modelo del vehículo recibido");
          const plate = plateKey(
            text(p.plate, "la patente del vehículo recibido"),
          );
          if (mandate && destination === "Yensen")
            throw Error(
              "Para un mandato, registrá el vehículo entregado directamente al titular.",
            );
          if (destination === "Titular") {
            payment.v.note = brand + " " + model + " · " + plate;
            break;
          }
          if (!choices.brand.includes(brand) || !plate)
            throw Error("Revisá los datos del vehículo recibido.");
          if (
            [...all, ...newRows].some(
              (r) =>
                r.kind === "vehiculos" &&
                !["Vendido", "Fuera de stock"].includes(String(r.v.state)) &&
                plateKey(r.v.plate) === plate,
            )
          )
            throw Error("La patente del vehículo recibido ya está registrada.");
          const received = make("vehiculos", {
            brand,
            model,
            name: brand + " " + model,
            plate,
            opening: amount / 100,
            entryType: "Propio",
            state: "En preparación",
            note: "Recibido en parte de pago.",
          });
          newRows.push(received);
          payment.v.tradeCar = received.id;
          break;
        }
        default:
          throw Error("Seleccioná un medio de pago válido.");
      }
      newRows.push(payment);
    }
    const mode = input.interestMode || "Sin interés";
    const value = mode === "Sin interés" ? 0 : input.interestValue;
    if (
      !["Sin interés", "Porcentaje", "Monto fijo"].includes(mode) ||
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > 1e12 ||
      Math.abs(value * 100 - Math.round(value * 100)) > 0.001
    )
      throw Error("Revisá el interés de la financiación.");
    const { principal, interest, final, financed } = financingTotals(
      price,
      paid,
      mode,
      value,
    );
    if (!Number.isSafeInteger(final) || final > 1e14)
      throw Error("El precio final supera el importe permitido.");
    Object.assign(sale.v, {
      basePrice: price / 100,
      interestAmount: interest / 100,
      interestMode: principal > 0 ? mode : "Sin interés",
      interestValue: principal > 0 ? value : 0,
      amount: final / 100,
    });
    if (mandate) {
      const c = commissionSplit(
        price / 100,
        final / 100,
        mandate.v.commissionType,
        mandate.v.commission,
      );
      if (!Number.isFinite(c.commission) || c.commission < 0 || c.owner < 0)
        throw Error("Revisá la comisión pactada.");
      if (explicitCommission > Math.round(c.commission * 100))
        throw Error(
          "Los pagos imputados a la comisión superan la comisión pactada.",
        );
      if (direct + explicitOwner > Math.round(c.owner * 100))
        throw Error(
          "Los pagos directos al titular superan su liquidación. Separá la comisión de Yensen.",
        );
      Object.assign(sale.v, {
        mandateId: mandate.id,
        commissionType: mandate.v.commissionType,
        commissionValue: mandate.v.commission,
        commissionAmount: c.commission,
        ownerAmount: c.owner,
        ownRevenue: c.commission,
      });
    } else sale.v.ownRevenue = final / 100;
    if (financed) {
      const count = input.installments;
      if (
        !Number.isInteger(count) ||
        count! < 1 ||
        count! > 120 ||
        financed < count! ||
        !validDate(input.firstDue) ||
        input.firstDue < saleDate
      )
        throw Error("Completá la cantidad de cuotas y el primer vencimiento.");
      const plan = make("planes", {
        sale: sale.id,
        client: client.id,
        car: vehicle.id,
        name: String(vehicle.v.name),
        opening: financed / 100,
        principal: principal / 100,
        interestAmount: interest / 100,
        interestMode: mode,
        interestValue: value,
      });
      newRows.push(plan);
      const base = Math.floor(financed / count!);
      for (let i = 0; i < count!; i++)
        newRows.push(
          make("cuotas", {
            plan: plan.id,
            operation: "Cobro del cliente",
            name: "Cuota " + (i + 1) + " de " + count,
            status: "Programado",
            due: monthly(input.firstDue, i),
            amount: (base + (i < financed % count! ? 1 : 0)) / 100,
          }),
        );
    }
    newRows.push({
      ...vehicle,
      rev: vehicle.rev + 1,
      v: { ...vehicle.v, state: "Vendido" },
    });
    if (mandate)
      newRows.push({
        ...mandate,
        rev: mandate.rev + 1,
        v: {
          ...mandate.v,
          status: "Vendido",
          sale: sale.id,
          saleDate,
          salePrice: final / 100,
          buyer: String(client.v.name),
          buyerClient: client.id,
        },
      });
    const write = db.prepare(
      "INSERT OR REPLACE INTO records(id,kind,body,rev) VALUES(?,?,?,?)",
    );
    const log = db.prepare("INSERT INTO changes VALUES(?,?,?,?)");
    for (const r of newRows) {
      const body = JSON.stringify(r);
      const prev = all.find((x) => x.id === r.id);
      write.run(r.id, r.kind, body, r.rev);
      log.run(
        r.id,
        new Date().toISOString(),
        prev ? JSON.stringify(prev) : null,
        body,
      );
    }
    db.exec("COMMIT");
    return reply({ row: sale, updates: newRows });
  } catch (error) {
    db.exec("ROLLBACK");
    return reply(
      {
        error:
          error instanceof Error
            ? error.message
            : "No se pudo registrar la venta.",
      },
      400,
    );
  }
}

export function settleMandate(
  db: DatabaseSync,
  input: { sale?: string; amount?: number; account?: string; date?: string },
) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const all = rows(db),
      sale = all.find((x) => x.id === input.sale && x.kind === "ventas");
    if (!sale) throw Error("Venta no encontrada");
    const s = saleSettlement(sale, all),
      amount = cents(input.amount) / 100;
    if (!s.isMandate || s.commission == null || amount > s.pending)
      throw Error("El importe supera el saldo a liquidar.");
    if (!validDate(input.date) || input.date < String(sale.v.date))
      throw Error("Revisá la fecha de liquidación.");
    const account = existingAccount(all, input.account);
    if (!account) throw Error("Elegí una cuenta existente.");
    const row = make("cuentas", {
      name: "Liquidación al titular",
      operation: "Egreso",
      settlement: "Mandato",
      sale: sale.id,
      operationId: sale.id,
      account,
      date: input.date,
      amount,
    });
    const body = JSON.stringify(row);
    db.prepare("INSERT INTO records VALUES(?,?,?,?)").run(
      row.id,
      row.kind,
      body,
      row.rev,
    );
    db.prepare("INSERT INTO changes VALUES(?,?,?,?)").run(
      row.id,
      new Date().toISOString(),
      null,
      body,
    );
    db.exec("COMMIT");
    return reply({ row });
  } catch (e) {
    db.exec("ROLLBACK");
    return reply(
      { error: e instanceof Error ? e.message : "No se pudo liquidar." },
      400,
    );
  }
}
