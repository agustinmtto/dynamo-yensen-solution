import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("Personas · permisos efectivos, idempotencia, conflictos y restauración", async () => {
  const db = new PGlite();
  const a = crypto.randomUUID(),
    b = crypto.randomUUID();
  try {
    await db.exec(`create role authenticated;create role anon;create schema auth;
create table auth.users(id uuid primary key,invited_at timestamptz,deleted_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid references auth.users);
create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',auth.uid())$$;
insert into auth.users(id) values ('${a}'),('${b}');
insert into auth.sessions select id,id from auth.users;`);
    await db.exec(
      readFileSync(
        "supabase/migrations/20261222133733_acceso_personas.sql",
        "utf8",
      ),
    );
    await db.exec(
      readFileSync(
        "supabase/migrations/20261222134335_suspension_usuarios.sql",
        "utf8",
      ),
    );
    await db.exec(
      readFileSync(
        "supabase/migrations/20261222135157_administracion_acceso.sql",
        "utf8",
      ),
    );
    await db.exec(
      readFileSync(
        "supabase/migrations/20261222135609_revocar_sesiones.sql",
        "utf8",
      ),
    );
    const user = async (id: string) =>
      (
        await db.query<{ id: string }>(
          "select privado.alta_usuario($1,'Prueba') id",
          [id],
        )
      ).rows[0].id;
    const admin = await user(a),
      other = await user(b);
    const login = (id: string) =>
      db.exec(`set role authenticated; set request.jwt.claim.sub='${id}'`);
    const list = async (trash = false) =>
      (
        await db.query<{ v: { filas: { nombre: string }[] } }>(
          "select api.listar_personas($1,0) v",
          [trash],
        )
      ).rows[0].v.filas;
    const save = async (
      action: string,
      data: object,
      key = crypto.randomUUID(),
    ) =>
      (
        await db.query<{ v: { id: string; version: number } }>(
          "select api.guardar_persona($1,$2,$3) v",
          [action, key, JSON.stringify(data)],
        )
      ).rows[0].v;
    const grant = (id: string, value: boolean) =>
      db.query("select api.asignar_permiso($1,'personas.ver',$2)", [id, value]);
    await login(a);
    await assert.rejects(
      db.query("select * from negocio.personas"),
      /permission denied/,
    );
    await assert.rejects(grant(admin, false));
    const key = crypto.randomUUID(),
      data = {
        nombre: "Ejemplo",
        tipo: "humana",
        roles: ["cliente"],
        documento_fiscal: "20123456789",
      };
    const one = await save("crear", data, key);
    assert.deepEqual(await save("crear", data, key), one);
    await assert.rejects(
      save("crear", { ...data, nombre: "Otro" }, key),
      /conflicto/,
    );
    await grant(other, true);
    await login(b);
    assert.equal((await list()).length, 1);
    await assert.rejects(list(true));
    await assert.rejects(save("crear", data));
    await login(a);
    const edited = await save("editar", { ...one, ...data, nombre: "Nuevo" });
    await assert.rejects(save("editar", { ...one, ...data }), /conflicto/);
    const deleted = await save("baja", { ...edited, motivo: "Revisión" });
    assert.equal((await list()).length, 0);
    assert.equal((await list(true)).length, 1);
    const restored = await save("restaurar", {
      ...deleted,
      motivo: "Corregido",
    });
    assert.equal(restored.version, 4);
    const gone = await save("baja", { ...restored, motivo: "Duplicado" });
    await save("crear", data);
    await assert.rejects(
      save("restaurar", { ...gone, motivo: "Conflicto" }),
      /duplicate key/,
    );
    await grant(other, false);
    await login(b);
    await assert.rejects(list());
    await login(a);
    await grant(other, true);
    const suspend = (id: string) =>
      db.query("select api.suspender_usuario($1,'Fin de acceso')", [id]);
    await assert.rejects(suspend(admin));
    await suspend(other);
    await login(b);
    await assert.rejects(list());
    await db.exec("reset role");
    assert.equal(
      (await db.query("select * from privado.solicitudes")).rows.length,
      6,
    );
    assert.equal(
      (await db.query("select * from privado.auditoria where tabla='personas'"))
        .rows.length,
      6,
    );
  } finally {
    await db.close();
  }
});
