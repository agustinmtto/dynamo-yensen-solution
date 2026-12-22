import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { stock } from "../src/modules/inventory/application/contracts";

test("Stock · reingreso, idempotencia, límites de vigencia y retiro", async () => {
  const db = new PGlite();
  const actor = crypto.randomUUID();
  try {
    await db.exec(`create role authenticated; create role anon; create schema auth;
      create table auth.users(id uuid primary key,invited_at timestamptz,deleted_at timestamptz);
      create table auth.sessions(id uuid primary key,user_id uuid references auth.users);
      create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
      create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',auth.uid())$$;
      insert into auth.users(id) values ('${actor}');
      insert into auth.sessions select id,id from auth.users;`);
    for (const file of readdirSync("supabase/migrations").sort()) {
      if (file > "20261222150100_costo_ingreso_mandato.sql") break;
      if (file.endsWith("_documentos_privados.sql")) continue;
      await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
    }
    await db.exec(`select privado.alta_usuario('${actor}','Prueba');
      set role authenticated; set request.jwt.claim.sub='${actor}'`);
    const list = async (view = "actual") =>
      stock.parse(
        (
          await db.query<{ result: unknown }>(
            "select api.listar_stock($1,0,'') as result",
            [view],
          )
        ).rows[0].result,
      );
    const run = async (
      action: string,
      data: object,
      key = crypto.randomUUID(),
    ) =>
      (
        await db.query<{ result: { id: string; version: number } }>(
          "select api.operar_stock($1,$2,$3) as result",
          [action, key, JSON.stringify(data)],
        )
      ).rows[0].result;
    const { hoy } = await list();
    const owner = (
      await db.query<{
        id: string;
      }>(`select api.guardar_persona('crear',gen_random_uuid(),
      '{"nombre":"Prueba","tipo":"humana","roles":["titular"]}') ->> 'id' as id`)
    ).rows[0].id;
    const own = {
      marca: "Ford",
      modelo: "Ka",
      patente: "AB 123 CD",
      tipo: "propio",
      fecha_ingreso: hoy,
      costo_ingreso: "123.45",
    };
    const key = crypto.randomUUID();
    const first = await run("ingresar", own, key);
    assert.deepEqual(await run("ingresar", own, key), first);
    await assert.rejects(
      run("ingresar", { ...own, modelo: "Otro" }, key),
      /conflicto/,
    );
    const vehiculo_id = (await list()).filas[0].vehiculo_id;
    const terms = {
      vehiculo_id,
      tipo: "mandato",
      titular_id: owner,
      fecha_ingreso: hoy,
      desde: hoy,
      hasta: hoy,
      precio_acordado: "500",
      tipo_comision: "porcentual",
      valor_comision: "10",
    };
    await assert.rejects(run("ingresar", terms), /conflicto/);
    await run("retirar", { ...first, motivo: "Salida" });
    await assert.rejects(
      run("ingresar", { ...terms, valor_comision: "101" }),
      /check constraint/,
    );
    await assert.rejects(
      run("ingresar", { ...terms, costo_ingreso: "1" }),
      /costo_solo_propio/,
    );
    const current = await run("ingresar", terms);
    assert.notEqual(current.id, first.id);
    assert.equal((await list("historial")).filas[0].costo_ingreso, "123.45");
    assert.equal((await list()).filas[0].costo_ingreso, null);
    await assert.rejects(
      run("reservar", { ...current, vencimiento: "2199-01-01" }),
      /fecha_reserva/,
    );
    const held = await run("reservar", { ...current, vencimiento: hoy });
    await assert.rejects(run("reservar", held), /conflicto/);
    await assert.rejects(
      run("retirar", { ...held, motivo: "Salida" }),
      /reservado/,
    );
    const free = await run("liberar", held);
    await db.exec(`reset role;
      create or replace function privado.hoy() returns date language sql stable set search_path='' as $$select date '${hoy}' + 1$$;
      set role authenticated`);
    assert.equal((await list()).filas[0].mandato?.estado, "vencido");
    for (const action of ["reservar", "disponible", "preparacion", "editar"])
      await assert.rejects(run(action, free), /sin_vigencia/);
    await run("retirar", { ...free, motivo: "Mandato vencido" });
    assert.equal((await list()).filas.length, 0);
    assert.equal((await list("historial")).filas.length, 2);
  } finally {
    await db.close();
  }
});
