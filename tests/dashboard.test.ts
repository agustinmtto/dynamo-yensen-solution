import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Fields, Item } from "../app/business";
import { day } from "../app/model";
import { cashRows } from "../app/finance";
import { Dashboard } from "../app/gestion/Dashboard";
import { CountUp } from "../app/gestion/CountUp";
import { FinanceDashboard } from "../app/gestion/FinanceDashboard";
import { dashboardData } from "../app/gestion/dashboardData";

const item = (id: string, kind: string, v: Fields): Item => ({
  id,
  kind,
  v,
  rev: 1,
  issue: "",
  suggest: "",
});

test("Los indicadores conservan el importe exacto y accesible sin animación", () => {
  for (const [value, expected] of [
    [-10342.45, "$ -10.342,45"],
    [0, "$ 0"],
    [1250000, "$ 1.250.000"],
  ] as const) {
    const html = renderToStaticMarkup(
      createElement(CountUp, {
        value,
        format: (n) => "$ " + n.toLocaleString("es-AR"),
      }),
    );
    assert.ok(html.includes('<span aria-hidden="true"></span>'));
    assert.equal(html.replace(/<[^>]*>/g, ""), expected);
  }
});

test("Inicio cuenta unidades cerradas de cada tipo, por mes y hasta hoy", () => {
  const rows = [
    item("own", "ventas", {
      entryType: "Propio",
      amount: 1000,
      date: "2026-12-05",
    }),
    item("mandate", "ventas", {
      entryType: "Mandato de venta",
      amount: 9000,
      date: "2026-12-07",
    }),
    item("previous", "ventas", { entryType: "Propio", date: "2026-11-10" }),
    item("latePrevious", "ventas", {
      entryType: "Mandato de venta",
      date: "2026-11-28",
    }),
    item("future", "ventas", { entryType: "Propio", date: "2026-12-25" }),
    item("cancelled", "ventas", {
      entryType: "Propio",
      status: "Anulada",
      date: "2026-12-05",
    }),
    item("undated", "ventas", { entryType: "Propio" }),
  ];
  const data = dashboardData(rows, "2026-12-15");
  assert.deepEqual(data.current, {
    start: "2026-12-01",
    end: "2026-12-15",
    own: 1,
    mandates: 1,
    total: 2,
  });
  assert.equal(data.months.length, 6);
  assert.deepEqual(data.months[4], {
    start: "2026-11-01",
    end: "2026-11-30",
    own: 1,
    mandates: 1,
    total: 2,
  });
  assert.equal(data.months[0].total, 0);
  assert.equal(data.undatedSales, 1);
  // Financial operations do not change the operational indicators.
  assert.deepEqual(
    dashboardData(
      [
        ...rows,
        item("expense", "gastos", { amount: 150, date: "2026-12-04" }),
        item("payment", "pagos", {
          amount: 200,
          method: "Efectivo",
          account: "Caja",
        }),
        item("plan", "planes", { opening: 1000 }),
        item("cheque", "cheques", { status: "Emitido", due: "2026-12-15" }),
      ],
      "2026-12-15",
    ),
    data,
  );
});

test("Inicio distingue stock propio completo, clasificación y vencimientos de mandatos activos", () => {
  const historic = {
    ...item("historic", "mandatos", {
      status: "Por confirmar",
      due: "2026-12-15",
    }),
    issue: "Revisar fecha histórica",
  };
  const rows = [
    item("own", "vehiculos", { entryType: "Propio", state: "Disponible" }),
    item("mandate", "vehiculos", {
      entryType: "Mandato de venta",
      state: "Disponible",
    }),
    item("reserved", "vehiculos", { entryType: "Propio", state: "Reservado" }),
    item("preparing", "vehiculos", {
      entryType: "Propio",
      state: "En preparación",
    }),
    item("sold", "vehiculos", { entryType: "Propio", state: "Vendido" }),
    item("unknown", "vehiculos", { state: "Disponible" }),
    item("unknownPreparing", "vehiculos", { state: "En preparación" }),
    item("archived", "vehiculos", { state: "Fuera de stock" }),
    item("client", "clientes", { name: "A" }),
    item("activeMandate", "mandatos", { status: "Activo", due: "2027-01-10" }),
    item("overdueMandate", "mandatos", { status: "Vencido", mandateState: "activo", due: "2026-12-10" }),
    item("closedExpired", "mandatos", { status: "Vencido", mandateState: "vencido", due: "2026-12-09" }),
    item("laterMandate", "mandatos", { status: "Activo", due: "2027-02-10" }),
    item("soldMandate", "mandatos", { status: "Vendido", due: "2026-12-20" }),
    historic,
  ];
  const data = dashboardData(rows, "2026-12-15");
  assert.deepEqual(
    {
      total: data.stock.total,
      available: data.stock.available,
      reserved: data.stock.reserved,
      preparing: data.stock.preparing,
    },
    { total: 3, available: 1, reserved: 1, preparing: 1 },
  );
  assert.deepEqual(
    data.stock.unclassified.map((r) => r.id),
    ["unknown", "unknownPreparing"],
  );
  assert.equal(data.mandates.active, 3);
  assert.equal(data.mandates.upcoming, 1);
  assert.equal(data.mandates.overdue, 1);
  assert.deepEqual(
    data.mandates.alerts.map((r) => r.id),
    ["overdueMandate", "activeMandate"],
  );
  assert.equal(data.contacts.enabled, false);
});

test("Las consultas se muestran cuando hay seguimiento y excluyen los contactos cerrados o futuros", () => {
  const rows = [
    item("historic", "clientes", { source: "Cuotas" }),
    item("new", "clientes", { stage: "Nuevo" }),
    item("past", "clientes", { stage: "Contactado", follow: "2026-12-11" }),
    item("today", "clientes", {
      stage: "Visita agendada",
      follow: "2026-12-15",
    }),
    item("future", "clientes", { stage: "Contactado", follow: "2026-12-18" }),
    item("closed", "clientes", { stage: "Cerrado", follow: "2026-12-10" }),
  ];
  const data = dashboardData(rows, "2026-12-15");
  assert.equal(data.contacts.enabled, true);
  assert.deepEqual(
    data.contacts.pending.map((r) => r.id),
    ["past", "new", "today"],
  );
  assert.equal(data.contacts.overdue, 1);
});

test("Los paneles renderizan indicadores operativos y monetarios en sus pantallas correspondientes", () => {
  const rows = [
    item("client", "clientes", {}),
    item("car", "vehiculos", { entryType: "Propio", state: "Disponible" }),
    item("sale", "ventas", {
      entryType: "Propio",
      amount: 100,
      date: "2026-12-01",
    }),
  ];
  const open = () => {};
  const home = renderToStaticMarkup(
    createElement(Dashboard, {
      canSeeSales: true,
      canSeeStock: true,
      canSeeMandates: true,
      rows,
      open,
    }),
  );
  const finance = renderToStaticMarkup(
    createElement(FinanceDashboard, { rows, ledger: cashRows(rows), open }),
  );
  for (const label of [
    "Stock propio",
    "Mandatos activos",
    "Unidades vendidas por mes",
  ]) {
    assert.ok(home.includes(label));
    assert.ok(!finance.includes(label));
  }
  assert.doesNotMatch(home, /Ventas cerradas este mes|Consultas por seguir/);
  assert.doesNotMatch(
    finance,
    /Ingresos y gastos por mes|Importes registrados en el período/,
  );
  for (const label of [
    "Caja y bancos",
    "Cobros acreditados",
    "Por cobrar a clientes",
    "Por liquidar a titulares",
    "Créditos por pagar",
    "Gastos por pagar",
    "Cheques por debitar",
    "Ventas propias y comisiones",
    "Disponible para Yensen",
    "Cheques por cobrar",
  ]) {
    assert.ok(finance.includes(label));
    assert.ok(!home.includes(label));
  }
});

test("Inicio reúne las ventas y solo propone tareas comerciales", () => {
  const rows = [
    {
      ...item("unknown", "vehiculos", { state: "Disponible" }),
      issue: "Registro incompleto",
    },
    item("own", "ventas", { date: day(), entryType: "Propio" }),
    item("other", "ventas", { date: day(), entryType: "Mandato de venta" }),
    item("client", "clientes", { name: "Ana", stage: "Nuevo" }),
    item("mandate", "mandatos", { name: "Eva", status: "Activo", due: day(4) }),
  ];
  const html = renderToStaticMarkup(
    createElement(Dashboard, {
      canSeeSales: true,
      canSeeStock: true,
      canSeeMandates: true,
      rows,
      open: () => {},
    }),
  );
  assert.doesNotMatch(
    html,
    /Datos para revisar|Revisar datos|#revision|sin clasificar|Ventas cerradas este mes|Acciones operativas/i,
  );
  assert.match(
    html,
    /class="operational-bar-value"><data class="count-up" value="2"/,
  );
  assert.match(html, /Clientes por contactar.*Ana.*Ver contacto/);
  assert.match(html, /Eva.*Vence el.*Gestionar mandato/);
});

test("El resumen de Finanzas separa importes confirmados, parciales y ausentes", () => {
  const rows = [
    item("old", "gastos", { amount: 25 }),
    item("expense", "gastos", { amount: 100, date: day(), category: "Fijo" }),
    item("missing", "gastos", { date: day(), category: "Fijo" }),
    item("uncertain", "cheques", {
      name: "999",
      status: "Por confirmar",
      due: day(),
    }),
    item("confirmed", "cheques", {
      name: "123",
      category: "Propio",
      amount: 45,
      status: "Emitido",
      due: day(),
    }),
  ];
  const html = renderToStaticMarkup(
    createElement(FinanceDashboard, {
      rows,
      ledger: cashRows(rows),
      open: () => {},
    }),
  );
  const visible = (markup: string) => markup.replace(/<[^>]*>/g, "");
  const checkText = (markup: string) =>
    assert.doesNotMatch(
      visible(markup),
      /999|Revisar|por confirmar|sin fecha|por validar|sin medio informado/i,
    );
  checkText(html);
  assert.throws(
    () => checkText(html + "<span>999</span>"),
    assert.AssertionError,
  );
  assert.match(html, /123.*Gestionar cheque/);
  assert.match(
    html.replace(/<[^>]*>/g, ""),
    /Gastos generales.*\$ 100 \(parcial\)/,
  );
  assert.match(html, /Cobros acreditados.*aria-label="Sin datos"/);
  assert.match(html, /Cheques por cobrar.*\$ 0/);
  assert.match(html, /Desglose del período.*Gastos por categoría.*Fijo/);
});
