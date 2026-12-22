import { cents, percentOf } from "./ars";
import { clean } from "./model";
import {
  operationFor,
  signedAmount,
  type Item,
  type Fields,
  type PanelAccount,
} from "./business";

export const chequeType = (value: unknown) =>
  value === "Tercero"
    ? "Recibido de un tercero"
    : value === "Propio"
      ? "Emitido por Yensen"
      : String(value || "");
export const paymentMethods = [
  "Efectivo",
  "Transferencia",
  "Cheque",
  "Pendiente",
];
export const operationKinds = [
  "ventas",
  "pagos",
  "gastos",
  "movimientos",
  "cuotas",
  "vencimientos",
  "creditos",
];
export const cashOperationKinds = [...operationKinds, "cheques"];
export const roundMoney = (value: number) => Math.round(value * 100) / 100;
export function commissionSplit(
  base: number,
  final: number,
  mode: unknown,
  value: unknown,
) {
  const fee =
    mode === "Porcentaje" ? percentOf(cents(base), value) : cents(value ?? 0);
  return { commission: fee / 100, owner: (cents(final) - fee) / 100 };
}
export function saleEconomics(sale: Item, rows: Item[]) {
  const mandate = rows.find(
    (x) => x.kind === "mandatos" && x.v.sale === sale.id,
  );
  const isMandate =
    sale.v.entryType === "Mandato de venta" ||
    !!mandate ||
    rows.some(
      (x) =>
        x.kind === "vehiculos" &&
        x.id === sale.v.car &&
        x.v.entryType === "Mandato de venta",
    );
  const gross = Number(sale.v.amount || 0),
    base = Number(sale.v.basePrice ?? gross);
  const mode = sale.v.commissionType ?? mandate?.v.commissionType;
  const value = sale.v.commissionValue ?? mandate?.v.commission;
  const known =
    typeof sale.v.commissionAmount === "number" ||
    (!!mandate &&
      ["Porcentaje", "Importe fijo"].includes(String(mode)) &&
      typeof value === "number");
  const commission =
    isMandate && known
      ? typeof sale.v.commissionAmount === "number"
        ? sale.v.commissionAmount
        : commissionSplit(base, gross, mode, value).commission
      : undefined;
  return {
    isMandate,
    gross,
    base,
    mode,
    value,
    commission,
    revenue: isMandate ? commission : gross,
    owner: isMandate && commission != null ? roundMoney(gross - commission) : 0,
    mandate,
  };
}
export function accountsList(rows: Item[], bankOnly = false) {
  const names = rows
    .flatMap((x) =>
      x.kind === "cuentas" ||
      x.kind === "cheques" ||
      [
        "gastos",
        "creditos",
        "cuotas",
        "vencimientos",
        "movimientos",
        "pagos",
      ].includes(x.kind)
        ? [x.v.account, x.v.settlementAccount]
        : [],
    )
    .map((x) => String(x || "").trim())
    .filter(Boolean);
  const unique = new Map<string, string>();
  for (const name of ["Caja", ...names])
    if (!unique.has(clean(name))) unique.set(clean(name), name);
  return [...unique.values()].filter((name) => !bankOnly || name !== "Caja");
}
export function existingAccount(rows: Item[], name: unknown, bankOnly = false) {
  return accountsList(rows, bankOnly).find(
    (account) => clean(account) === clean(String(name || "").trim()),
  );
}
export function operationOrigin(check: Item, rows: Item[]) {
  return (
    rows.find((x) => x.id === check.v.operationId) ||
    rows.find(
      (x) => operationKinds.includes(x.kind) && x.v.check === check.id,
    ) ||
    rows.find((x) => x.id === check.v.sale)
  );
}
export function saleOf(item: Item, rows: Item[]): Item | undefined {
  if (item.kind === "ventas") return item;
  const sale = item.v.sale || rows.find((x) => x.id === item.v.plan)?.v.sale;
  if (sale) return rows.find((x) => x.kind === "ventas" && x.id === sale);
  if (item.kind === "cheques") {
    const origin = operationOrigin(item, rows);
    if (origin) return saleOf(origin, rows);
  }
  return undefined;
}
function cashRow(
  source: Item,
  rows: Item[],
  account: string,
  date: string,
  operation: string,
  amount: number,
  name: string,
): Item {
  const sale = saleOf(source, rows);
  return {
    id: "cash:" + source.id,
    kind: "cuentas",
    rev: source.rev,
    issue: "",
    suggest: "",
    v: {
      name,
      account,
      date,
      operation,
      amount,
      generated: 1,
      operationId: source.id,
      ...(sale ? { sale: sale.id } : {}),
      allocation:
        source.v.allocation ||
        (source.kind === "cheques"
          ? operationOrigin(source, rows)?.v.allocation
          : "") ||
        "Automática",
    },
  };
}
export function cashRows(rows: Item[]) {
  const manual = rows
    .filter((x) => x.kind === "cuentas" && !x.v.generated)
    .map((x) => {
      const check = rows.find(
        (c) =>
          c.kind === "cheques" &&
          c.v.bankMovement === x.id &&
          ["Cobrado", "Debitado"].includes(String(c.v.status)),
      );
      return check
        ? {
            ...x,
            v: {
              ...x.v,
              operationId: check.id,
              allocation:
                operationOrigin(check, rows)?.v.allocation || "Automática",
              ...(saleOf(check, rows) ? { sale: saleOf(check, rows)!.id } : {}),
            },
          }
        : x;
    });
  const accounts = accountsList(rows);
  const canonical = (name: unknown) =>
    accounts.find((a) => clean(a) === clean(String(name))) ||
    String(name || "");
  const sources: Item[] = [];
  for (const x of rows) {
    let amount = Number(x.v.amount),
      date = String(x.v.date || ""),
      account = String(x.v.account || ""),
      operation = "",
      name = String(x.v.name || "");
    if (x.v.libroReal || x.v.destination === "Titular") continue;
    const method = String(x.v.method || "");
    if (method === "Efectivo" && !account) account = "Caja";
    if (x.kind === "pagos" && ["Efectivo", "Transferencia"].includes(method)) {
      operation = "Ingreso";
      name = "Cobro de venta";
    } else if (
      x.kind === "gastos" &&
      ["Efectivo", "Transferencia"].includes(method)
    ) {
      operation = "Egreso";
      name = String(x.v.name || "Gasto");
    } else if (
      x.kind === "movimientos" &&
      operationFor(x) === "Pago al taller" &&
      ["Efectivo", "Transferencia"].includes(method)
    ) {
      operation = "Egreso";
      name = "Pago a taller";
    } else if (
      x.kind === "cuotas" &&
      x.v.status === "Registrado" &&
      operationFor(x) === "Cobro del cliente" &&
      ["Efectivo", "Transferencia"].includes(method)
    ) {
      operation = "Ingreso";
      name = "Cobro de cuota";
    } else if (
      x.kind === "vencimientos" &&
      x.v.status === "Registrado" &&
      operationFor(x) === "Pago del crédito" &&
      ["Efectivo", "Transferencia"].includes(method)
    ) {
      operation = "Egreso";
      name = "Pago de crédito";
    } else if (x.kind === "creditos" && account && date) {
      operation = "Ingreso";
      name = "Crédito recibido";
    } else if (
      x.kind === "cheques" &&
      ((x.v.category === "Tercero" && x.v.status === "Cobrado") ||
        (x.v.category === "Propio" && x.v.status === "Debitado"))
    ) {
      operation = x.v.category === "Tercero" ? "Ingreso" : "Egreso";
      date = String(x.v.settlementDate || "");
      account = String(x.v.settlementAccount || x.v.account || "");
      name = "Cheque " + String(x.v.name || "");
    }
    if (
      !operation ||
      !date ||
      !account ||
      !Number.isFinite(amount) ||
      amount <= 0
    )
      continue;
    if (
      manual.some(
        (m) =>
          m.v.operationId === x.id ||
          (x.kind === "cheques" && m.id === x.v.bankMovement) ||
          (x.kind === "cheques" && m.v.check === x.id) ||
          (x.kind === "cheques" &&
            m.v.operationId === x.v.operationId &&
            m.v.operationId &&
            m.v.date === date &&
            m.v.operation === operation &&
            m.v.amount === amount &&
            clean(String(m.v.account)) === clean(account)),
      )
    )
      continue;
    sources.push(
      cashRow(x, rows, canonical(account), date, operation, amount, name),
    );
  }
  return [...manual, ...sources];
}
export function saleSettlement(sale: Item, rows: Item[]) {
  const e = saleEconomics(sale, rows);
  // El panel recibe fondos confirmados de PostgreSQL. El prototipo conserva su libro local.
  if (
    e.isMandate &&
    typeof sale.v.ownerPending === "number" &&
    typeof sale.v.ownerHeld === "number" &&
    typeof sale.v.ownerSettled === "number"
  ) {
    return {
      ...e,
      direct: roundMoney(e.owner - sale.v.ownerPending - sale.v.ownerSettled),
      settled: sale.v.ownerSettled,
      pending: sale.v.ownerPending,
      held: sale.v.ownerHeld,
      received: Number(sale.v.received),
      commissionReceived: Number(sale.v.commissionReceived),
    };
  }
  const direct = rows
    .filter(
      (x) =>
        x.v.destination === "Titular" &&
        ((x.kind === "pagos" && x.v.sale === sale.id) ||
          (x.kind === "cuotas" &&
            x.v.status === "Registrado" &&
            operationFor(x) === "Cobro del cliente" &&
            saleOf(x, rows)?.id === sale.id)),
    )
    .reduce((t, x) => t + Number(x.v.amount || 0), 0);
  const ledger = cashRows(rows);
  const settled = ledger
    .filter((x) => x.v.settlement === "Mandato" && x.v.sale === sale.id)
    .reduce((t, x) => t + Number(x.v.amount || 0), 0);
  const receipts = ledger.filter(
    (x) =>
      x.v.operation === "Ingreso" &&
      (x.v.sale === sale.id ||
        saleOf(rows.find((y) => y.id === x.v.operationId) || x, rows)?.id ===
          sale.id),
  );
  const commissionReceived = receipts
    .filter(
      (x) =>
        x.v.allocation === "Comisión" ||
        rows.find((y) => y.id === x.v.operationId)?.v.allocation === "Comisión",
    )
    .reduce((t, x) => t + Number(x.v.amount || 0), 0);
  const received = ledger
    .filter(
      (x) =>
        x.v.operation === "Ingreso" &&
        (x.v.sale === sale.id ||
          saleOf(rows.find((y) => y.id === x.v.operationId) || x, rows)?.id ===
            sale.id),
    )
    .reduce((t, x) => t + Number(x.v.amount || 0), 0);
  const pending = Math.max(0, roundMoney(e.owner - direct - settled));
  return {
    ...e,
    direct: roundMoney(direct),
    settled: roundMoney(settled),
    received: roundMoney(received),
    commissionReceived: roundMoney(commissionReceived),
    pending,
    held: e.isMandate
      ? Math.max(
          0,
          roundMoney(
            Math.min(pending, received - commissionReceived - settled),
          ),
        )
      : 0,
  };
}
function sumLedger(entries: Item[]) {
  return (
    entries.reduce((sum, x) => sum + Math.round(signedAmount(x) * 100), 0) / 100
  );
}
export function accountBalances(
  rows: Item[],
  ledger = cashRows(rows),
  accounts?: PanelAccount[],
) {
  if (accounts) {
    const totals = accounts.map((a) => ({
      id: a.id,
      name: a.nombre,
      type: a.tipo,
      net: sumLedger(ledger.filter((x) => x.v.accountId === a.id)),
    }));
    return { accountTotals: totals, net: sumLedger(ledger) };
  }
  const accountTotals = accountsList(rows).map((name) => ({
    name,
    net: roundMoney(
      ledger
        .filter((x) => clean(String(x.v.account)) === clean(name))
        .reduce((t, x) => t + signedAmount(x), 0),
    ),
  }));
  const net = roundMoney(accountTotals.reduce((t, x) => t + x.net, 0));
  return { accountTotals, net };
}
export function financeSummary(rows: Item[], accounts?: PanelAccount[]) {
  const ledger = cashRows(rows);
  const { accountTotals, net } = accountBalances(rows, ledger, accounts);
  const sales = rows
    .filter((x) => x.kind === "ventas")
    .map((x) => saleSettlement(x, rows));
  const held = roundMoney(sales.reduce((t, x) => t + x.held, 0)),
    pending = roundMoney(sales.reduce((t, x) => t + x.pending, 0));
  return {
    ledger,
    accountTotals,
    net,
    held,
    pending,
    available: roundMoney(net - held),
    unallocatedMandateReceipts: sales.filter(
      (sale) => sale.isMandate && sale.commission == null && sale.received > 0,
    ).length,
    revenue: roundMoney(sales.reduce((t, x) => t + (x.revenue || 0), 0)),
    expenses: roundMoney(
      rows
        .filter((x) => x.kind === "gastos")
        .reduce((t, x) => t + Number(x.v.amount || 0), 0),
    ),
  };
}
