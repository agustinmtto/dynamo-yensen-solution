import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cashRows, financeSummary, saleSettlement } from "../app/finance";
import { toggleReservation } from "../app/api/reservations";
import { registerSale, settleMandate } from "../app/api/sales";
import { DatabaseSync } from "node:sqlite";
import { change, stock, rows } from "../app/api/storage";
import {
  readMoney,
  workshopOutstanding,
  financingTotals,
  signedAmount,
  clientAccounts,
  balance,
  related,
  due,
  type Fields,
  type Item,
} from "../app/business";
function isolated() {
  const db = new DatabaseSync(":memory:");
  db.exec(
    "create table records(id text primary key,kind text,body text,rev integer); create table changes(id text,time text,previous text,current text)",
  );
  async function add(kind: string, v: Fields, old?: Item) {
    if (kind === "planes" && !old) {
      const row: Item = {
        id: randomUUID(),
        kind,
        v,
        rev: 1,
        issue: "",
        suggest: "",
      };
      db.prepare("INSERT INTO records VALUES(?,?,?,?)").run(
        row.id,
        row.kind,
        JSON.stringify(row),
        1,
      );
      return row;
    }
    const response = change(db, { kind, v, id: old?.id, rev: old?.rev });
    assert.equal(response.status, 200);
    return (await response.json()).row as Item;
  }
  return { db, add };
}
test("Prototipo SQLite · Las cuotas registradas actualizan el saldo. Las programadas solo aparecen en la agenda", async () => {
  const { db, add } = isolated();
  try {
    const customer = await add("clientes", { name: "A" });
    const plan = await add("planes", { client: customer.id, opening: 450.15 });
    await add("cuotas", {
      plan: plan.id,
      status: "Registrado",
      date: "2026-12-19",
      operation: "Cobro del cliente",
      amount: 350.1,
    });
    const dueRow = await add("cuotas", {
      plan: plan.id,
      status: "Programado",
      due: "2027-01-13",
      operation: "Cobro del cliente",
      amount: 100.05,
    });
    assert.equal(balance(plan, rows(db)), 100.05);
    assert.equal(related(customer, rows(db)).length, 3);
    assert.equal(due(dueRow), "2027-01-13");
    const paid = await add(
      "cuotas",
      { ...dueRow.v, date: "2027-01-13", status: "Registrado" },
      dueRow,
    );
    assert.equal(balance(plan, rows(db)), 0);
    assert.equal(due(paid), "");
    assert.equal(change(db, { ...dueRow }).status, 409);
  } finally {
    db.close();
  }
});
test("Prototipo SQLite · Pagos de taller y trabajos no se duplican, y las fichas privadas quedan fuera del portal", async () => {
  const { db, add } = isolated();
  try {
    const car = await add("vehiculos", {
      brand: "Ford",
      model: "A",
      body: "Sedán",
      gear: "Manual",
      entryType: "Propio",
      photo: "data:image/webp;base64,YQ==",
      plate: "interno",
      opening: 5,
      state: "Disponible",
    });

    const shop = await add("mecanicos", { name: "B" });
    const work = await add("trabajos", {
      name: "Arreglo",
      car: car.id,
      shop: shop.id,
      date: "2026-12-20",
      invoice: "A001",
      amount: 100,
    });
    assert.equal(balance(shop, rows(db)), 100);
    const ch = await add("cheques", {
      category: "Propio",
      status: "Emitido",
      account: "Banco",
      beneficiary: "Taller",
      amount: 100,
      shop: shop.id,
      name: "001",
      due: "2027-01-09",
    });
    assert.equal(
      change(db, {
        kind: "movimientos",
        v: { shop: shop.id, operation: "Factura del taller", amount: 100 },
      }).status,
      400,
    );
    await add("movimientos", {
      shop: shop.id,
      operation: "Pago al taller",
      work: work.id,
      date: "2026-12-20",
      amount: 100,
      check: ch.id,
    });
    assert.equal(balance(shop, rows(db)), 0);
    assert.equal(balance(car, rows(db)), 100);
    assert.equal(
      related(ch, rows(db)).filter((x) => x.kind === "movimientos").length,
      1,
    );
    assert.equal(stock(db).length, 1);
    assert.ok(!JSON.stringify(stock(db)).includes("interno"));
    await add("vehiculos", { ...car.v, state: "Reservado" }, car);
    assert.equal(stock(db).length, 0);
    assert.equal(change(db, { kind: "cheques", v: ch.v }).status, 400);
  } finally {
    db.close();
  }
});

test("Prototipo SQLite · Las fichas agrupan por cliente y separan cuotas a confirmar de pagos registrados", async () => {
  const { db, add } = isolated();
  try {
    const client = await add("clientes", { name: "A" });
    const other = await add("clientes", { name: "A" });
    const plan = await add("planes", { client: client.id, opening: 1000 });
    await add("planes", { client: client.id, opening: 50 });
    await add("cuotas", {
      plan: plan.id,
      status: "Por confirmar",
      operation: "Cobro del cliente",
      amount: 500,
    });
    await add("cuotas", {
      plan: plan.id,
      status: "Registrado",
      date: "2026-12-19",
      operation: "Cobro del cliente",
      amount: 200,
    });
    const map = clientAccounts(rows(db));
    assert.equal(map.get(client.id)?.plans.length, 2);
    assert.equal(map.get(client.id)?.entries.length, 2);
    assert.equal(map.get(client.id)?.pending, true);
    assert.equal(map.get(client.id)?.net, 850);
    assert.equal(map.get(other.id)?.net, 0);
  } finally {
    db.close();
  }
});

test("Prototipo SQLite · Los importes se ingresan en positivo y la operación determina el saldo", async () => {
  const { db, add } = isolated();
  try {
    assert.equal(readMoney("300.000"), 300000);
    assert.equal(readMoney("1.200,51"), 1200.51);
    assert.equal(readMoney("1200.51"), 1200.51);
    assert.ok(Number.isNaN(readMoney("1.360.00")));
    assert.ok(Number.isNaN(readMoney("-100")));
    const out = await add("cuentas", {
      account: "Banco",
      operation: "Egreso",
      amount: 123.45,
      date: "2026-12-20",
    });
    assert.equal(signedAmount(out), -123.45);
    const credit = await add("creditos", { name: "A", amount: 500 });
    await add("vencimientos", {
      credit: credit.id,
      operation: "Pago del crédito",
      amount: 150,
      status: "Registrado",
      date: "2026-12-19",
    });
    assert.equal(balance(credit, rows(db)), 350);
    const file = await add("vehiculos", {
      brand: "Ford",
      model: "F",
      body: "Pickup",
      gear: "Manual",
      entryType: "Propio",
      state: "En preparación",
    });
    const shop = await add("mecanicos", { name: "Taller" });
    const work = await add("trabajos", {
      car: file.id,
      shop: shop.id,
      date: "2026-12-20",
      name: "Arreglo",
      amount: 300000,
    });
    assert.equal(work.v.amount, 300000);
    assert.equal(
      change(db, { kind: "cuentas", v: { amount: -100, operation: "Egreso" } })
        .status,
      400,
    );
    assert.equal(
      change(db, { kind: "cuentas", v: { amount: 100 } }).status,
      400,
    );
  } finally {
    db.close();
  }
});

test("Prototipo SQLite · El mandato nace con el vehículo y se cierra junto con la venta", async () => {
  const { db, add } = isolated();
  try {
    const v = {
      brand: "Fiat",
      model: "Cronos",
      body: "Sedán",
      gear: "Manual",
      entryType: "Mandato de venta",
      plate: "TEST123",
      state: "Disponible",
      photo: "data:image/webp;base64,YQ==",
    };
    const mandate = {
      name: "Titular",
      phone: "1234567",
      tax: "20123456789",
      date: "2026-12-01",
      due: "2027-01-01",
      agreedPrice: 10000000,
      commissionType: "Porcentaje",
      commission: 3,
    };
    assert.equal(change(db, { kind: "vehiculos", v }).status, 400);
    assert.equal(rows(db).length, 0);
    const result = await change(db, { kind: "vehiculos", v, mandate }).json();
    assert.equal(result.extra.v.car, result.row.id);
    assert.equal(stock(db).length, 1);
    const m = result.extra;
    assert.equal(
      change(db, {
        kind: "mandatos",
        id: m.id,
        rev: m.rev,
        v: { ...m.v, status: "Vendido" },
      }).status,
      400,
    );

    await add("cuentas", {
      category: "Saldo inicial",
      account: "Banco",
      operation: "Ingreso",
      date: "2026-12-01",
      amount: 0,
    });
    const sold = registerSale(db, {
      car: result.row.id,
      customer: { name: "Comprador", phone: "1234567" },
      date: "2026-12-21",
      price: 9900000,
      payments: [
        { method: "Transferencia", amount: 9900000, account: "Banco" },
      ],
    });
    assert.equal(sold.status, 200);
    assert.equal(rows(db, "mandatos")[0].v.status, "Vendido");
    assert.equal(rows(db, "ventas").length, 1);

    assert.equal(rows(db, "vehiculos")[0].v.state, "Vendido");
    assert.equal(stock(db).length, 0);
  } finally {
    db.close();
  }
});

test("Prototipo SQLite · Una venta mixta crea pagos, cheque, vehículo recibido y cuotas en una única operación", async () => {
  const { db, add } = isolated();
  try {
    const car = await add("vehiculos", {
      brand: "Ford",
      model: "Focus",
      body: "Sedán",
      gear: "Manual",
      entryType: "Propio",
      state: "En preparación",
    });
    const c = await add("clientes", { name: "Cliente" });
    const base = {
      car: car.id,
      client: c.id,
      date: "2026-12-20",
      price: 1500.01,
    };
    assert.equal(
      registerSale(db, {
        ...base,
        payments: [{ method: "Efectivo", amount: 1600 }],
      }).status,
      400,
    );
    assert.equal(rows(db).length, 2);
    assert.equal(
      registerSale(db, {
        ...base,
        payments: [
          { method: "Transferencia", amount: 1500.01, account: "Banco" },
        ],
      }).status,
      400,
    );
    assert.equal(rows(db).length, 2);
    await add("cuentas", {
      category: "Saldo inicial",
      account: "Banco",
      operation: "Ingreso",
      date: "2026-12-01",
      amount: 0,
    });
    const res = registerSale(db, {
      ...base,
      payments: [
        { method: "Efectivo", amount: 100 },
        { method: "Transferencia", amount: 100, account: "Banco" },
        {
          method: "Cheque",
          amount: 200,
          checkNumber: "999",
          issuer: "Librador",
          due: "2027-01-15",
        },
        {
          method: "Vehículo recibido",
          amount: 500,
          brand: "Fiat",
          model: "Uno",
          plate: "ABC123",
        },
      ],
      installments: 3,
      firstDue: "2027-01-31",
    });
    assert.equal(res.status, 200);
    const sale = rows(db, "ventas")[0],
      plan = rows(db, "planes")[0],
      quotas = rows(db, "cuotas");
    assert.equal(rows(db, "pagos").length, 4);
    assert.equal(rows(db, "cheques").length, 1);
    assert.equal(rows(db, "vehiculos").length, 2);
    assert.equal(plan.v.sale, sale.id);
    assert.equal(balance(plan, rows(db)), 600.01);
    assert.deepEqual(
      quotas.map((x) => x.v.due),
      ["2027-01-31", "2027-02-28", "2027-03-31"],
    );
    assert.equal(
      Math.round(quotas.reduce((s, x) => s + Number(x.v.amount), 0) * 100),
      60001,
    );
    assert.equal(
      registerSale(db, {
        ...base,
        payments: [{ method: "Efectivo", amount: 1500.01 }],
      }).status,
      400,
    );
    assert.equal(
      change(db, { kind: "planes", v: { client: c.id, opening: 100 } }).status,
      400,
    );
    assert.equal(rows(db, "ventas").length, 1);
  } finally {
    db.close();
  }
});

test("Prototipo SQLite · Interés fijo y porcentual se aplican al saldo después de los pagos", async () => {
  const { db, add } = isolated();
  try {
    const car = await add("vehiculos", {
      brand: "Ford",
      model: "A",
      body: "Auto",
      gear: "Manual",
      entryType: "Propio",
      state: "En preparación",
    });
    const client = await add("clientes", { name: "Cliente" });
    const totals = financingTotals(90000000, 50000000, "Porcentaje", 10);
    assert.equal(totals.interest, 4000000);
    assert.equal(totals.final, 94000000);
    assert.equal(totals.financed, 44000000);
    const res = registerSale(db, {
      car: car.id,
      client: client.id,
      date: "2026-12-20",
      price: 900000,
      payments: [{ method: "Efectivo", amount: 500000 }],
      installments: 4,
      firstDue: "2027-01-20",
      interestMode: "Monto fijo",
      interestValue: 40000,
    });
    assert.equal(res.status, 200);
    const sale = rows(db, "ventas")[0];
    const plan = rows(db, "planes")[0];
    assert.equal(sale.v.amount, 940000);
    assert.equal(sale.v.basePrice, 900000);
    assert.equal(sale.v.interestAmount, 40000);
    assert.equal(plan.v.opening, 440000);
    assert.equal(balance(plan, rows(db)), 440000);
    assert.ok(rows(db, "cuotas").every((x) => x.v.amount === 110000));
  } finally {
    db.close();
  }
});
test("Prototipo SQLite · Arreglo facturado genera deuda única, pago automático y pagos parciales", async () => {
  const { db, add } = isolated();
  try {
    const car = await add("vehiculos", {
      brand: "Ford",
      model: "A",
      body: "Auto",
      gear: "Manual",
      entryType: "Propio",
      state: "En preparación",
    });
    const shop = await add("mecanicos", { name: "Taller" });
    const v = {
      car: car.id,
      shop: shop.id,
      name: "Arreglo",
      date: "2026-12-20",
      amount: 300000,
      invoice: "001",
    };
    const full = await change(db, {
      kind: "trabajos",
      v,
      paidNow: true,
    }).json();
    assert.equal(full.extra.v.work, full.row.id);
    assert.equal(workshopOutstanding(full.row, rows(db)), 0);
    assert.equal(balance(shop, rows(db)), 0);
    assert.equal(change(db, { kind: "trabajos", v }).status, 400);
    const work = await add("trabajos", {
      ...v,
      invoice: "002",
      amount: 500000,
    });
    assert.equal(balance(shop, rows(db)), 500000);
    const payment = await add("movimientos", {
      shop: shop.id,
      work: work.id,
      operation: "Pago al taller",
      date: "2026-12-21",
      amount: 150000,
    });
    assert.equal(workshopOutstanding(work, rows(db)), 350000);
    assert.equal(balance(shop, rows(db)), 350000);
    assert.equal(
      change(db, { kind: "movimientos", v: { ...payment.v, amount: 350001 } })
        .status,
      400,
    );
    await add("movimientos", { ...payment.v, amount: 350000 });
    assert.equal(balance(shop, rows(db)), 0);
    assert.equal(
      change(db, {
        kind: "trabajos",
        id: work.id,
        rev: work.rev,
        v: { ...work.v, amount: 400000 },
      }).status,
      400,
    );
    assert.equal(rows(db, "movimientos").length, 3);
  } finally {
    db.close();
  }
});

test("Prototipo SQLite · Reservar y liberar actualiza disponibilidad sin perder datos", async () => {
  const { db, add } = isolated();
  try {
    const car = await add("vehiculos", {
      brand: "Ford",
      model: "A",
      gear: "Manual",
      body: "Auto",
      entryType: "Propio",
      state: "Disponible",
      photo: "data:image/webp;base64,YQ==",
    });
    const reserved = await toggleReservation(db, {
      id: car.id,
      rev: car.rev,
    }).json();
    assert.equal(reserved.row.v.state, "Reservado");
    assert.equal(stock(db).length, 0);
    const released = await toggleReservation(db, {
      id: car.id,
      rev: reserved.row.rev,
    }).json();
    assert.equal(released.row.v.state, "Disponible");
    assert.equal(stock(db).length, 1);
  } finally {
    db.close();
  }
});
test("Prototipo SQLite · Mandato separa la comisión, fondos del titular y caja", async () => {
  const { db } = isolated();
  try {
    const v = {
      brand: "Fiat",
      model: "Cronos",
      body: "Sedán",
      gear: "Manual",
      entryType: "Mandato de venta",
      plate: "TEST123",
      state: "En preparación",
    };
    const m = {
      name: "Titular",
      phone: "1234567",
      tax: "20123456789",
      date: "2026-12-01",
      due: "2027-01-01",
      agreedPrice: 1000000,
      commissionType: "Porcentaje",
      commission: 12,
    };
    const car = (await change(db, { kind: "vehiculos", v, mandate: m }).json())
      .row;
    const result = registerSale(db, {
      car: car.id,
      customer: { name: "Cliente", phone: "1234567" },
      date: "2026-12-21",
      price: 1000000,
      payments: [
        { method: "Transferencia", amount: 880000, destination: "Titular" },
        { method: "Efectivo", amount: 120000, destination: "Yensen" },
      ],
    });
    assert.equal(result.status, 200);
    const all = rows(db);
    const sale = all.find((x) => x.kind === "ventas")!;
    assert.equal(sale.v.amount, 1000000);
    assert.equal(sale.v.ownRevenue, 120000);
    assert.equal(sale.v.ownerAmount, 880000);
    const summary = financeSummary(all);
    assert.equal(summary.revenue, 120000);
    assert.equal(summary.net, 120000);
    assert.equal(summary.pending, 0);
    assert.equal(cashRows(all).length, 1);
  } finally {
    db.close();
  }
});
test("Prototipo SQLite · Gasto y cheque generan movimientos de caja derivados, vinculados y sin duplicación", async () => {
  const { db, add } = isolated();
  try {
    const expense = await add("gastos", {
      name: "Luz",
      category: "Fijo",
      amount: 500,
      date: "2026-12-20",
      method: "Efectivo",
      account: "Caja",
    });
    assert.equal(expense.v.period, "2026-12");
    assert.equal(cashRows(rows(db)).length, 1);
    const cheque = await add("cheques", {
      name: "7",
      category: "Tercero",
      amount: 1000,
      due: "2027-01-01",
      status: "En cartera",
      bank: "Banco",
      received: "Cliente",
    });
    assert.equal(cashRows(rows(db)).length, 1);
    const cleared = await add(
      "cheques",
      {
        ...cheque.v,
        status: "Cobrado",
        settlementAccount: "Banco",
        settlementDate: "2027-01-01",
      },
      cheque,
    );
    const ledger = cashRows(rows(db));
    assert.equal(ledger.length, 2);
    assert.ok(
      ledger.some(
        (x) => x.v.operationId === cleared.id && x.v.operation === "Ingreso",
      ),
    );
    assert.equal(
      change(db, {
        kind: "cuentas",
        v: {
          account: "Banco",
          date: "2027-01-01",
          amount: 1000,
          operation: "Ingreso",
        },
      }).status,
      400,
    );
    assert.equal(financeSummary(rows(db)).net, 500);
  } finally {
    db.close();
  }
});

test("Prototipo SQLite · Las formas de pago de gastos usan cuentas existentes y solo afectan el saldo al pagarse", async () => {
  const { db, add } = isolated();
  try {
    await add("cuentas", {
      category: "Saldo inicial",
      account: "Banco",
      operation: "Ingreso",
      amount: 1000,
      date: "2026-12-01",
    });
    const v = {
      name: "Servicios",
      category: "Fijo",
      date: "2026-12-20",
      amount: 100,
    };
    const pending = await add("gastos", {
      ...v,
      method: "Pendiente",
      account: "Banco",
    });
    assert.equal(pending.v.account, undefined);
    assert.equal(financeSummary(rows(db)).net, 1000);
    for (const account of ["Caja", "Banco inexistente"]) {
      assert.equal(
        change(db, {
          kind: "gastos",
          id: pending.id,
          rev: pending.rev,
          v: { ...v, method: "Transferencia", account },
        }).status,
        400,
      );
    }
    const transfer = await add(
      "gastos",
      { ...v, method: "Transferencia", account: "banco" },
      pending,
    );
    assert.equal(transfer.v.account, "Banco");
    assert.equal(financeSummary(rows(db)).net, 900);
    const cash = await add(
      "gastos",
      { ...v, method: "Efectivo", account: "Banco" },
      transfer,
    );
    assert.equal(cash.v.account, "Caja");
    assert.deepEqual(financeSummary(rows(db)).accountTotals, [
      { name: "Caja", net: -100 },
      { name: "Banco", net: 1000 },
    ]);
    const cheque = await add("cheques", {
      name: "001",
      category: "Propio",
      amount: 100,
      due: "2027-01-01",
      status: "Emitido",
      account: "Banco",
      beneficiary: "Proveedor",
    });
    const paid = await add(
      "gastos",
      { ...v, method: "Cheque", check: cheque.id, account: "Banco" },
      cash,
    );
    assert.equal(paid.v.account, undefined);
    assert.equal(rows(db, "cheques")[0].v.operationId, paid.id);
    assert.equal(financeSummary(rows(db)).net, 1000);

    const unpaid = await add(
      "gastos",
      { ...v, method: "Pendiente", check: cheque.id },
      paid,
    );
    assert.equal(unpaid.v.check, undefined);
    assert.equal(rows(db, "cheques")[0].v.operationId, undefined);
    const linked = await add(
      "gastos",
      { ...v, method: "Cheque", check: cheque.id },
      unpaid,
    );
    const currentCheque = rows(db, "cheques")[0];
    await add(
      "cheques",
      { ...currentCheque.v, status: "Debitado", settlementDate: "2027-01-01" },
      currentCheque,
    );
    assert.equal(financeSummary(rows(db)).net, 900);
    assert.equal(cashRows(rows(db)).filter((x) => x.v.generated).length, 1);
    assert.equal(rows(db, "cheques")[0].v.operationId, linked.id);
  } finally {
    db.close();
  }
});

test("Prototipo SQLite · Mandato cobrado por Yensen reserva fondos del titular y permite liquidarlos", async () => {
  const { db } = isolated();
  try {
    const v = {
      brand: "Fiat",
      model: "Cronos",
      body: "Sedán",
      gear: "Manual",
      entryType: "Mandato de venta",
      plate: "TEST123",
      state: "En preparación",
    };
    const m = {
      name: "Titular",
      phone: "1234567",
      tax: "20123456789",
      date: "2026-12-01",
      due: "2027-01-01",
      agreedPrice: 1000000,
      commissionType: "Importe fijo",
      commission: 120000,
    };
    const car = (await change(db, { kind: "vehiculos", v, mandate: m }).json())
      .row;
    const response = registerSale(db, {
      car: car.id,
      customer: { name: "Cliente", phone: "1234567" },
      date: "2026-12-21",
      price: 1000000,
      payments: [{ method: "Efectivo", amount: 1000000 }],
    });
    assert.equal(response.status, 200);
    let all = rows(db);
    const sale = all.find((x) => x.kind === "ventas")!;
    assert.equal(financeSummary(all).net, 1000000);
    assert.equal(financeSummary(all).held, 880000);
    assert.equal(financeSummary(all).available, 120000);
    assert.equal(
      settleMandate(db, {
        sale: sale.id,
        amount: 880000,
        account: "Caja",
        date: "2026-12-22",
      }).status,
      200,
    );
    all = rows(db);
    assert.equal(financeSummary(all).net, 120000);
    assert.equal(financeSummary(all).held, 0);
    assert.equal(saleSettlement(sale, all).pending, 0);
    assert.equal(
      settleMandate(db, {
        sale: sale.id,
        amount: 1,
        account: "Caja",
        date: "2026-12-22",
      }).status,
      400,
    );
  } finally {
    db.close();
  }
});
test("Prototipo SQLite · Conciliar un cheque con un ingreso existente evita duplicar el saldo", async () => {
  const { db, add } = isolated();
  try {
    const bank = await add("cuentas", {
      account: "Banco",
      date: "2026-12-22",
      operation: "Ingreso",
      amount: 400,
    });
    const cheque = await add("cheques", {
      name: "8",
      bank: "Banco",
      category: "Tercero",
      status: "En cartera",
      amount: 400,
      due: "2026-12-22",
    });
    const v = {
      ...cheque.v,
      status: "Cobrado",
      settlementDate: "2026-12-22",
      settlementAccount: "Banco",
    };
    assert.equal(
      change(db, { kind: "cheques", id: cheque.id, rev: cheque.rev, v }).status,
      400,
    );
    await add("cheques", { ...v, bankMovement: bank.id }, cheque);
    assert.equal(cashRows(rows(db)).length, 1);
    assert.equal(financeSummary(rows(db)).net, 400);
  } finally {
    db.close();
  }
});

test("Prototipo SQLite · Una comisión cobrada antes de liquidar al titular queda disponible en caja", async () => {
  const { db } = isolated();
  try {
    const v = {
      brand: "Fiat",
      model: "Cronos",
      body: "Sedán",
      gear: "Manual",
      entryType: "Mandato de venta",
      plate: "TEST123",
      state: "En preparación",
    };
    const m = {
      name: "Titular",
      phone: "1234567",
      tax: "20123456789",
      date: "2026-12-01",
      due: "2027-01-01",
      agreedPrice: 1000000,
      commissionType: "Importe fijo",
      commission: 120000,
    };
    const car = (await change(db, { kind: "vehiculos", v, mandate: m }).json())
      .row;
    const response = registerSale(db, {
      car: car.id,
      customer: { name: "Cliente", phone: "1234567" },
      date: "2026-12-21",
      price: 1000000,
      payments: [
        { method: "Efectivo", amount: 120000, allocation: "Comisión" },
      ],
      installments: 2,
      firstDue: "2027-01-20",
    });
    assert.equal(response.status, 200);
    const finance = financeSummary(rows(db));
    assert.equal(finance.revenue, 120000);
    assert.equal(finance.net, 120000);
    assert.equal(finance.held, 0);
    assert.equal(finance.pending, 880000);
  } finally {
    db.close();
  }
});
