import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { migrate } from "./migrate";
import { attachmentId } from "../app/api/panel/attachment";
import { z } from "zod";
import { related, type Item } from "../app/business";

test("Gestión · varios roles, mandato, adjuntos recuperables e historial de retiro", async () => {
  const db = new PGlite(),
    user = crypto.randomUUID();
  try {
    await migrate(db, user);
    const login = `set role authenticated; set request.jwt.claim.sub='${user}'`;
    await db.exec(
      `select privado.alta_usuario('${user}','Usuario sintético');${login}`,
    );
    const rpc = async (name: string, values: unknown[]) =>
      (
        await db.query<{ v: { id: string; version: number } }>(
          `select api.${name}(${values.map((_, i) => "$" + (i + 1)).join(",")}) v`,
          values,
        )
      ).rows[0].v;
    const person = await rpc("guardar_persona", [
      "crear",
      crypto.randomUUID(),
      JSON.stringify({
        nombre: "Cliente y taller",
        tipo: "humana",
        roles: ["cliente", "taller", "titular"],
        documento_fiscal: "20123456789",
        telefono: "111",
        notas: "Inicial",
      }),
    ]);
    const edit = await rpc("editar_contacto", [
      crypto.randomUUID(),
      JSON.stringify({ ...person, note: "Cambio" }),
    ]);
    const panel = async () =>
      (
        await db.query<{ kind: string; id: string; v: Record<string, string> }>(
          `select row->>'kind' kind,row->>'id' id,row->'v' v from jsonb_array_elements(api.panel()->'rows') as items(row)`,
        )
      ).rows;
    const contacts = (await panel()).filter((x) => x.id === person.id);
    assert.deepEqual(contacts.map((x) => x.kind).sort(), [
      "clientes",
      "mecanicos",
    ]);
    for (const { v } of contacts) {
      assert.equal(v.phone, "111");
      assert.equal(v.tax, "20123456789");
      assert.equal(v.note, "Cambio");
    }
    const today = (
      await db.query<{ d: string }>(
        "select api.listar_stock('actual',0,'')->>'hoy' d",
      )
    ).rows[0].d;
    const unit = await rpc("operar_stock", [
      "ingresar",
      crypto.randomUUID(),
      JSON.stringify({
        tipo: "mandato",
        marca: "Ford",
        modelo: "Ka",
        patente: "ABC123",
        titular_id: person.id,
        fecha_ingreso: today,
        desde: today,
        hasta: today,
        precio_acordado: "100000",
        valor_comision: "2500",
        tipo_comision: "fija",
        referencia: "Contrato",
      }),
    ]);
    const id = (await panel()).find((x) => x.kind === "mandatos")!.id;
    const key = crypto.randomUUID(),
      pdf = crypto.randomUUID();
    const upload = {
      mandato_id: id,
      version: 1,
      version_titular: edit.version,
      telefono: "222",
      referencia: "Revisado",
      tamano_pdf: 300,
      pdf_id: pdf,
    };
    const save = (data: object, k = key) =>
      rpc("acuerdo_panel", [k, JSON.stringify(data)]);
    await assert.rejects(save(upload));
    assert.equal((await panel()).find((x) => x.id === id)?.v.phone, "111");
    await db.exec(
      `reset role;insert into storage.objects values('mandatos','${pdf}/${pdf}.pdf','{"mimetype":"application/pdf","size":"300"}','${user}');${login}`,
    );
    await assert.rejects(save({ ...upload, version_titular: 1 }));
    assert.deepEqual(await save(upload), await save(upload));
    await assert.rejects(save({ ...upload, referencia: "Distinta" }));
    const mandate = (await panel()).find((x) => x.id === id)!;
    assert.equal(mandate.v.phone, "222");
    assert.equal(mandate.v.agreement, "Revisado");
    await assert.rejects(
      save(
        { mandato_id: id, version: 2, precio_acordado: 1 },
        crypto.randomUUID(),
      ),
    );
    await save(
      { mandato_id: id, version: 2, referencia: null },
      crypto.randomUUID(),
    );
    assert.equal(
      (await panel()).find((x) => x.id === id)?.v.agreement ?? null,
      null,
    );
    const newHolder = await rpc("guardar_persona", [
      "crear", crypto.randomUUID(), JSON.stringify({
        nombre: "Segundo titular", tipo: "humana", roles: ["titular"], documento_fiscal: "20123456780",
      }),
    ]);
    const correction = {
      mandato_id: id, version: 3,
      condiciones: { titular_documento: "20123456780", precio_acordado: "120000", tipo_comision: "porcentual", valor_comision: "10" },
    };
    await assert.rejects(save({ ...correction, condiciones: { valor_comision: "101", tipo_comision: "porcentual" } }, crypto.randomUUID()), /mandato_comision/);
    await save(correction, crypto.randomUUID());
    const corrected = (await panel()).find((x) => x.id === id)!;
    assert.equal(corrected.v.holderId, newHolder.id);
    assert.equal(Number(corrected.v.agreedPrice), 120000);
    assert.equal(Number(corrected.v.commission), 10);
    await assert.rejects(save(correction, crypto.randomUUID()), /conflicto/);
    await rpc("operar_stock", [
      "retirar",
      crypto.randomUUID(),
      JSON.stringify({ ...unit, motivo: "Devolución al titular" }),
    ]);
    await assert.rejects(
      save(
        { mandato_id: id, version: 5, referencia: "Tardía" },
        crypto.randomUUID(),
      ),
    );
    const history = (
      await db.query<{ reason: string; author: string }>(
        "select h->>'reason' reason,h->>'author' author from jsonb_array_elements(api.historial_panel($1)) h where h->>'reason' is not null",
        [unit.id],
      )
    ).rows;
    assert.deepEqual(history, [
      { reason: "Devolución al titular", author: "Usuario sintético" },
    ]);
    await db.exec("reset role");
    assert.equal(
      (await db.query("select id from negocio.documentos_mandato")).rows.length,
      1,
    );
  } finally {
    await db.close();
  }
});

test("Adjuntos · la ruta depende de la solicitud, el propietario y el contenido", () => {
  const actor = crypto.randomUUID(),
    request = crypto.randomUUID();
  const pdf = Buffer.from("%PDF-1.4\na\n%%EOF");
  const id = z.uuid().parse(attachmentId(actor, request, pdf));
  assert.equal(attachmentId(actor, request, pdf), id);
  assert.notEqual(
    attachmentId(actor, request, Buffer.from("%PDF-1.4\nb\n%%EOF")),
    id,
  );
  assert.notEqual(attachmentId(actor, crypto.randomUUID(), pdf), id);
  assert.notEqual(attachmentId(crypto.randomUUID(), request, pdf), id);
});
test("PER-01 · el mismo ID de persona no cruza trabajos con ventas", () => {
  const item = (id: string, kind: string, v: Item["v"]): Item => ({
    id,
    kind,
    v,
    rev: 1,
    issue: "",
    suggest: "",
  });
  const client = item("1", "clientes", { name: "Una persona" }),
    shop = item("1", "mecanicos", { name: "Una persona" }),
    sale = item("2", "ventas", { client: "1" }),
    job = item("3", "trabajos", { shop: "1" });
  const rows = [client, shop, sale, job];
  assert.deepEqual(related(client, rows), [sale]);
  assert.deepEqual(related(shop, rows), [job]);
  assert.deepEqual(related(sale, rows), [client]);
  assert.deepEqual(related(job, rows), [shop]);
});
