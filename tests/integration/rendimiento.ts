// Ejecutar con npx tsx tests/integration/rendimiento.ts. Sin red ni credenciales.
import { PGlite } from "@electric-sql/pglite";
import { cpus, totalmem } from "node:os";
import { migrate } from "../migrate";

async function measure() {
  const db = new PGlite(),
    actor = crypto.randomUUID();
  try {
    await migrate(db, actor);
    await db.exec(
      `select privado.alta_usuario('${actor}','Medición');set role authenticated;set request.jwt.claim.sub='${actor}'`,
    );
    let calls = 0;
    async function rpc(sql: string) {
      calls++;
      return (await db.query<{ v: unknown }>("select api." + sql + " v"))
        .rows[0].v;
    }
    const snapshot = async () => ({
      panel: await rpc("panel()"),
      files: await rpc("archivos_panel()"),
      accounts: await rpc("listar_caja()"),
    });
    console.log(
      process.version,
      cpus()[0].model,
      Math.round(totalmem() / 2 ** 30),
      "GiB",
    );
    for (const years of [1, 3]) {
      const first = years === 1 ? 0 : 120;
      await db.exec(
        `select api.operar_comercio('gasto',gen_random_uuid(),jsonb_build_object('fecha',date '2023-01-01'+i*3,'importe','100.01','concepto','Servicio '||i,'categoria','Local')) from generate_series(${first},${years * 120 - 1}) i`,
      );
      const person = await db.query<{ id: string }>(
        `select api.guardar_persona('crear',gen_random_uuid(),'{"nombre":"Prueba","tipo":"humana","roles":["cliente"]}')->>'id' id`,
      );
      let version = 1;
      const samples = async (name: string, fn: () => Promise<unknown>) => {
        const times: number[] = [];
        let bytes = 0;
        for (let i = 0; i < 22; i++) {
          calls = 0;
          const start = performance.now();
          bytes = Buffer.byteLength(JSON.stringify(await fn()));
          if (i >= 2) times.push(performance.now() - start);
        }
        times.sort((a, b) => a - b);
        console.log({
          years,
          name,
          calls,
          bytes,
          p50: times[9].toFixed(1),
          p95: times[18].toFixed(1),
        });
      };
      await samples("apertura", snapshot);
      for (const old of [true, false])
        await samples(old ? "guardar antes" : "guardar después", async () => {
          await rpc("panel()");
          await rpc("archivos_panel()");
          await rpc(
            `editar_contacto(gen_random_uuid(),'{"id":"${person.rows[0].id}","version":${version},"name":"Prueba ${version++}"}')`,
          );
          if (old)
            return [
              await rpc("panel()"),
              await rpc("archivos_panel()"),
              await snapshot(),
            ];
          return snapshot();
        });
    }
  } finally {
    await db.close();
  }
}
measure().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
