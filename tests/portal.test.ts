import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { catalog } from "../src/modules/portal/application/catalog";

test("Portal · solo anuncios vigentes y fotos públicas, sin datos internos", async () => {
  const db = new PGlite();
  const admin = crypto.randomUUID();
  try {
    await db.exec(`create role authenticated;create role anon;create schema auth;create schema storage;
 create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text,metadata jsonb,owner_id text);
 alter table storage.objects enable row level security;
 grant usage on schema storage to anon,authenticated;
 grant select on storage.objects to anon,authenticated;
 create table auth.users(id uuid primary key,invited_at timestamptz,deleted_at timestamptz);
 create table auth.sessions(id uuid primary key,user_id uuid references auth.users);
 create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',auth.uid())$$;
 insert into auth.users(id) values ('${admin}');
 insert into auth.sessions select id,id from auth.users;`);
    for (const file of readdirSync("supabase/migrations").sort())
      await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
    const foto_id = crypto.randomUUID();
    await db.exec(`select privado.alta_usuario('${admin}','Responsable');
 insert into storage.objects values('anuncios','${foto_id}.webp','{"mimetype":"image/webp","size":"500"}','${admin}');
 set role authenticated;set request.jwt.claim.sub='${admin}'`);
    const run = async (
      accion: string,
      datos: object,
      rpc = "editar_publicacion",
    ) =>
      (
        await db.query<{ v: { id: string; version: number } }>(
          `select api.${rpc}($1,gen_random_uuid(),$2) v`,
          [accion, JSON.stringify(datos)],
        )
      ).rows[0].v;
    const list = async (n: number, photos = 0) => {
      await db.exec("set role anon");
      const raw = (await db.query<{ c: unknown }>("select api.catalogo() c"))
        .rows[0].c;
      const units = catalog.parse(raw);
      assert.equal(units.length, n);
      assert.doesNotMatch(
        JSON.stringify(raw),
        /ABC111|secreto|cost[o]|ingreso_id|titular|nota_interna/,
      );
      assert.equal(
        (await db.query("select * from storage.objects")).rows.length,
        photos,
      );
      await assert.rejects(db.query("select * from negocio.publicaciones"));
      await assert.rejects(db.query("select api.listar_publicaciones()"));
      await db.exec("set role authenticated");
      return units;
    };
    await list(0);
    const fecha = "2024-01-31";
    const stock = await run(
      "ingresar",
      {
        tipo: "propio",
        fecha_ingreso: fecha,
        marca: "Marca",
        modelo: "Auto",
        patente: "ABC111",
        nota_interna: "secreto",
        costo_ingreso: "300",
      },
      "operar_stock",
    );
    let unit = await run("disponible", stock, "operar_stock");
    const ingreso_id = stock.id;
    const a = await run("guardar", {
      ingreso_id,
      version: 0,
      descripcion: "Unidad publicada",
    });
    await list(0);
    let ad = await run("publicar", { ingreso_id, ...a });
    assert.equal((await list(1))[0].price, null);
    ad = await run("foto", { ingreso_id, ...ad, foto_id });
    assert.equal((await list(1, 1))[0].photo, "/api/catalogo/foto/" + foto_id);
    ad = await run("ocultar", {
      ingreso_id,
      ...ad,
      foto_id,
      motivo: "Revisión",
    });
    await list(1);
    ad = await run("restaurar", {
      ingreso_id,
      ...ad,
      foto_id,
      motivo: "Aprobada",
    });
    await list(1, 1);
    unit = await run("reservar", unit, "operar_stock");
    await list(0);
    unit = await run("liberar", unit, "operar_stock");
    await list(1, 1);
    await run(
      "venta",
      {
        ingreso_id,
        version: unit.version,
        nuevo_comprador: "Persona",
        precio_base: "250",
        cantidad_cuotas: 1,
        primer_vencimiento: fecha,
        fecha,
      },
      "operar_comercio",
    );
    await list(0);
    await db.exec("reset role");
    assert.equal(
      (
        await db.query<{ estado: string }>(
          "select estado from negocio.publicaciones",
        )
      ).rows[0].estado,
      "retirado",
    );
    assert.equal(
      (
        await db.query<{ n: number }>(
          "select count(*)::int n from information_schema.tables where table_type='BASE TABLE' and table_schema in ('negocio','privado')",
        )
      ).rows[0].n,
      29,
    );
  } finally {
    await db.close();
  }
});
