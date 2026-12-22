import assert from "node:assert/strict";
import { test } from "node:test";
import type { Fields, Item } from "../app/business";
import { financeDashboardData } from "../app/gestion/financeDashboardData";

const item = (id: string, kind: string, v: Fields): Item => ({
  id,
  kind,
  v,
  rev: 1,
  issue: "",
  suggest: "",
});

test("El período de Finanzas selecciona meses calendario y desglosa el valor de los mandatos", () => {
  const rows = [
    item("own", "ventas", {
      date: "2026-01-02",
      entryType: "Propio",
      amount: 1000,
    }),
    item("mandate", "ventas", {
      date: "2026-01-03",
      entryType: "Mandato de venta",
      amount: 2000,
      commissionAmount: 300,
    }),
    item("november", "ventas", {
      date: "2025-11-22",
      entryType: "Propio",
      amount: 700,
    }),
    item("october", "ventas", {
      date: "2025-10-31",
      entryType: "Propio",
      amount: 200,
    }),
    item("future", "ventas", {
      date: "2026-01-20",
      entryType: "Propio",
      amount: 100,
    }),
    item("cancelled", "ventas", {
      date: "2026-01-02",
      status: "Anulada",
      amount: 600,
    }),
    item("fixed", "gastos", {
      category: "Fijo",
      date: "2026-01-12",
      amount: 90,
    }),
    item("variable", "gastos", {
      category: "Variable",
      date: "2025-11-01",
      amount: 120,
    }),
    item("undated", "gastos", {
      category: "Fijo",
      amount: 500,
      period: "Enero",
    }),
  ];
  const month = financeDashboardData(rows, "month", "2026-01-15");
  assert.equal(month.sales.count, 2);
  assert.equal(month.sales.gross.total, 3000);
  assert.equal(month.sales.own.gross.total, 1000);
  assert.equal(month.sales.mandates.gross.total, 2000);
  assert.equal(month.sales.mandates.commission.total, 300);
  assert.equal(month.sales.mandates.owner.total, 1700);
  assert.equal(month.sales.revenue.total, 1300);
  assert.equal(month.months[0].revenue.total, 1300);
  assert.equal(month.months[0].expenses.total, 90);
  assert.equal(month.months.length, 1);
  const quarter = financeDashboardData(rows, "quarter", "2026-01-15");
  assert.deepEqual(quarter.range, { start: "2025-11-01", end: "2026-01-15" });
  assert.deepEqual(
    quarter.months.map((m) => m.sales.total),
    [700, 0, 3000],
  );
  assert.equal(quarter.expenses.total, 210);
  assert.equal(
    quarter.expenses.categories.find((c) => c.category === "Variable")?.total,
    120,
  );
  assert.equal(quarter.expenses.undated, 1);
  const year = financeDashboardData(rows, "year", "2026-05-15");
  assert.deepEqual(year.range, { start: "2026-01-01", end: "2026-05-15" });
  assert.equal(year.months.length, 5);
  assert.equal(year.sales.gross.total, 3100);
});

test("Finanzas cuenta efectivo, transferencias y cheques por acreditación, sin duplicar una conciliación", () => {
  const rows = [
    item("sale", "ventas", {
      date: "2026-07-01",
      entryType: "Propio",
      amount: 1000,
    }),
    item("cash", "pagos", {
      sale: "sale",
      method: "Efectivo",
      date: "2026-08-01",
      account: "Caja",
      amount: 100,
    }),
    item("transfer", "cuotas", {
      operation: "Cobro del cliente",
      status: "Registrado",
      method: "Transferencia",
      date: "2026-08-02",
      account: "Banco",
      amount: 200,
    }),
    item("payment", "pagos", {
      sale: "sale",
      check: "cheque",
      method: "Cheque",
      date: "2026-07-01",
      amount: 300,
    }),
    item("cheque", "cheques", {
      operationId: "payment",
      bankMovement: "bank",
      category: "Tercero",
      status: "Cobrado",
      amount: 300,
      settlementAccount: "Banco",
      settlementDate: "2026-08-03",
      due: "2026-08-02",
    }),
    item("bank", "cuentas", {
      operation: "Ingreso",
      amount: 300,
      date: "2026-08-03",
      account: "Banco",
    }),
    item("standaloneCheque", "cheques", {
      category: "Tercero",
      status: "Cobrado",
      amount: 50,
      settlementDate: "2026-08-05",
      settlementAccount: "Banco",
    }),
    item("uncollected", "cheques", {
      category: "Tercero",
      status: "En cartera",
      amount: 400,
      due: "2026-08-05",
    }),
    item("owner", "pagos", {
      sale: "sale",
      method: "Transferencia",
      destination: "Titular",
      date: "2026-08-02",
      account: "Banco",
      amount: 500,
    }),
    item("trade", "pagos", {
      sale: "sale",
      method: "Vehículo recibido",
      date: "2026-08-04",
      amount: 400,
    }),
    item("loan", "creditos", {
      account: "Banco",
      date: "2026-08-04",
      amount: 300,
    }),
    item("legacy", "cuotas", {
      status: "Registrado",
      operation: "Cobro del cliente",
      date: "2026-08-05",
      amount: 500,
    }),
  ];
  const data = financeDashboardData(rows, "quarter", "2026-08-10");
  assert.equal(data.sales.gross.total, 1000);
  assert.equal(data.collected.total, 650);
  assert.equal(
    data.collected.methods.find((m) => m.method === "Efectivo")?.total,
    100,
  );
  assert.equal(
    data.collected.methods.find((m) => m.method === "Transferencia")?.total,
    200,
  );
  assert.equal(
    data.collected.methods.find((m) => m.method === "Cheque")?.total,
    350,
  );
  assert.equal(data.collected.unverified, 1);
  assert.deepEqual(
    data.months.map((m) => [m.sales.total, m.collected.total]),
    [
      [0, 0],
      [1000, 0],
      [0, 650],
    ],
  );
});

test("Los pendientes reflejan el estado actual independientemente del período seleccionado", () => {
  const rows = [
    item("client", "clientes", {}),
    item("plan", "planes", { client: "client", opening: 1000 }),
    item("payment", "cuotas", {
      plan: "plan",
      operation: "Cobro del cliente",
      status: "Registrado",
      amount: 600,
    }),
    item("late1", "cuotas", {
      plan: "plan",
      operation: "Cobro del cliente",
      status: "Programado",
      amount: 300,
      due: "2026-01-01",
    }),
    item("late2", "cuotas", {
      plan: "plan",
      operation: "Cobro del cliente",
      status: "Programado",
      amount: 300,
      due: "2026-02-01",
    }),
    item("future", "cuotas", {
      plan: "plan",
      operation: "Cobro del cliente",
      status: "Programado",
      amount: 60,
      due: "2026-12-15",
    }),
    item("unverified", "cuotas", {
      plan: "plan",
      operation: "Cobro del cliente",
      status: "Por confirmar",
      amount: 200,
      due: "2026-01-02",
    }),
    item("closedPlan", "planes", { client: "client", opening: 0 }),
    item("stale", "cuotas", {
      plan: "closedPlan",
      status: "Programado",
      operation: "Cobro del cliente",
      amount: 500,
      due: "2026-01-01",
    }),
    item("mandateSale", "ventas", {
      entryType: "Mandato de venta",
      date: "2026-02-01",
      amount: 3000,
      commissionAmount: 500,
    }),
    item("mandatePayment", "pagos", {
      sale: "mandateSale",
      method: "Transferencia",
      account: "Banco",
      date: "2026-02-01",
      amount: 1000,
    }),
    item("liquidation", "cuentas", {
      sale: "mandateSale",
      settlement: "Mandato",
      operation: "Egreso",
      account: "Banco",
      amount: 100,
      date: "2026-02-04",
    }),
    item("own", "vehiculos", { entryType: "Propio", state: "Disponible" }),
    item("mandateCar", "vehiculos", {
      entryType: "Mandato de venta",
      state: "Disponible",
    }),
    item("unknownCar", "vehiculos", { state: "Disponible" }),
    item("cheque", "cheques", {
      category: "Propio",
      status: "Emitido",
      due: "2026-12-17",
    }),
    item("anotherCheque", "cheques", {
      category: "Propio",
      status: "Emitido",
      due: "2026-12-20",
    }),
    item("cashed", "cheques", { status: "Cobrado", due: "2026-12-11" }),
    item("activeMandate", "mandatos", { status: "Activo", due: "2027-01-09" }),
    item("closedMandate", "mandatos", { status: "Vendido", due: "2026-12-12" }),
  ];
  const month = financeDashboardData(rows, "month", "2026-12-10");
  const year = financeDashboardData(rows, "year", "2026-12-10");
  assert.equal(month.sales.count, 0);
  assert.equal(year.sales.count, 1);
  assert.equal(month.receivables.active, 1);
  assert.equal(month.receivables.total, 400);
  assert.equal(month.receivables.overdue, 400);
  assert.deepEqual(
    month.receivables.overdueItems.map((r) => [r.record.id, r.amount]),
    [
      ["late1", 300],
      ["late2", 100],
      ["unverified", undefined],
    ],
  );
  assert.deepEqual(
    month.alerts.cheques.map((r) => r.id),
    ["cheque"],
  );
  assert.equal(month.alerts.pending, 2400);
  assert.equal(month.alerts.held, 900);
  assert.equal(month.cash.net, 900);
  assert.equal(month.cash.available, 0);
  assert.equal(month.payableToOwners.pending, 2400);
  assert.equal(month.payableToOwners.held, 900);
  assert.deepEqual(month.receivables, year.receivables);
  assert.deepEqual(month.alerts, year.alerts);
  assert.deepEqual(month.cash, year.cash);
  assert.deepEqual(month.credits, year.credits);
  assert.deepEqual(month.cheques, year.cheques);
  assert.deepEqual(month.pendingExpenses, year.pendingExpenses);
});

test("Finanzas separa ingresos propios de importes por confirmar y muestra obligaciones vigentes", () => {
  const rows = [
    item("sale", "ventas", {
      entryType: "Propio",
      amount: 500,
      date: "2026-12-01",
    }),
    item("unknown", "ventas", {
      entryType: "Mandato de venta",
      amount: 10000,
      date: "2026-12-01",
    }),
    item("opening", "cuentas", {
      account: "Caja",
      amount: 500,
      operation: "Ingreso",
      date: "2026-11-01",
    }),
    item("credit", "creditos", {
      amount: 1000,
      account: "Banco",
      date: "2026-11-01",
    }),
    item("creditPayment", "vencimientos", {
      credit: "credit",
      amount: 200,
      method: "Transferencia",
      account: "Banco",
      operation: "Pago del crédito",
      status: "Registrado",
      date: "2026-12-02",
    }),
    item("creditDue", "vencimientos", {
      credit: "credit",
      amount: 600,
      operation: "Pago del crédito",
      status: "Programado",
      due: "2026-12-12",
    }),
    item("creditNext", "vencimientos", {
      credit: "credit",
      amount: 600,
      operation: "Pago del crédito",
      status: "Programado",
      due: "2026-12-17",
    }),
    item("ownCheque", "cheques", {
      category: "Propio",
      status: "Emitido",
      amount: 100,
      due: "2026-12-20",
    }),
    item("receivedCheque", "cheques", {
      category: "Tercero",
      status: "En cartera",
      amount: 150,
    }),
    item("deliveredCheque", "cheques", {
      category: "Tercero",
      status: "Entregado",
      amount: 200,
    }),
    item("uncertain", "cheques", {
      category: "Propio",
      status: "Por confirmar",
      amount: 1000,
    }),
    item("pending", "gastos", {
      method: "Pendiente",
      amount: 80,
      date: "2026-11-01",
    }),
    item("paid", "gastos", {
      method: "Efectivo",
      amount: 50,
      account: "Caja",
      date: "2026-12-02",
    }),
    item("legacy", "gastos", { amount: 90 }),
  ];
  const data = financeDashboardData(rows, "month", "2026-12-15");
  assert.deepEqual(data.sales.revenue, { total: 500, count: 1, missing: 1 });
  assert.equal(data.months[0].revenue.total, 500);
  assert.equal(data.months[0].expenses.total, 50);
  assert.deepEqual(data.cash.accountTotals, [
    { name: "Caja", net: 450 },
    { name: "Banco", net: 800 },
  ]);
  assert.equal(data.cash.net, 1250);
  assert.equal(data.credits.total, 800);
  assert.deepEqual(
    data.credits.scheduled.map((entry) => entry.amount),
    [600, 200],
  );
  assert.equal(data.cheques.own.total, 100);
  assert.equal(data.cheques.received.total, 150);
  assert.equal(data.cheques.unconfirmed, 1);
  assert.equal(data.pendingExpenses.total, 80);
  assert.equal(data.pendingExpenses.unverified, 1);
  assert.equal(data.expenses.total, 50);
});

test("El gasto del período conserva el importe original y el pendiente descuenta los pagos", () => {
  const report = financeDashboardData(
    [
      item("expense", "gastos", {
        date: "2026-12-01",
        amount: 1500,
        outstanding: 1000,
        method: "Pendiente",
        category: "Fijo",
      }),
      item("done", "gastos", {
        date: "2026-12-01",
        amount: 500,
        outstanding: 0,
        method: "Pagado",
        category: "Fijo",
      }),
    ],
    "month",
    "2026-12-22",
  );
  assert.equal(report.expenses.total, 2000);
  assert.equal(report.pendingExpenses.total, 1000);
  assert.equal(report.pendingExpenses.count, 1);
});
