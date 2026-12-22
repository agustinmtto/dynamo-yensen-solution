import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("Comercio · venta integrada, liquidaciones, taller y conciliación", async () => {
  const db = new PGlite();
  const admin = crypto.randomUUID(),
    reader = crypto.randomUUID();
  try {
    await db.exec(`create role authenticated; create role anon; create schema auth;
 create table auth.users(id uuid primary key,invited_at timestamptz,deleted_at timestamptz);
 create table auth.sessions(id uuid primary key,user_id uuid references auth.users);
 create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',auth.uid())$$;
 insert into auth.users(id) values ('${admin}'),('${reader}');
 insert into auth.sessions select id,id from auth.users;`);
    for (const file of readdirSync("supabase/migrations").sort()) {
      if (
        file.endsWith("_documentos_privados.sql") ||
        file > "20261222173716_informes_finanzas.sql"
      )
        continue;
      await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
    }
    await db.exec(
      `select privado.alta_usuario('${admin}','Responsable');select privado.alta_usuario('${reader}','Lectura');`,
    );
    const login = (id: string) =>
      db.exec(`set role authenticated;set request.jwt.claim.sub='${id}'`);
    const run = async (
      accion: string,
      datos: object,
      key = crypto.randomUUID(),
      rpc = "operar_comercio",
    ) =>
      (
        await db.query<{ v: { id: string } }>(`select api.${rpc}($1,$2,$3) v`, [
          accion,
          key,
          JSON.stringify(datos),
        ])
      ).rows[0].v.id;
    const caja = (a: string, d: object) => run(a, d, undefined, "operar_caja");
    const list = async (vista: string) =>
      (
        await db.query<{ v: { filas: Record<string, string>[] } }>(
          "select api.listar_comercio($1) v",
          [vista],
        )
      ).rows[0].v.filas;
    const saldo = async () =>
      (
        await db.query<{ s: string }>(
          "select api.listar_caja()->'cuentas'->0->>'saldo' s",
        )
      ).rows[0].s;
    const fecha = "2024-01-31";
    await login(reader);
    await assert.rejects(list("ventas"), /permission|privilege/i);
    await assert.rejects(run("venta", { fecha }));
    await assert.rejects(db.query("select * from negocio.pagos"));
    await login(admin);
    const persona_id = await run(
      "crear",
      {
        nombre: "Multirrol",
        tipo: "humana",
        roles: ["taller", "cliente", "titular", "acreedor"],
      },
      undefined,
      "guardar_persona",
    );
    const stock = (patente: string, tipo = "propio") =>
      run(
        "ingresar",
        {
          marca: "Marca",
          modelo: "Modelo",
          patente,
          fecha_ingreso: fecha,
          tipo,
          titular_id: persona_id,
          desde: fecha,
          hasta: "2099-01-01",
          precio_acordado: "1000000",
          tipo_comision: "porcentual",
          valor_comision: "12",
        },
        undefined,
        "operar_stock",
      );
    const ingreso_id = await stock("ABC111");
    const cuenta_id = await caja("cuenta", { nombre: "A Caja", tipo: "caja" });
    const cash = { medio: "efectivo", cuenta_id, fecha };
    const venta = {
      ingreso_id,
      nuevo_comprador: "Prueba",
      fecha,
      precio_base: "1000000",
      version: 1,
      modalidad_interes: "porcentual",
      valor_interes: "10",
      cantidad_cuotas: 3,
      primer_vencimiento: fecha,
      anticipos: [
        {
          medio: "permuta",
          importe: "300000",
          marca: "Marca",
          modelo: "Modelo",
          patente: "DEF222",
        },
        { ...cash, importe: "200000" },
      ],
    };
    const key = crypto.randomUUID();
    await assert.rejects(
      run(
        "venta",
        {
          ...venta,
          anticipos: [
            ...venta.anticipos,
            { medio: "transferencia", cuenta_id, importe: "10" },
          ],
        },
        key,
      ),
      /cuenta_invalida/,
    );
    assert.equal(await saldo(), "0.00");
    assert.equal((await list("ventas")).length, 0);
    const id = await run("venta", venta, key);
    assert.equal(id, await run("venta", venta, key));
    await assert.rejects(run("venta", venta), /conflicto/);
    await assert.rejects(
      run("venta", { ...venta, precio_base: "2000000" }, key),
      /conflicto/,
    );
    assert.equal((await list("ventas"))[0].importe, "1050000.00");
    assert.equal(await saldo(), "200000.00");
    assert.deepEqual(
      (await list("agenda")).map((q) => [q.fecha, q.saldo]),
      [
        [fecha, "183333.34"],
        ["2024-02-29", "183333.33"],
        ["2024-03-31", "183333.33"],
      ],
    );
    const plan = (await list("cobro"))[0];
    await run("cobro", { ...cash, id: plan.id, importe: "200000" });
    assert.equal((await list("agenda"))[0].saldo, "166666.67");
    await run("cargo_plan", {
      id: plan.id,
      fecha,
      concepto: "Mora",
      importe: "15",
    });
    assert.equal((await list("cobro"))[0].saldo, "350015.00");
    const trabajo = {
      id: ingreso_id,
      persona_id,
      fecha,
      concepto: "Reparación",
    };
    const trabajoId = await run("trabajo", { ...trabajo, importe: "100000" });
    await run("trabajo", { ...trabajo, importe: "40000" });
    for (const importe of ["30000", "20000"])
      await run("pagar_trabajo", { ...cash, id: trabajoId, importe });
    await assert.rejects(
      run("pagar_trabajo", { ...cash, id: trabajoId, importe: "50000.01" }),
      /sobrepago/,
    );
    const trabajos = await list("trabajo");
    assert.equal(trabajos[0].deuda_taller, "90000.00");
    assert.equal(trabajos[0].preparacion, "140000.00");
    const mandato = await stock("FOO123", "mandato");
    const vendido = await run("venta", {
      fecha,
      ingreso_id: mandato,
      comprador_id: persona_id,
      precio_base: "1000000",
      version: 1,
      anticipos: [{ ...cash, importe: "1000000" }],
    });
    assert.equal(
      (await list("ventas")).find((v) => v.id === vendido)?.reservado,
      "880000.00",
    );
    await run("liquidacion", { ...cash, id: vendido, importe: "800000" });
    await assert.rejects(
      run("liquidacion", { ...cash, id: vendido, importe: "80001" }),
      /fondos_insuficientes/,
    );
    const gasto = await run("gasto", {
      fecha,
      concepto: "Servicio",
      categoria: "Local",
      importe: "500",
    });
    assert.equal(await saldo(), "550000.00");
    const credito = await run("credito", {
      fecha,
      persona_id,
      concepto: "Préstamo",
      importe: "1000",
      vencimiento: fecha,
    });
    await run("desembolso", { ...cash, id: credito, importe: "1000" });
    assert.equal((await list("credito"))[0].saldo, "1000.00");
    await run("pagar_credito", { ...cash, id: credito, importe: "500" });
    assert.equal(await saldo(), "550500.00");
    const banco = await caja("cuenta", {
      tipo: "banco",
      nombre: "Banco",
      banco: "Entidad",
    });
    const cheque_id = await caja("propio", {
      numero: "123",
      importe: "500",
      vencimiento: fecha,
      cuenta_id: banco,
    });
    await run("pagar_gasto", {
      fecha,
      id: gasto,
      medio: "cheque",
      cheque_id,
      importe: "500",
    });
    await assert.rejects(
      caja("anular", { id: cheque_id, version: 1, motivo: "Error" }),
      /pago_vinculado/,
    );
    await caja("entregar", { id: cheque_id, version: 1, motivo: "Proveedor" });
    const movimiento_id = await caja("bancario", {
      cuenta_id: banco,
      fecha,
      sentido: "egreso",
      importe: "500",
      motivo: "Extracto",
    });
    const conciliacion = { id: cheque_id, version: 2, cuenta_id: banco, fecha };
    assert.equal((await list("conciliar")).length, 1);
    await assert.rejects(
      run("conciliar", conciliacion),
      /seleccionar_movimiento/,
    );
    await run("conciliar", { ...conciliacion, movimiento_id });
    await assert.rejects(
      caja("revertir", { id: movimiento_id, fecha, motivo: "Error" }),
      /pago_vinculado/,
    );
    assert.equal((await list("gasto"))[0].saldo, "0.00");
    const report = async (day: string) =>
      (
        await db.query<{
          v: {
            saldo: string;
            periodo: { ventas: string; ingreso_comercial: string };
            disponible: string;
            meses: unknown[];
          };
        }>("select api.informes($1,$1) v", [day])
      ).rows[0].v;
    const informe = await report(fecha);
    assert.equal(informe.periodo.ventas, "2050000.00");
    assert.equal(informe.periodo.ingreso_comercial, "1170000.00");
    assert.equal(informe.saldo, "550000.00");
    assert.equal(informe.disponible, "470000.00");
    assert.equal(informe.meses.length, 6);
    const otro = await report("2024-02-01");
    assert.equal(otro.periodo.ventas, "0.00");
    assert.equal(otro.disponible, informe.disponible);
    await db.exec("reset role");
    const counts = (
      await db.query(
        "select (select count(*)::int from negocio.personas) personas,(select count(*)::int from negocio.movimientos_caja) movimientos,(select count(*)::int from negocio.acreditaciones) vinculados,(select costo_ingreso::text from negocio.ingresos_stock where fecha_salida is null) costo",
      )
    ).rows[0];
    assert.deepEqual(counts, {
      personas: 2,
      movimientos: 9,
      vinculados: 9,
      costo: "300000.00",
    });
  } finally {
    await db.close();
  }
});
