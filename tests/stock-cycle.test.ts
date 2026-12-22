import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { migrate } from "./migrate";
import { stock } from "../src/modules/inventory/application/contracts";

test("Stock · foto única, edición sin permiso de publicar y reingreso en esquema final", async () => {
  const db = new PGlite();
  const lead = crypto.randomUUID(),
    editor = crypto.randomUUID(),
    foto_id = crypto.randomUUID();
  try {
    await migrate(db, lead, editor);
    await db.exec(`select privado.alta_usuario('${lead}','Titular de prueba');
 do $$ declare u uuid:=privado.alta_usuario('${editor}','Editor de prueba');begin
 insert into privado.usuarios_permisos(usuario_id,permiso_id,otorgado_por)
 select u,id,u from privado.permisos where codigo in ('stock.ver','stock.editar');
 end $$;
 insert into storage.objects values('anuncios','${foto_id}.webp','{"mimetype":"image/webp","size":"530"}','${lead}');
 set role authenticated;set request.jwt.claim.sub='${lead}'`);
    type Change = { id: string; version: number };
    const run = async (
      data: object,
      action?: string,
      key = crypto.randomUUID(),
    ) =>
      (
        await db.query<{ v: Change }>(
          action
            ? "select api.operar_stock($3,$1,$2) v"
            : "select api.unidad_panel($1,$2) v",
          action
            ? [key, JSON.stringify(data), action]
            : [key, JSON.stringify(data)],
        )
      ).rows[0].v;
    const list = async (view = "actual") =>
      stock.parse(
        (
          await db.query<{ v: unknown }>("select api.listar_stock($1,0,'') v", [
            view,
          ])
        ).rows[0].v,
      );
    const photo = async (id: string) =>
      (
        await db.query<{ v: string | null }>(
          "select api.archivos_panel()->'fotos'->>$1::text v",
          [id],
        )
      ).rows[0].v;
    const count = async (id: string) =>
      (
        await db.query<{ n: number | null }>(
          "select (r->'v'->>'photoCount')::int n from jsonb_array_elements(api.panel()->'rows') r where r->>'id'=$1",
          [id],
        )
      ).rows[0].n;
    const data = {
      tipo: "propio",
      marca: "Ford",
      modelo: "Fiesta",
      patente: "ABC123",
      costo_ingreso: "25.21",
      foto_id,
      precio: "5000000",
      estado_panel: "En preparación",
      descripcion: "Primera foto",
    };
    const key = crypto.randomUUID();
    const draft = await run(data, undefined, key);
    assert.deepEqual(await run(data, undefined, key), draft);
    assert.equal(await count(draft.id), 1);
    assert.equal(await photo(draft.id), null);
    const draftAd = (
      await db.query<{ v: { id: string; version: number } }>(
        "select api.listar_publicaciones()->'filas'->0 v",
      )
    ).rows[0].v;
    const x = await run({
      ...draft,
      estado_panel: "Disponible",
      publicacion_id: draftAd.id,
      version_publicacion: draftAd.version,
    });
    assert.equal(await count(x.id), 1);
    assert.equal(await photo(x.id), foto_id);
    const publication = (
      await db.query<{ v: { id: string; version: number } }>(
        "select api.listar_publicaciones()->'filas'->0 v",
      )
    ).rows[0].v;
    assert.equal(publication.version, 3);
    await db.exec(`set request.jwt.claim.sub='${editor}'`);
    assert.equal(await count(x.id), null);
    const y = await run({ ...x, km: 230 });
    await assert.rejects(
      run({
        ...y,
        version_publicacion: publication.version,
        publicacion_id: publication.id,
        precio: "1",
        km: 0,
      }),
      /privilege|permission/i,
    );
    assert.equal((await list()).filas[0].km, 230);
    await db.exec(`set request.jwt.claim.sub='${lead}'`);
    const updated = await run({
      ...y,
      version_publicacion: publication.version,
      publicacion_id: publication.id,
      descripcion: "Nueva descripción",
    });
    const offer = (
      await db.query<{ v: { price: number; note: string } }>(
        "select api.catalogo()->0 v",
      )
    ).rows[0].v;
    assert.equal(offer.price, 5000000);
    assert.equal(offer.note, "Nueva descripción");
    const reserved = await run(updated, "reservar");
    await assert.rejects(run(updated, "reservar"), /conflicto/);
    assert.equal(await photo(x.id), null);
    assert.equal(await count(x.id), 1);
    const freed = await run(reserved, "liberar");
    assert.equal(await photo(x.id), foto_id);
    const { hoy, filas } = await list();
    await run({ ...freed, motivo: "Devolución al proveedor" }, "retirar");
    const next = await run(
      {
        vehiculo_id: filas[0].vehiculo_id,
        tipo: "propio",
        fecha_ingreso: hoy,
        costo_ingreso: "0",
      },
      "ingresar",
    );
    assert.notEqual(next.id, x.id);
    assert.equal((await list("historial")).filas[0].costo_ingreso, "25.21");
    assert.equal((await list()).filas[0].costo_ingreso, "0.00");
    assert.equal(await photo(next.id), null);
    assert.equal(await count(next.id), 0);
  } finally {
    await db.close();
  }
});
