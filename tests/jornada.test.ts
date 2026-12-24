import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { migrate } from "./migrate";

test("Jornada independiente · apertura, cargo, anulación, gastos y mandato", async () => {
  const db = new PGlite(),
    user = crypto.randomUUID(),
    fecha = "2024-01-31";
  try {
    await migrate(db, user);
    await db.exec(
      `select privado.alta_usuario('${user}','Operador');set role authenticated;set request.jwt.claim.sub='${user}'`,
    );
    const run = async (
      action: string,
      data: object,
      rpc = "operar_comercio",
      key = crypto.randomUUID(),
    ) =>
      (
        await db.query<{ id: string }>(
          `select api.${rpc}($1,$2,$3)->>'id' id`,
          [action, key, JSON.stringify(data)],
        )
      ).rows[0].id;
    const scalar = async (sql: string) =>
      (await db.query<{ v: string }>("select " + sql + " v")).rows[0].v;
    const cuenta_id = await run(
      "cuenta",
      { tipo: "caja", nombre: "Principal" },
      "operar_caja",
    );
    const balance = () => scalar("api.listar_caja()->'cuentas'->0->>'saldo'");
    const entry = {
      cuenta_id,
      fecha,
      sentido: "ingreso",
      importe: "500000",
      motivo: "Inicio",
    };
    await run("apertura", entry, "operar_caja");
    await assert.rejects(
      run("ajuste", { ...entry, fecha: "2099-01-01" }, "operar_caja"),
      /fecha_operacion_futura/,
    );
    assert.equal(await balance(), "500000.00");
    await assert.rejects(
      run("apertura", entry, "operar_caja"),
      /apertura_tardia/,
    );
    const movement = await run(
      "ajuste",
      { ...entry, importe: "0.01" },
      "operar_caja",
    );
    assert.equal(await balance(), "500000.01");
    await run(
      "revertir",
      { id: movement, fecha, motivo: "Error" },
      "operar_caja",
    );
    const cash = { cuenta_id, fecha, medio: "efectivo" };
    const id = await run("gasto", {
      fecha,
      importe: "1500",
      categoria: "Local",
      concepto: "Servicios",
    });
    assert.equal(await balance(), "500000.00");
    await run("pagar_gasto", { ...cash, id, importe: "500" });
    await assert.rejects(
      run("pagar_gasto", { ...cash, id, importe: "1001" }),
      /sobrepago/,
    );
    await run("pagar_gasto", { ...cash, id, importe: "1000" });
    assert.equal(await balance(), "498500.00");
    const persona = await run(
      "crear",
      {
        nombre: "Persona sintética",
        tipo: "humana",
        roles: ["cliente", "titular"],
      },
      "guardar_persona",
    );
    const sale = { fecha, version: 1, comprador_id: persona };
    const car = {
      marca: "Prueba",
      modelo: "A",
      tipo: "propio",
      fecha_ingreso: fecha,
    };
    const ingreso_id = await run("ingresar", car, "operar_stock");
    await run("venta", {
      ...sale,
      ingreso_id,
      precio_base: "2500",
      cantidad_cuotas: 1,
      primer_vencimiento: fecha,
      anticipos: [],
    });
    const plan = await scalar(
      "api.listar_comercio('cobro')->'filas'->0->>'id'",
    );
    const due = () =>
      scalar("api.listar_comercio('agenda')->'filas'->0->>'saldo'");
    assert.equal(await due(), "2500.00");
    const payment = await run("cobro", { ...cash, id: plan, importe: "1000" });
    assert.equal(await due(), "1500.00");
    const key = crypto.randomUUID();
    const reverse = () =>
      scalar(
        `api.anular_pago('${payment}','${key}','Corrección de prueba')->>'id'`,
      );
    assert.equal(await reverse(), await reverse());
    assert.equal(await due(), "2500.00");
    assert.equal(await balance(), "498500.00");
    const unit = await run(
      "ingresar",
      {
        ...car,
        tipo: "mandato",
        patente: "TEST001",
        titular_id: persona,
        desde: fecha,
        hasta: "2099-01-01",
        precio_acordado: "1000000",
        tipo_comision: "porcentual",
        valor_comision: "12",
      },
      "operar_stock",
    );
    const sold = await run("venta", {
      ...sale,
      ingreso_id: unit,
      precio_base: "1000000",
      anticipos: [{ ...cash, importe: "1000000" }],
    });
    const held = () =>
      scalar(
        `(select v->>'reservado' from jsonb_array_elements(api.listar_comercio('ventas')->'filas') v where v->>'id'='${sold}')`,
      );
    assert.equal(await held(), "880000.00");
    const request = crypto.randomUUID();
    for (let n = 0; n < 2; n++)
      await run(
        "liquidacion",
        { ...cash, id: sold, importe: "600000" },
        "operar_comercio",
        request,
      );
    assert.equal(await held(), "280000.00");
    await assert.rejects(
      run("liquidacion", { ...cash, id: sold, importe: "280001" }),
      /fondos_insuficientes/,
    );
    assert.equal(await balance(), "898500.00");
    const bank = await run(
      "cuenta",
      { nombre: "Banco", tipo: "banco", banco: "Entidad" },
      "operar_caja",
    );
    const wrong = await run(
      "cuenta",
      { nombre: "Banco 2", tipo: "banco", banco: "Entidad" },
      "operar_caja",
    );
    const check = await run(
      "tercero",
      {
        numero: "123",
        banco: "Entidad",
        librador: "Prueba",
        importe: "1000000",
        vencimiento: fecha,
      },
      "operar_caja",
    );
    const other = await run(
      "ingresar",
      {
        ...car,
        tipo: "mandato",
        patente: "TEST002",
        titular_id: persona,
        desde: fecha,
        hasta: "2099-01-01",
        precio_acordado: "1000000",
        tipo_comision: "porcentual",
        valor_comision: "12",
      },
      "operar_stock",
    );
    const checkSale = await run("venta", {
      ...sale,
      ingreso_id: other,
      precio_base: "1000000",
      anticipos: [{ medio: "cheque", cheque_id: check, importe: "1000000" }],
    });
    const settle = {
      id: checkSale,
      medio: "transferencia",
      cuenta_id: bank,
      fecha,
      importe: "880000",
    };
    await run(
      "depositar",
      { id: check, version: 1, motivo: "Depósito" },
      "operar_caja",
    );
    await assert.rejects(run("liquidacion", settle), /fondos_insuficientes/);
    const statement = { ...entry, importe: "1000000", cuenta_id: bank };
    const a = await run("bancario", statement, "operar_caja");
    const b = await run("bancario", statement, "operar_caja");
    const match = { id: check, version: 2, cuenta_id: bank, fecha };
    await assert.rejects(run("conciliar", match), /seleccionar_movimiento/);
    await assert.rejects(
      run("conciliar", { ...match, cuenta_id: wrong, movimiento_id: a }),
      /seleccionar_movimiento/,
    );
    const requestId = crypto.randomUUID();
    for (let i = 0; i < 2; i++)
      await run(
        "conciliar",
        { ...match, movimiento_id: b },
        "operar_comercio",
        requestId,
      );
    await assert.rejects(
      run("conciliar", { ...match, movimiento_id: a }),
      /conflicto/,
    );
    await assert.rejects(
      run("revertir", { id: b, fecha, motivo: "Error" }, "operar_caja"),
      /pago_vinculado/,
    );
    await run("liquidacion", settle);
    await assert.rejects(
      run(
        "ingresar",
        {
          ...car,
          tipo: "mandato",
          titular_id: persona,
          desde: fecha,
          precio_acordado: "200",
          tipo_comision: "fija",
          valor_comision: "50",
        },
        "operar_stock",
      ),
      /patente_mandato/,
    );
    const free = await run(
      "tercero",
      {
        numero: "990",
        banco: "Pruebas",
        vencimiento: fecha,
        importe: "230.20",
      },
      "operar_caja",
    );
    const edit = {
      id: free,
      version: 1,
      numero: "991",
      banco: "Pruebas",
      vencimiento: fecha,
      importe: "240.20",
      motivo: "Corrección",
    };
    await run("editar_cheque", edit, "operar_caja");
    await assert.rejects(
      run("editar_cheque", edit, "operar_caja"),
      /conflicto/,
    );
    const paymentKey = crypto.randomUUID();
    const collect = { id: free, fecha, version: 2, cuenta_id: wrong };
    await assert.rejects(
      run("conciliar", { ...collect, fecha: "2024-01-01" }),
      /cheque_anticipado/,
    );
    await assert.rejects(run("conciliar", { ...collect, fecha: "2999-01-01" }), /cheque_fecha_futura/);
    await run("conciliar", collect, "operar_comercio", paymentKey);
    await run("conciliar", collect, "operar_comercio", paymentKey);
    await assert.rejects(run("conciliar", collect), /conflicto/);
    assert.ok(await scalar(`api.cheques_panel()->'${free}'->>'bankMovement'`));
    const independent = await run("tercero", {
      numero: "992", banco: "Pruebas", vencimiento: fecha, importe: "1000000",
    }, "operar_caja");
    const independentMatch = { id: independent, version: 1, cuenta_id: bank, fecha };
    await assert.rejects(run("conciliar", independentMatch), /seleccionar_movimiento/);
    await assert.rejects(run("conciliar", { ...independentMatch, movimiento_id: b }), /seleccionar_movimiento/);
    const independentKey = crypto.randomUUID();
    await run("conciliar", { ...independentMatch, movimiento_id: a }, "operar_comercio", independentKey);
    await run("conciliar", { ...independentMatch, movimiento_id: a }, "operar_comercio", independentKey);
    assert.equal(await scalar(`api.cheques_panel()->'${independent}'->>'bankMovement'`), a);
    await assert.rejects(run("revertir", { id: a, fecha, motivo: "Error" }, "operar_caja"), /pago_vinculado/);
    const future = await run("gasto", {
      concepto: "Servicio pendiente",
      fecha: "2099-01-01",
      importe: "120",
      categoria: "Variable",
    });
    await assert.rejects(
      run("pagar_gasto", { ...cash, id: future, fecha: "2099-01-01", importe: "120" }),
      /fecha_operacion_futura/,
    );
    await assert.rejects(
      run("pagar_gasto", {
        id: future,
        cuenta_id,
        fecha,
        importe: "120",
        medio: "efectivo",
      }),
      /fecha_anterior_obligacion/,
    );
    await db.exec("reset role");
    assert.equal(
      await scalar(`privado.saldo_cuenta('${wrong}')::text`),
      "240.20",
    );
    assert.equal(
      await scalar(
        "(select count(*)::text from negocio.acreditaciones where movimiento_id='" +
          b +
          "')",
      ),
      "1",
    );
    assert.equal(
      await scalar(
        "(select count(*)::text from negocio.movimientos_caja where cuenta_id='" +
          bank +
          "')",
      ),
      "3",
    );
  } finally {
    await db.close();
  }
});
