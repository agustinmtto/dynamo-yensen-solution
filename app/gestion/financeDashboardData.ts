import {
  balance,
  byId,
  choices,
  due,
  operationFor,
  workshopOutstanding,
  type Item,
  type PanelAccount,
} from "../business";
import {
  accountBalances,
  cashRows,
  operationOrigin,
  roundMoney,
  saleSettlement,
} from "../finance";
import { day } from "../model";
import {
  inPeriod,
  monthPeriod,
  registeredSales,
  validDate,
} from "./dashboardData";

type Amounts = { total: number; count: number; missing: number };

export function validAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function amounts(records: Item[]): Amounts {
  const known = records.filter((r) => validAmount(r.v.amount));
  return {
    total: roundMoney(known.reduce((sum, r) => sum + Number(r.v.amount), 0)),
    count: known.length,
    missing: records.length - known.length,
  };
}

function customerPayment(record: Item) {
  return (
    record.v.destination !== "Titular" &&
    ((record.kind === "pagos" && record.v.method !== "Vehículo recibido") ||
      (record.kind === "cuotas" &&
        record.v.status === "Registrado" &&
        operationFor(record) === "Cobro del cliente"))
  );
}

function customerReceipt(
  movement: Item,
  rows: Item[],
  index: Map<string, Item>,
) {
  if (movement.v.operation !== "Ingreso") return false;
  const source = index.get(String(movement.v.operationId));
  if (!source || source.v.destination === "Titular") return false;
  if (customerPayment(source) || source.kind === "ventas") return true;
  if (
    source.kind !== "cheques" ||
    source.v.category !== "Tercero" ||
    source.v.status !== "Cobrado"
  )
    return false;

  const origin = operationOrigin(source, rows);
  return origin
    ? customerPayment(origin) || origin.kind === "ventas"
    : index.get(String(source.v.client))?.kind === "clientes";
}

export type FinancePeriod = "month" | "quarter" | "year";
type CollectionMethod =
  "Efectivo" | "Transferencia" | "Cheque" | "Sin medio informado";
const collectionMethods: CollectionMethod[] = [
  "Efectivo",
  "Transferencia",
  "Cheque",
  "Sin medio informado",
];

function collectionMethod(
  movement: Item,
  rows: Item[],
  index: Map<string, Item>,
): CollectionMethod | undefined {
  if (movement.v.operation !== "Ingreso" || !movement.v.account) return;
  const source = index.get(String(movement.v.operationId));
  if (source?.v.destination === "Titular") return;
  const cheque =
    source?.kind === "cheques"
      ? source
      : index.get(String(movement.v.check || source?.v.check)) ||
        (source?.v.method === "Cheque"
          ? rows.find(
              (r) => r.kind === "cheques" && r.v.operationId === source.id,
            )
          : undefined);
  if (cheque?.kind === "cheques") {
    if (
      cheque.v.category !== "Tercero" ||
      cheque.v.status !== "Cobrado" ||
      cheque.v.destination === "Titular"
    )
      return;
    const origin = operationOrigin(cheque, rows);
    if (origin && !customerPayment(origin) && origin.kind !== "ventas") return;
    return "Cheque";
  }
  if (!customerReceipt(movement, rows, index) || source?.v.method === "Cheque")
    return;
  if (source?.v.method === "Efectivo" || source?.v.method === "Transferencia")
    return source.v.method;
  return "Sin medio informado";
}

function totalKnown(values: unknown[]) {
  const known = values.filter(validAmount);
  return {
    total: roundMoney(known.reduce((sum, value) => sum + value, 0)),
    count: known.length,
    missing: values.length - known.length,
  };
}

type ScheduledPayment = { record: Item; amount?: number; verified: boolean };

function scheduledPayments(
  rows: Item[],
  balances: Map<string, number | undefined>,
  kind: "cuotas" | "vencimientos",
  limit: string,
) {
  const key = kind === "cuotas" ? "plan" : "credit";
  const operation =
    kind === "cuotas" ? "Cobro del cliente" : "Pago del crédito";
  const remaining = new Map(balances);
  const scheduled = rows
    .filter(
      (r) =>
        r.kind === kind &&
        ["Programado", "Por confirmar"].includes(String(r.v.status)) &&
        operationFor(r) === operation &&
        validDate(due(r)) &&
        due(r) <= limit,
    )
    .sort((a, b) => due(a).localeCompare(due(b)));
  const result: ScheduledPayment[] = [];
  for (const record of scheduled) {
    const id = String(record.v[key]);
    if (record.v.status === "Por confirmar" || balances.get(id) == null) {
      result.push({ record, verified: false });
      continue;
    }
    const available = remaining.get(id) || 0;
    if (available <= 0) continue;
    if (!validAmount(record.v.amount)) {
      result.push({ record, verified: false });
      continue;
    }
    const amount = Math.min(available, record.v.amount);
    if (!amount) continue;
    remaining.set(id, roundMoney(available - amount));
    result.push({ record, amount, verified: true });
  }
  return result.sort(
    (a, b) =>
      Number(b.verified) - Number(a.verified) ||
      due(a.record).localeCompare(due(b.record)),
  );
}

function receivables(rows: Item[], today: string, limit: string) {
  const plans = rows.filter((r) => r.kind === "planes");
  const planBalances = new Map(
    plans.map((plan) => [plan.id, balance(plan, rows)]),
  );
  const active = plans.filter((plan) => (planBalances.get(plan.id) ?? 0) > 0);
  const scheduled = scheduledPayments(rows, planBalances, "cuotas", limit);
  const overdueItems = scheduled.filter(({ record }) => due(record) < today);
  return {
    active: active.length,
    total: roundMoney(
      active.reduce((sum, plan) => sum + planBalances.get(plan.id)!, 0),
    ),
    overdue: roundMoney(
      overdueItems.reduce((sum, item) => sum + (item.amount || 0), 0),
    ),
    unverified: overdueItems.filter((item) => !item.verified).length,
    unknownPlans: plans.filter((plan) => planBalances.get(plan.id) == null)
      .length,
    overdueItems,
    upcomingItems: scheduled.filter(({ record }) => due(record) >= today),
  };
}

function creditsSummary(rows: Item[], limit: string) {
  const credits = rows.filter((r) => r.kind === "creditos");
  const balances = new Map(
    credits.map((credit) => [credit.id, balance(credit, rows)]),
  );
  const active = credits.filter((credit) => (balances.get(credit.id) ?? 0) > 0);
  return {
    active: active.length,
    total: roundMoney(
      active.reduce((sum, credit) => sum + balances.get(credit.id)!, 0),
    ),
    unknown: credits.filter((credit) => balances.get(credit.id) == null).length,
    scheduled: scheduledPayments(rows, balances, "vencimientos", limit),
  };
}

function ownRevenue(sales: ReturnType<typeof registeredSales>) {
  return totalKnown(
    sales.map(({ record, economics }) =>
      economics.isMandate ? economics.commission : record.v.amount,
    ),
  );
}

export function financeDashboardData(
  rows: Item[],
  selection: FinancePeriod,
  today = day(),
  ledger = cashRows(rows),
  accounts?: PanelAccount[],
) {
  const monthCount =
    selection === "year"
      ? Number(today.slice(5, 7))
      : selection === "quarter"
        ? 3
        : 1;
  const periods = Array.from({ length: monthCount }, (_, index) =>
    monthPeriod(today, index - monthCount + 1, index === monthCount - 1),
  );
  const range = { start: periods[0].start, end: today };
  const index = byId(rows);
  const sales = registeredSales(rows);
  const periodSales = sales.filter(({ record }) =>
    inPeriod(record.v.date, range),
  );
  const own = periodSales.filter(({ economics }) => !economics.isMandate);
  const mandates = periodSales.filter(({ economics }) => economics.isMandate);
  const collections = ledger.flatMap((record) => {
    const method = collectionMethod(record, rows, index);
    return method ? [{ record, method }] : [];
  });
  const periodCollections = collections.filter(({ record }) =>
    inPeriod(record.v.date, range),
  );
  const sourceIds = new Set(
    collections.map(({ record }) => record.v.operationId),
  );
  const unverifiedCollections = rows.filter(
    (record) =>
      customerPayment(record) &&
      !["Cheque", "Vehículo recibido"].includes(String(record.v.method)) &&
      !sourceIds.has(record.id) &&
      inPeriod(record.v.date, range),
  ).length;
  const flows = ledger.filter((r) => inPeriod(r.v.date, range));
  const workshops = rows
    .filter((r) => r.kind === "trabajos" && r.v.billing === "Facturado")
    .map((r) => workshopOutstanding(r, rows))
    .filter((value) => value > 0);
  const expenses = rows.filter((r) => r.kind === "gastos");
  const periodExpenses = expenses.filter((r) => inPeriod(r.v.date, range));
  const categories = [
    ...new Set([
      ...choices["gastos.category"],
      ...periodExpenses.map((r) => String(r.v.category || "Sin categoría")),
    ]),
  ]
    .map((category) => ({
      category,
      ...amounts(
        periodExpenses.filter(
          (r) => String(r.v.category || "Sin categoría") === category,
        ),
      ),
    }))
    .sort((a, b) => b.total - a.total);
  const dateAt = new Date(today + "T12:00:00Z");
  const chequeLimit = day(7, dateAt);

  const chequeRecords = rows.filter((r) => r.kind === "cheques");
  const ownCheques = chequeRecords.filter(
    (r) =>
      r.v.category === "Propio" &&
      ["Emitido", "Entregado"].includes(String(r.v.status)),
  );
  const receivedCheques = chequeRecords.filter(
    (r) =>
      r.v.category === "Tercero" &&
      ["En cartera", "Depositado"].includes(String(r.v.status)),
  );
  const unconfirmedCheques = chequeRecords.filter(
    (r) => r.v.status === "Por confirmar",
  );
  const cheques = chequeRecords
    .filter((r) => validDate(due(r)) && due(r) <= chequeLimit)
    .sort((a, b) => {
      const priority = (r: Item) =>
        r.v.status !== "Por confirmar" ? 0 : due(r) >= today ? 1 : 2;
      return priority(a) - priority(b) || due(a).localeCompare(due(b));
    });
  const settlements = sales
    .filter(
      ({ record, economics }) =>
        economics.isMandate &&
        (!validDate(record.v.date) || record.v.date <= today),
    )
    .map(({ record }) => ({ record, ...saleSettlement(record, rows) }));
  const pendingSettlements = settlements
    .filter((s) => s.commission == null || s.pending > 0)
    .sort((a, b) => b.held - a.held || b.pending - a.pending);

  const cash = accountBalances(rows, ledger, accounts);
  const held = roundMoney(
    pendingSettlements.reduce((sum, s) => sum + s.held, 0),
  );
  const pending = roundMoney(
    pendingSettlements.reduce((sum, s) => sum + s.pending, 0),
  );
  return {
    today,
    range,
    workshops: totalKnown(workshops),
    flows: {
      incoming: amounts(flows.filter((r) => operationFor(r) === "Ingreso")),
      outgoing: amounts(flows.filter((r) => operationFor(r) === "Egreso")),
    },
    cash: { ...cash, available: roundMoney(cash.net - held) },
    payableToOwners: {
      held,
      pending,
      unconfirmed: pendingSettlements.filter((s) => s.commission == null)
        .length,
      unallocatedReceipts: pendingSettlements.filter(
        (s) => s.commission == null && s.received > 0,
      ).length,
    },
    credits: creditsSummary(rows, chequeLimit),
    pendingExpenses: {
      ...amounts(
        expenses
          .filter((r) => r.v.method === "Pendiente")
          .map((r) => ({
            ...r,
            v: { ...r.v, amount: r.v.outstanding ?? r.v.amount },
          })),
      ),
      unverified: expenses.filter((r) => !r.v.method).length,
    },
    cheques: {
      own: amounts(ownCheques),
      received: amounts(receivedCheques),
      unconfirmed: unconfirmedCheques.length,
    },
    sales: {
      count: periodSales.length,
      gross: amounts(periodSales.map(({ record }) => record)),
      revenue: ownRevenue(periodSales),
      own: {
        count: own.length,
        gross: amounts(own.map(({ record }) => record)),
      },
      mandates: {
        count: mandates.length,
        gross: amounts(mandates.map(({ record }) => record)),
        commission: totalKnown(
          mandates.map(({ economics }) => economics.commission),
        ),
        owner: totalKnown(
          mandates.map(({ record, economics }) =>
            validAmount(record.v.amount) && validAmount(economics.commission)
              ? economics.owner
              : undefined,
          ),
        ),
      },
      undated: sales.filter(({ record }) => !validDate(record.v.date)).length,
    },
    collected: {
      ...amounts(periodCollections.map(({ record }) => record)),
      methods: collectionMethods.map((method) => ({
        method,
        ...amounts(
          periodCollections
            .filter((entry) => entry.method === method)
            .map(({ record }) => record),
        ),
      })),
      unverified: unverifiedCollections,
    },
    months: periods.map((period) => ({
      ...period,
      revenue: ownRevenue(
        periodSales.filter(({ record }) => inPeriod(record.v.date, period)),
      ),
      expenses: amounts(
        periodExpenses.filter((record) => inPeriod(record.v.date, period)),
      ),
      sales: amounts(
        periodSales
          .filter(({ record }) => inPeriod(record.v.date, period))
          .map(({ record }) => record),
      ),
      collected: amounts(
        periodCollections
          .filter(({ record }) => inPeriod(record.v.date, period))
          .map(({ record }) => record),
      ),
    })),
    expenses: {
      ...amounts(periodExpenses),
      categories,
      undated: expenses.filter((r) => !validDate(r.v.date)).length,
    },
    receivables: receivables(rows, today, chequeLimit),
    alerts: {
      cheques,
      settlements: pendingSettlements,
      pending,
      held,
    },
  };
}
