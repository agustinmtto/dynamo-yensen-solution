import assert from "node:assert/strict";
import { test } from "node:test";
import type { Item, Fields } from "../app/business";
import { financeSummary } from "../app/finance";
import { cashAccountsData } from "../app/gestion/cashAccountsData";

const item = (id: string, kind: string, v: Fields): Item => ({
  id,
  kind,
  v,
  rev: 1,
  issue: "",
  suggest: "",
});

test("Caja y bancos distingue saldos iniciales, ingresos, egresos y fondos de titulares", () => {
  const rows = [
    item("initialCash", "cuentas", {
      category: "Saldo inicial",
      account: "Caja",
      operation: "Ingreso",
      amount: 500,
      date: "2026-12-01",
    }),
    item("initialBank", "cuentas", {
      category: "Saldo inicial",
      account: "Banco",
      operation: "Ingreso",
      amount: 1000,
      date: "2026-12-01",
    }),
    item("sale", "ventas", {
      entryType: "Mandato de venta",
      amount: 1000,
      commissionAmount: 200,
      date: "2026-12-01",
    }),
    item("payment", "pagos", {
      sale: "sale",
      amount: 1000,
      method: "Transferencia",
      account: "banco",
      date: "2026-12-02",
    }),
    item("expense", "gastos", {
      amount: 250,
      method: "Efectivo",
      account: "Caja",
      date: "2026-12-03",
    }),
    item("settlement", "cuentas", {
      settlement: "Mandato",
      sale: "sale",
      account: "Banco",
      operation: "Egreso",
      amount: 200,
      date: "2026-12-04",
    }),
    item("unassigned", "cuentas", {
      amount: 90,
      operation: "Ingreso",
      date: "2026-12-05",
    }),
  ];
  const summary = financeSummary(rows);
  const data = cashAccountsData(summary);
  assert.equal(summary.net, 2050);
  assert.equal(summary.held, 600);
  assert.equal(summary.available, 1450);
  assert.equal(data.accounts.length, 2);
  const cash = data.accounts.find((a) => a.name === "Caja")!;
  const bank = data.accounts.find((a) => a.name === "Banco")!;
  assert.deepEqual(
    [cash.initial, cash.income, cash.expenses, cash.net],
    [500, 0, 250, 250],
  );
  assert.deepEqual(
    [bank.initial, bank.income, bank.expenses, bank.net],
    [1000, 1000, 200, 1800],
  );
  assert.equal(data.withoutInitial, 0);
  assert.deepEqual(
    data.unassigned.map((r) => r.id),
    ["unassigned"],
  );
});

test("El dinero disponible queda pendiente de confirmación cuando una comisión cobrada no está definida", () => {
  const rows = [
    item("sale", "ventas", {
      entryType: "Mandato de venta",
      amount: 1000,
      date: "2026-12-01",
    }),
    item("payment", "pagos", {
      sale: "sale",
      amount: 1000,
      method: "Efectivo",
      account: "Caja",
      date: "2026-12-02",
    }),
    item("old", "cuentas", {
      account: "Caja",
      operation: "Egreso",
      amount: 200,
    }),
  ];
  const summary = financeSummary(rows);
  assert.equal(summary.unallocatedMandateReceipts, 1);
  const data = cashAccountsData(summary);
  assert.equal(data.withoutInitial, 1);
  assert.equal(data.review, 1);
  assert.equal(data.accounts[0].net, 800);
});

test("Gestión agrupa por identificador, conserva cuentas vacías y separa apertura de ingresos", () => {
  const accountRows = [
    item("opening", "cuentas", {
      account: "Salón",
      accountId: "1",
      category: "Saldo inicial",
      operation: "Ingreso",
      amount: 100.1,
      date: "2026-12-01",
    }),
    item("debit", "cuentas", {
      account: "Salón",
      accountId: "1",
      category: "Ajuste excepcional",
      operation: "Egreso",
      amount: 0.2,
      date: "2026-12-01",
    }),
    item("deposit", "cuentas", {
      account: "Salon",
      accountId: "2",
      category: "Movimiento bancario",
      operation: "Ingreso",
      amount: 20.3,
      date: "2026-12-01",
    }),
  ];
  const summary = financeSummary(accountRows, [
    { id: "1", nombre: "Salón", tipo: "caja" },
    { id: "2", nombre: "Salon", tipo: "banco" },
    { id: "3", nombre: "Nueva", tipo: "caja" },
  ]);
  assert.equal(summary.net, 120.2);
  const { accounts, unassigned } = cashAccountsData(summary);
  assert.equal(unassigned.length, 0);
  assert.deepEqual(
    accounts.map((a) => [
      a.name,
      a.cash,
      a.initial,
      a.income,
      a.expenses,
      a.net,
    ]),
    [
      ["Salón", true, 100.1, 0, 0.2, 99.9],
      ["Salon", false, 0, 20.3, 0, 20.3],
      ["Nueva", true, 0, 0, 0, 0],
    ],
  );
});
