// Solo para el stack local descartable después de los recorridos de navegador.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { localContainer, localUrl } from "../e2e/local";

async function drill() {
  assert.equal(localUrl, "http://127.0.0.1:55321");
  assert.equal(process.env.SUPABASE_URL, localUrl);
  assert.match(localContainer, /^supabase_db_Yensen_E2E_[a-f0-9]{7}$/);
  const nonce = randomUUID().replaceAll("-", "");
  const restored = "recuperacion_" + nonce;
  const dump = "/tmp/" + restored + ".dump";
  const docker = (...args: string[]) =>
    execFileSync("docker", ["exec", localContainer, ...args], {
      encoding: "utf8",
    }).trim();
  const query = (db: string, sql: string) =>
    docker(
      "psql",
      "-U",
      "postgres",
      "-d",
      db,
      "-XAt",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      sql,
    );
  const started = Date.now();
  docker("pg_dump", "-U", "postgres", "-Fc", "-f", dump, "postgres");
  docker("createdb", "-U", "supabase_admin", "-T", "template0", restored);
  try {
    docker(
      "pg_restore",
      "-U",
      "supabase_admin",
      "--exit-on-error",
      "-d",
      restored,
      dump,
    );
    const tables = query(
      "postgres",
      "select schemaname||'.'||tablename from pg_tables where schemaname in ('negocio','privado') order by 1",
    ).split(/\r?\n/);
    assert.equal(tables.length, 29);
    for (const table of tables) {
      assert.match(table, /^(negocio|privado)\.[a-z_]+$/);
      const counts =
        "select count(*),md5(coalesce(string_agg(to_jsonb(t)::text,'' order by id),'')) from " +
        table +
        " t";
      assert.equal(query(restored, counts), query("postgres", counts), table);
    }
    assert.equal(
      query(restored, "set role anon; select api.catalogo()"),
      query("postgres", "set role anon; select api.catalogo()"),
    );
    assert.equal(
      query(restored, "select count(*) from negocio.acreditaciones"),
      query("postgres", "select count(*) from negocio.acreditaciones"),
    );
    const objects = JSON.parse(
      query(
        restored,
        "select json_agg(json_build_object('bucket',bucket_id,'name',name)) from storage.objects where bucket_id in ('mandatos','anuncios')",
      ),
    ) as { bucket: string; name: string }[];
    assert.ok(
      objects.some((o) => o.bucket === "mandatos") &&
        objects.some((o) => o.bucket === "anuncios"),
    );
    const client = createClient(localUrl, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false },
    });
    const archive = [];
    for (const { bucket, name } of objects) {
      const { data, error } = await client.storage.from(bucket).download(name);
      assert.equal(error, null);
      assert.ok(data?.size);
      archive.push({
        key: bucket + "/" + name,
        bytes: Buffer.from(await data.arrayBuffer()),
        type: data.type,
      });
    }
    const target = "prueba-" + nonce;
    assert.equal(
      (await client.storage.createBucket(target, { public: false })).error,
      null,
    );
    const destination = client.storage.from(target);
    for (const file of archive) {
      assert.equal(
        (
          await destination.upload(file.key, file.bytes, {
            contentType: file.type,
          })
        ).error,
        null,
      );
      const { data, error } = await destination.download(file.key);
      assert.equal(error, null);
      assert.ok(data);
      assert.deepEqual(Buffer.from(await data.arrayBuffer()), file.bytes);
    }
    console.log(
      "Recuperación local verificada",
      tables.length,
      "tablas,",
      archive.length,
      "objetos en",
      Date.now() - started,
      "ms",
    );
  } finally {
    docker("dropdb", "-U", "supabase_admin", restored);
    docker("rm", "--", dump);
  }
}
drill().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
