import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { migrate } from "./migrate";
import { due, fields, options, type Store } from "../app/business";

test("Gestión · cuotas generadas, sin estados manuales ni categoría de crédito descartada", () => {
  for (const kind of ["cuotas", "vencimientos"])
    assert.deepEqual(options(kind, "status"), ["Registrado"]);
  assert.ok(!fields("creditos").includes("category"));
});

test("Gestión · recuperar referencias, permutas, acreedores, vencimiento y saldo de crédito", async () => {
  const db = new PGlite();
  const user = crypto.randomUUID();
  try {
    await migrate(db, user);
    await db.exec(
      `select privado.alta_usuario('${user}','Responsable');set role authenticated;set request.jwt.claim.sub='${user}'`,
    );
    const run = async (action: string, data: object, rpc = "confirmar_panel") =>
      (
        await db.query<{ id: string }>(
          `select api.${rpc}($1,gen_random_uuid(),$2)->>'id' id`,
          [action, JSON.stringify(data)],
        )
      ).rows[0].id;
    const panel = async () =>
      (await db.query<{ p: Store }>("select api.panel() p")).rows[0].p;
    const fecha = "2024-01-31";
    const ingreso_id = await run(
      "ingresar",
      {
        marca: "Marca",
        modelo: "Modelo",
        patente: "ABC111",
        fecha_ingreso: fecha,
        tipo: "propio",
      },
      "operar_stock",
    );
    const cuenta_id = await run(
      "cuenta",
      { nombre: "Caja", tipo: "caja" },
      "operar_caja",
    );
    const cash = { medio: "efectivo", cuenta_id, fecha };
    const sale = await run("venta", {
      ingreso_id,
      nuevo_comprador: "Prueba",
      fecha,
      precio_base: "500000",
      version: 1,
      anticipos: [
        { ...cash, importe: "200000", referencia: "CONTROL-123" },
        {
          medio: "permuta",
          importe: "300000",
          marca: "Marca",
          modelo: "LX",
          patente: "DEF222",
        },
      ],
    });
    const { rows } = await panel();
    const payments = rows.filter(
      (r) => r.kind === "pagos" && r.v.sale === sale,
    );
    assert.equal(payments.length, 2);
    assert.equal(
      payments.find((r) => r.v.method === "Efectivo")?.v.reference,
      "CONTROL-123",
    );
    const trade = payments.find((r) => r.v.method === "Permuta")!;
    assert.equal(trade.v.tradeDetail, "Marca LX DEF222");
    assert.equal(
      rows.find((r) => r.id === trade.v.tradeCar)?.v.plate,
      "DEF222",
    );

    const titular_id = await run(
      "crear",
      { tipo: "humana", nombre: "Persona titular", roles: ["titular"] },
      "guardar_persona",
    );
    const consigned = await run(
      "ingresar",
      {
        marca: "Marca",
        modelo: "Modelo",
        patente: "ABC333",
        fecha_ingreso: fecha,
        tipo: "mandato",
        titular_id,
        desde: fecha,
        hasta: "2099-01-01",
        precio_acordado: "500000",
        tipo_comision: "porcentual",
        valor_comision: "12",
      },
      "operar_stock",
    );
    const ownerSale = await run("venta", {
      ingreso_id: consigned,
      nuevo_comprador: "Prueba titular",
      fecha,
      precio_base: "500000",
      version: 1,
      anticipos: [
        { ...cash, importe: "60000", imputacion: "comision" },
        {
          medio: "permuta",
          importe: "440000",
          marca: "Marca",
          modelo: "SL",
          patente: "DEF444",
          destino: "titular",
        },
      ],
    });
    const ownerSnapshot = await panel();
    const ownerTrade = ownerSnapshot.rows.find(
      (r) =>
        r.kind === "pagos" &&
        r.v.sale === ownerSale &&
        r.v.method === "Permuta",
    )!;
    assert.equal(ownerTrade.v.tradeDetail, "Marca SL DEF444");
    assert.equal(ownerTrade.v.tradeCar, undefined);
    assert.equal(
      ownerSnapshot.rows.find((r) => r.id === ownerSale)!.v.ownerPending,
      0,
    );
    assert.ok(
      !ownerSnapshot.rows.some(
        (r) => r.kind === "vehiculos" && r.v.plate === "DEF444",
      ),
    );
    const credit = {
      fecha,
      concepto: "Financiera X",
      importe: "10000",
      vencimiento: "2024-02-01",
    };
    await assert.rejects(
      run("credito", { ...credit, categoria: "Capital de trabajo" }),
      /categoria_credito/,
    );
    const id = await run("credito", credit);
    const savedCredit = (await panel()).rows.find((r) => r.id === id)!;
    assert.equal(due(savedCredit), "");
    const creditor = savedCredit.v.creditor;
    assert.ok(creditor);
    const other = await run("credito", {
      ...credit,
      concepto: "Nuevo préstamo",
      persona_id: creditor,
    });
    assert.equal(
      (await panel()).rows.find((r) => r.id === other)!.v.creditor,
      creditor,
    );
    assert.equal((await panel()).creditors?.length, 1);
    assert.equal(
      (await panel()).rows.find((r) => r.v.credit === id)?.v.status,
      "Programado",
    );
    await run(
      "desembolso",
      { ...cash, id, importe: "3000" },
      "operar_comercio",
    );
    assert.equal(
      (await panel()).rows.find((r) => r.id === id)?.v.receivable,
      7000,
    );
    await run(
      "cargo_credito",
      { id, fecha, importe: "50", concepto: "Cargo" },
      "operar_comercio",
    );
    await run(
      "pagar_credito",
      { ...cash, id, importe: "500" },
      "operar_comercio",
    );
    assert.equal(
      (await panel()).rows.find(
        (r) => r.v.credit === id && r.v.status === "Programado",
      )?.v.amount,
      9500,
    );
    await run(
      "pagar_credito",
      { ...cash, id, importe: "9550" },
      "operar_comercio",
    );
    assert.ok(
      !(await panel()).rows.some(
        (r) => r.v.credit === id && r.v.status === "Programado",
      ),
    );
    await assert.rejects(
      run("pagar_credito", { ...cash, id, importe: "0.01" }, "operar_comercio"),
      /sobrepago/,
    );
  } finally {
    await db.close();
  }
});
