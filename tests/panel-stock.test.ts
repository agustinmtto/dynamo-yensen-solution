import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { migrate } from "./migrate";

test("Gestión · persistencia cruzada de stock, publicación y titular", async (t) => {
  const db = new PGlite();
  const actor = crypto.randomUUID();
  try {
    await migrate(db, actor);
    await db.exec(
      `select privado.alta_usuario('${actor}','Operador'); set role authenticated;set request.jwt.claim.sub='${actor}'`,
    );
    type RecordId = { id: string; version: number };
    const rpc = async (
      datos: object,
      key = crypto.randomUUID(),
      action?: string,
      fn = "operar_stock",
    ) =>
      (
        await db.query<{ r: RecordId }>(
          action
            ? `select api.${fn}($3,$1,$2) r`
            : "select api.unidad_panel($1,$2) r",
          action
            ? [key, JSON.stringify(datos), action]
            : [key, JSON.stringify(datos)],
        )
      ).rows[0].r;
    const rows = async () =>
      (
        await db.query<{
          items: { id: string; kind: string; v: Record<string, unknown> }[];
        }>("select api.panel()->'rows' items")
      ).rows[0].items;
    const car = {
      marca: "Ford",
      modelo: "Fiesta",
      tipo: "propio",
      estado_panel: "En preparación",
      km: 100,
    };
    const create = async (patente: string, extra: object = {}) =>
      rpc(
        {
          ...car,
          patente,
          costo_ingreso: "123456",
          fecha_ingreso: "2024-01-01",
          ...extra,
        },
        undefined,
        "ingresar",
      );
    await t.test(
      "INV-01 · edición parcial en ambos sentidos y borrado explícito",
      async () => {
        const x = await create("FBC965", {
          chasis: "TEST1234567891234",
          version_modelo: "TEST LX",
          color: "Rojo",
          nota_interna: "OK",
        });
        const patch = { ...car, ...x, marca: "Otra", km: 220 };
        const y = await rpc(patch);
        const read = async () =>
          (
            await db.query<{ v: Record<string, unknown> }>(
              `select f v from jsonb_array_elements(api.listar_stock('actual',0,'FBC965')->'filas') f`,
            )
          ).rows[0].v;
        assert.equal((await read()).chasis, "TEST1234567891234");
        assert.equal((await read()).version_modelo, "TEST LX");
        assert.equal((await read()).color, "Rojo");
        assert.equal((await read()).nota_interna, "OK");
        assert.equal((await read()).km, 220);
        assert.equal((await read()).marca, "Otra");
        await assert.rejects(rpc(patch), /conflicto/);
        await rpc({ ...y, color: null, km: 0 }, undefined, "editar");
        const view = (await rows()).find((r) => r.id === x.id)!.v;
        assert.equal(view.color, undefined);
        assert.equal(view.km, 0);
        assert.equal(view.chassis, "TEST1234567891234");
        assert.equal(view.modelVersion, "TEST LX");
      },
    );
    await t.test(
      "INV-02 · costo inmutable, cero distinto de vacío",
      async () => {
        const x = await create("ABC202");
        await assert.rejects(
          rpc({ ...car, ...x, costo_ingreso: "233445" }),
          /costo/,
        );
        const z = await rpc({ ...car, patente: "ABC203", costo_ingreso: "0" });
        assert.equal((await rows()).find((r) => r.id === z.id)?.v.opening, 0);
        await assert.rejects(
          rpc({ ...car, ...z, costo_ingreso: null }),
          /costo/,
        );
      },
    );
    const mandate = {
      ...car,
      tipo: "mandato",
      mandato: {
        name: "Titular",
        phone: "111111",
        tax: "20123456789",
        agreement: "Referencia",
      },
      desde: "2024-01-01",
      hasta: "2099-01-01",
      precio_acordado: "1000000",
      tipo_comision: "porcentual",
      valor_comision: "12",
    };
    await t.test("INV-03 · sin conversión implícita", async () => {
      const x = await create("ABC303");
      await assert.rejects(rpc({ ...mandate, ...x }), /tipo/);
      assert.equal(
        (await rows()).find((r) => r.id === x.id)?.v.entryType,
        "Propio",
      );
    });
    await t.test(
      "PUB-01 · ficha vieja, precio actual, cambio en conflicto y a consultar",
      async () => {
        const x = await rpc({ ...car, patente: "ABC404", precio: "5000000" });
        const ad = async () =>
          (
            await db.query<{ v: RecordId & { descripcion: string } }>(
              "select f v from jsonb_array_elements(api.listar_publicaciones()->'filas') f where f->>'ingreso_id'=$1",
              [x.id],
            )
          ).rows[0].v;
        const original = await ad();
        await rpc(
          {
            id: original.id,
            ingreso_id: x.id,
            version: 1,
            descripcion: "Reciente",
            precio_ars: "6200000",
          },
          undefined,
          "guardar",
          "editar_publicacion",
        );
        const stale = { ...car, ...x, km: 500, precio: "5000000" };
        await assert.rejects(rpc(stale), /publicacion/);
        await assert.rejects(
          rpc({
            ...stale,
            version_publicacion: 1,
            publicacion_id: original.id,
          }),
          /publicacion/,
        );
        const y = await rpc({ ...x, km: 500 });
        const v = (await rows()).find((r) => r.id === x.id)!.v;
        assert.equal(v.price, 6200000);
        assert.equal(v.km, 500);
        assert.equal(v.adRev, 2);
        await rpc({
          ...y,
          version_publicacion: v.adRev,
          publicacion_id: v.adId,
          precio: null,
        });
        assert.equal(
          (await rows()).find((r) => r.id === x.id)?.v.price,
          undefined,
        );
        assert.equal((await ad()).descripcion, "Reciente");
      },
    );
    await t.test(
      "PUB-02 · repetir sin crear versiones y rechazar cambio de carga",
      async () => {
        const key = crypto.randomUUID(),
          payload = { ...car, patente: "ABC505", precio: "5000000" };
        const x = await rpc(payload, key);
        assert.deepEqual(await rpc(payload, key), x);
        await assert.rejects(
          rpc({ ...payload, precio: "1" }, key),
          /conflicto/,
        );
        assert.equal((await rows()).find((r) => r.id === x.id)?.v.adRev, 1);
      },
    );
    await t.test(
      "MAN-01 · mismo documento, titular y referencia. Reversión por discrepancia",
      async () => {
        const x = await rpc({ ...mandate, patente: "ABC606" });
        const lookup = async (id: string) =>
          (await rows()).find((r) => r.kind === "mandatos" && r.v.car === id)!
            .v;
        const data = await lookup(x.id);
        assert.equal(data.tax, mandate.mandato.tax);
        assert.equal(data.agreement, "Referencia");
        assert.ok(data.holderId);
        const y = await rpc({ ...mandate, patente: "ABC607" });
        assert.equal((await lookup(y.id)).holderId, data.holderId);
        await assert.rejects(
          rpc({
            ...mandate,
            patente: "ABC608",
            mandato: { ...mandate.mandato, name: "Otra" },
          }),
        );
        assert.equal(
          (await rows()).some((r) => r.v.plate === "ABC608"),
          false,
        );
      },
    );
  } finally {
    await db.close();
  }
});
