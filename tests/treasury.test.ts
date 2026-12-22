import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import {
  amount,
  ars,
  book,
  command,
} from "../src/modules/treasury/application/contracts";

test("Caja · centavos exactos y límites", () => {
  assert.equal(amount.parse("9999999999999999,99"), "9999999999999999.99");
  assert.equal(ars("9999999999999999.99"), "ARS 9.999.999.999.999.999,99");
  assert.equal(ars("-0.01"), "ARS -0,01");
  for (const input of ["0", "0,00", "-1", "1.234", "1e3", "10000000000000000"])
    assert.equal(amount.safeParse(input).success, false);
  assert.equal(
    command.safeParse({
      accion: "cuenta",
      nombre: "Banco",
      tipo: "banco",
      banco: "",
    }).success,
    false,
  );
});

test("Caja · libro, reversiones, cheques, permisos y auditoría", async () => {
  const db = new PGlite();
  const admin = crypto.randomUUID(),
    reader = crypto.randomUUID();
  try {
    await db.exec(`create role authenticated;create role anon;create schema auth;
 create table auth.users(id uuid primary key,invited_at timestamptz,deleted_at timestamptz);
 create table auth.sessions(id uuid primary key,user_id uuid references auth.users);
 create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',auth.uid())$$;
 insert into auth.users(id) values ('${admin}'),('${reader}');
 insert into auth.sessions select id,id from auth.users;`);
    for (const file of readdirSync("supabase/migrations").sort()) {
      if (file > "20261222160100_filtro_caja.sql") break;
      if (!file.endsWith("_documentos_privados.sql"))
        await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
    }
    await db.exec(`select privado.alta_usuario('${admin}','Responsable');
 select privado.alta_usuario('${reader}','Lectura');`);
    const login = (id: string) =>
      db.exec(`set role authenticated;set request.jwt.claim.sub='${id}'`);
    const list = async (vista = "libro") =>
      book.parse(
        (
          await db.query<{ v: unknown }>(
            "select api.listar_caja(null,0,$1) v",
            [vista],
          )
        ).rows[0].v,
      );
    const run = async (
      action: string,
      data: object,
      key = crypto.randomUUID(),
    ) =>
      (
        await db.query<{ v: { id: string; version: number } }>(
          "select api.operar_caja($1,$2,$3) v",
          [action, key, JSON.stringify(data)],
        )
      ).rows[0].v;
    await login(reader);
    await assert.rejects(list());
    await login(admin);
    const { hoy: fecha } = await list();
    const bank = { nombre: "Banco   Central", tipo: "banco", banco: "Banco A" };
    const { id: cuenta_id } = await run("cuenta", bank);
    await assert.rejects(
      run("cuenta", { ...bank, nombre: " banco central " }),
      /duplicate key/,
    );
    const entry = {
      cuenta_id,
      fecha,
      sentido: "ingreso",
      importe: "100.10",
      motivo: "Arqueo",
    };
    for (const importe of [1, "0", "-1", "1.005"])
      await assert.rejects(run("apertura", { ...entry, importe }));
    const key = crypto.randomUUID();
    const opening = await run("apertura", entry, key);
    assert.deepEqual(await run("apertura", entry, key), opening);
    await assert.rejects(
      run("apertura", { ...entry, importe: "12" }, key),
      /conflicto/,
    );
    await assert.rejects(run("apertura", entry), /apertura_tardia/);
    const balance = async () =>
      (await list()).cuentas.find((c) => c.id === cuenta_id)?.saldo;
    assert.equal(await balance(), "100.10");
    const debit = await run("bancario", {
      ...entry,
      importe: "100.11",
      sentido: "egreso",
    });
    assert.equal(await balance(), "-0.01");
    const reverse = { id: debit.id, fecha, motivo: "Error de carga" };
    const reversal = await run("revertir", reverse);
    await assert.rejects(run("revertir", reverse), /conflicto/);
    await assert.rejects(
      run("revertir", { ...reverse, id: reversal.id }),
      /conflicto/,
    );
    assert.equal(await balance(), "100.10");
    const ledger = (await list()).movimientos;
    assert.equal(ledger.length, 3);
    assert.equal(
      ledger.find((m) => m.id === debit.id)?.revertido_por,
      reversal.id,
    );
    const close = { cuenta_id, version: 1, motivo: "Fin" };
    await assert.rejects(run("baja", close), /cuenta_ocupada/);
    await run("revertir", { ...reverse, id: opening.id });
    assert.equal(await balance(), "0.00");
    await assert.rejects(run("apertura", entry), /apertura_tardia/);
    const cheque = {
      numero: "00-12",
      importe: "10.05",
      vencimiento: fecha,
      banco: "Banco A",
      librador: "Empresa SA",
    };
    const third = await run("tercero", cheque);
    await assert.rejects(
      run("tercero", {
        ...cheque,
        banco: " banco A ",
        librador: "empresa  sa",
        numero: "0012",
      }),
      /duplicate key/,
    );
    await assert.rejects(run("tercero", { ...cheque, librador: "" }));
    await assert.rejects(
      run("entregar", { ...third, motivo: "Error" }),
      /conflicto/,
    );
    await run("depositar", { ...third, motivo: "Depósito" });
    await assert.rejects(
      run("anular", { ...third, motivo: "Fuera de fecha" }),
      /conflicto/,
    );
    const check = (await list("cheques")).cheques[0];
    assert.equal(check.numero, "0012");
    assert.deepEqual(
      check.eventos.map((e) => e.estado),
      ["cartera", "depositado"],
    );
    assert.equal(await balance(), "0.00");
    const own = {
      cuenta_id,
      numero: "0012",
      importe: "5.99",
      vencimiento: fecha,
    };
    const issued = await run("propio", own);
    await assert.rejects(run("propio", own), /duplicate key/);
    await assert.rejects(run("baja", close), /cuenta_ocupada/);
    await run("anular", { ...issued, motivo: "Error" });
    const removed = await run("baja", close);
    assert.equal((await list("papelera")).cuentas.length, 1);
    await assert.rejects(run("ajuste", entry), /conflicto/);
    await run("restaurar", { ...close, version: removed.version });
    const cash = await run("cuenta", { nombre: "Salón", tipo: "caja" });
    await assert.rejects(run("propio", { ...own, cuenta_id: cash.id }));
    await assert.rejects(run("bancario", { ...entry, cuenta_id: cash.id }));
    await run("ajuste", { ...entry, cuenta_id: cash.id });
    await assert.rejects(
      run("apertura", { ...entry, cuenta_id: cash.id }),
      /apertura_tardia/,
    );
    const own2 = await run("propio", { ...own, numero: "0020" });
    await run("entregar", { ...own2, motivo: "Recibido" });
    assert.equal(await balance(), "0.00");
    await assert.rejects(
      db.exec("delete from negocio.movimientos_caja"),
      /permission denied/,
    );
    await db.exec(
      `reset role;select api.asignar_permiso((select id from privado.usuarios where auth_user_id='${reader}'),'caja.ver',true)`,
    );
    await login(reader);
    assert.equal((await list()).cuentas.length, 2);
    await assert.rejects(run("ajuste", entry));
    await assert.rejects(run("tercero", cheque));
    await assert.rejects(list("papelera"));
    await db.exec("reset role");
    const counts = await db.query(
      "select count(*)::int as n from privado.auditoria where accion='revertir'",
    );
    assert.deepEqual(counts.rows, [{ n: 2 }]);
  } finally {
    await db.close();
  }
});
