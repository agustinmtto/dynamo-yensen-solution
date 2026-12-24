// Ejecutar tras migration up. Solo crea y elimina su propia base temporal en el contenedor local.
import { execFileSync, spawn } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

const name = "prueba_" + randomUUID().replaceAll("-", "");
import { localContainer as container } from "../e2e/local";
const args = (db: string) => [
  "exec",
  "-i",
  container,
  "psql",
  "-U",
  "postgres",
  "-d",
  db,
  "-XqAt",
  "-v",
  "ON_ERROR_STOP=1",
];
const sql = (input: string, db = name) =>
  execFileSync("docker", args(db), { input, encoding: "utf8" }).trim();
const actor = randomUUID();
const secondActor = randomUUID();
const login = `set role authenticated; set request.jwt.claim.sub='${actor}';`;
const run = (cmd: string, data: object, rpc = "operar_comercio") =>
  `select api.${rpc}('${cmd}',gen_random_uuid(),'${JSON.stringify(data)}')->>'id';`;
const execute = (cmd: string, data: object, rpc?: string) =>
  sql(login + run(cmd, data, rpc));
async function race(command: string, expected: string) {
  const invoke = (user: string) =>
    new Promise<{ code: number | null; error: string }>((resolve, reject) => {
      const child = spawn("docker", args(name));
      let error = "";
      child.stderr.on("data", (b) => (error += b));
      child.on("error", reject);
      child.on("close", (code) => resolve({ code, error }));
      child.stdin.end(
        login.replace(actor, user) +
          `begin; set local statement_timeout='10s'; ${command} select pg_sleep(0.6);commit;`,
      );
    });
  const results = await Promise.all([invoke(actor), invoke(secondActor)]);
  assert.equal(
    results.filter((r) => r.code === 0).length,
    1,
    JSON.stringify(results),
  );
  assert.match(results.find((r) => r.code !== 0)!.error, new RegExp(expected));
  console.log("OK", expected);
}
async function main() {
  sql("create database " + name + " template template0;", "postgres");
  try {
    sql(`create schema auth;
 create table auth.users(id uuid primary key,invited_at timestamptz,deleted_at timestamptz);
 create table auth.sessions(id uuid primary key,user_id uuid references auth.users);
 create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',auth.uid())$$;
 insert into auth.users(id) values ('${actor}'),('${secondActor}');
 insert into auth.sessions select id,id from auth.users;`);
    sql(`create schema storage;
      create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(bucket_id text,name text,owner_id text,metadata jsonb);
      alter table storage.objects enable row level security;`);
    for (const file of readdirSync("supabase/migrations").sort()) {
      // Los roles del clúster local ya están creados. No modificar las membresías.
      sql(
        readFileSync("supabase/migrations/" + file, "utf8")
          .replace("create role yensen_runtime nologin noinherit;", "")
          .replace("grant yensen_runtime to postgres;", ""),
      );
    }
    sql(`select privado.alta_usuario('${actor}','Operador');
    do $grant$ declare u uuid:=privado.alta_usuario('${secondActor}','Operador dos');begin
    insert into privado.usuarios_permisos(usuario_id,permiso_id,otorgado_por)
      select u,id,u from privado.permisos on conflict do nothing; end $grant$;`);
    const fecha = "2024-01-01";
    const persona_id = execute(
      "crear",
      {
        nombre: "Sintético",
        tipo: "humana",
        roles: ["taller", "cliente", "titular"],
      },
      "guardar_persona",
    );
    const cuenta_id = execute(
      "cuenta",
      { nombre: "Principal", tipo: "caja" },
      "operar_caja",
    );
    execute(
      "apertura",
      {
        cuenta_id,
        fecha,
        sentido: "ingreso",
        importe: "50000",
        motivo: "Saldo de prueba",
      },
      "operar_caja",
    );
    const ingreso_id = execute(
      "ingresar",
      {
        marca: "Marca",
        modelo: "Modelo",
        fecha_ingreso: fecha,
        tipo: "mandato",
        patente: "TEST001",
        titular_id: persona_id,
        desde: fecha,
        hasta: "2099-01-01",
        precio_acordado: "1000000",
        tipo_comision: "porcentual",
        valor_comision: "12",
      },
      "operar_stock",
    );
    const mandateId = sql("select id from negocio.mandatos where ingreso_id='" + ingreso_id + "'");
    await race(
      "select api.acuerdo_panel(gen_random_uuid(),'" + JSON.stringify({
        mandato_id: mandateId, version: 1,
        condiciones: { precio_acordado: "1100000" },
      }) + "');",
      "conflicto",
    );
    assert.equal(sql("select version from negocio.mandatos where id='" + mandateId + "'"), "2");
    const second = execute(
      "ingresar",
      {
        marca: "Prueba",
        modelo: "Paralelo",
        fecha_ingreso: fecha,
        tipo: "propio",
      },
      "operar_stock",
    );
    execute("disponible", { id: second, version: 1 }, "operar_stock");
    await race(
      run("reservar", { id: second, version: 2 }, "operar_stock"),
      "conflicto",
    );
    assert.equal(
      sql("select count(*) from negocio.reservas where estado='activa'"),
      "1",
    );
    const trabajo = execute("trabajo", {
      persona_id,
      fecha,
      id: ingreso_id,
      concepto: "Aceite",
      importe: "100000",
    });
    const pago = { medio: "efectivo", cuenta_id, fecha };
    execute("trabajo", {
      persona_id,
      fecha,
      id: ingreso_id,
      concepto: "Filtros",
      importe: "40000",
    });
    for (const importe of ["30000", "20000"])
      execute("pagar_trabajo", { ...pago, id: trabajo, importe });
    assert.equal(
      sql("select sum(saldo) from privado.deudas where tipo='trabajo'"),
      "90000.00",
    );
    await race(
      run("venta", {
        fecha,
        ingreso_id,
        version: 1,
        precio_base: "1000000",
        comprador_id: persona_id,
        anticipos: [{ ...pago, importe: "1000000" }],
      }),
      "conflicto",
    );
    const id = sql("select id from negocio.ventas");
    await race(
      run("liquidacion", { ...pago, id, importe: "600000" }),
      "fondos_insuficientes",
    );
    await race(
      run("pagar_trabajo", { ...pago, id: trabajo, importe: "40000" }),
      "sobrepago",
    );
    assert.equal(sql("select count(*) from negocio.acreditaciones"), "5");
    assert.equal(
      sql("select sum(saldo) from privado.deudas where tipo='trabajo'"),
      "50000.00",
    );
    const paid = sql(
      "select id from negocio.pagos where trabajo_id is not null and importe=40000",
    );
    await race(
      `select api.anular_pago('${paid}',gen_random_uuid(),'Pago incorrecto');`,
      "conflicto",
    );
    assert.equal(
      sql("select sum(saldo) from privado.deudas where tipo='trabajo'"),
      "90000.00",
    );
    assert.equal(
      sql(
        "select count(*) from negocio.movimientos_caja where clase='reversion'",
      ),
      "1",
    );
    // Dos obligaciones distintas compiten por la misma cuenta.
    const shared = execute(
      "cuenta",
      { nombre: "Caja concurrente", tipo: "caja" },
      "operar_caja",
    );
    execute(
      "apertura",
      {
        cuenta_id: shared,
        fecha,
        sentido: "ingreso",
        importe: "100",
        motivo: "Arqueo",
      },
      "operar_caja",
    );
    const expense = (concepto: string) =>
      execute("gasto", {
        concepto,
        categoria: "Variable",
        fecha,
        importe: "80",
      });
    const left = expense("Uno"),
      right = expense("Dos");
    await race(
      `select api.operar_comercio('pagar_gasto',gen_random_uuid(),jsonb_build_object(
        'id',case when current_setting('request.jwt.claim.sub')='${actor}' then '${left}' else '${right}' end,
        'fecha','${fecha}','medio','efectivo','importe','80','cuenta_id','${shared}'));`,
      "saldo_insuficiente",
    );
    assert.equal(sql(`select privado.saldo_cuenta('${shared}')`), "20.00");

    // Dos cheques distintos compiten por el mismo asiento ya contabilizado.
    const bank = execute(
      "cuenta",
      { nombre: "Banco concurrente", tipo: "banco", banco: "Prueba" },
      "operar_caja",
    );
    const amount = "127.35";
    const movement = execute(
      "bancario",
      { cuenta_id: bank, fecha, sentido: "ingreso", importe: amount, motivo: "Extracto" },
      "operar_caja",
    );
    const check = (numero: string) =>
      execute(
        "tercero",
        { numero, banco: "Prueba", vencimiento: fecha, importe: amount },
        "operar_caja",
      );
    const firstCheck = check("781");
    const secondCheck = check("782");
    await race(
      `select api.operar_comercio('conciliar',gen_random_uuid(),jsonb_build_object(
        'id',case when current_setting('request.jwt.claim.sub')='${actor}' then '${firstCheck}' else '${secondCheck}' end,
        'version',1,'fecha','${fecha}','cuenta_id','${bank}','movimiento_id','${movement}'));`,
      "seleccionar_movimiento",
    );
    assert.equal(sql(`select count(*) from negocio.eventos_cheque where movimiento_id='${movement}'`), "1");
    assert.equal(sql(`select count(*) from negocio.movimientos_caja where cuenta_id='${bank}'`), "1");
    assert.equal(sql(`select privado.saldo_cuenta('${bank}')`), amount);
    assert.equal(
      sql(`select count(*) from negocio.cheques where id in ('${firstCheck}','${secondCheck}') and estado='cobrado'`),
      "1",
    );
  } finally {
    sql("drop database " + name, "postgres");
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
