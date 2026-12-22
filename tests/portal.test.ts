import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { NextRequest } from "next/server";
import { prototypeRecords } from "../app/prototype";
import { whatsapp } from "../app/whatsapp";
import { catalog } from "../src/modules/portal/application/catalog";

test("Catálogo y consultas del prototipo en una base aislada", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "yensen-portal-"));
  const dir = join(root, "YensenLocal");
  const previous = {
    LOCALAPPDATA: process.env.LOCALAPPDATA,
    VERCEL: process.env.VERCEL,
  };
  process.env.LOCALAPPDATA = root;
  delete process.env.VERCEL;
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(root, { recursive: true, force: true });
  });
  // El adaptador resuelve el directorio al importarse.
  const { GET, POST } = await import("../app/api/catalogo/route");
  assert.deepEqual(await GET().json(), []);
  mkdirSync(dir);
  writeFileSync(join(dir, "Acceso.txt"), "sintético");
  const db = new DatabaseSync(join(dir, "gestion.sqlite"));
  try {
    assert.equal(GET().status, 503);
    db.exec(
      "create table records(id text primary key,kind text,body text,rev integer); create table changes(id text,time text,previous text,current text)",
    );
    const row = prototypeRecords()[0];
    const save = (state: string) =>
      db
        .prepare("insert or replace into records values(?,?,?,?)")
        .run(
          row.id,
          row.kind,
          JSON.stringify({
            ...row,
            v: { ...row.v, state, plate: "privada", owner: "titular privado" },
          }),
          1,
        );
    save("Disponible");
    const response = GET();
    assert.match(response.headers.get("cache-control")!, /no-store/);
    const data = await response.json();
    assert.doesNotMatch(
      JSON.stringify(data),
      /privada|titular privado|opening|entryType/,
    );
    const [unit] = catalog.parse(data);
    assert.equal(unit.id, row.id);
    const clients = () =>
      db.prepare("select body from records where kind='clientes'").all();
    const submit = async () => {
      const body = JSON.stringify({
        name: "Prueba",
        phone: "1234567890",
        note: "Consulta",
        source: "Financiación web",
        car: unit.id,
      });
      return POST(
        new NextRequest("http://localhost/api/catalogo", {
          method: "POST",
          body,
          headers: {
            host: "localhost",
            "content-type": "application/json",
            "content-length": String(Buffer.byteLength(body)),
          },
        }),
      );
    };
    save("Reservado");
    assert.deepEqual(await GET().json(), []);
    assert.equal((await submit()).status, 409);
    assert.ok(whatsapp(unit).includes("Cronos"));
    assert.equal(clients().length, 0);
    save("Disponible");
    assert.equal(catalog.parse(await GET().json())[0].id, unit.id);
    assert.equal((await submit()).status, 200);
    assert.equal(clients().length, 1);
    assert.match(String(clients()[0].body), /Financiación web/);
  } finally {
    db.close();
  }
});
