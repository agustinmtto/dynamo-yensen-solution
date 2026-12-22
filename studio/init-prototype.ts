import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { links, requiredFields } from "../app/business";
import { prototypeRecords } from "../app/prototype";

const local = process.env.LOCALAPPDATA;
if (!local) throw new Error("LOCALAPPDATA no está definido.");

const dir = join(local, "YensenLocal");
const path = join(dir, "gestion.sqlite");
const existed = existsSync(path);
if (existed && !process.argv.includes("--reset")) {
  throw new Error(
    "La base ya existe. Usá --reset únicamente para reiniciar la demostración.",
  );
}

const records = prototypeRecords();
for (const row of records) {
  for (const key of requiredFields(row.kind, row.v)) {
    if (row.v[key] == null || row.v[key] === "") {
      throw new Error(`Falta ${key} en ${row.id}`);
    }
  }
  for (const [key, kind] of Object.entries(links)) {
    if (
      row.v[key] &&
      !records.some((r) => r.id === row.v[key] && r.kind === kind)
    ) {
      throw new Error(`Vínculo inválido: ${row.id}.${key}`);
    }
  }
}

mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(path);
try {
  db.exec("PRAGMA busy_timeout=3000");
  if (existed) {
    const archive = join(dir, "archivo");
    mkdirSync(archive, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const backup = join(archive, `Antes de limpiar ${stamp}.sqlite`);
    db.prepare("VACUUM INTO ?").run(backup);
    console.log(`Respaldo: ${backup}`);
  }

  db.exec("BEGIN IMMEDIATE");
  db.exec(`
    CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, kind TEXT NOT NULL, body TEXT NOT NULL, rev INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS changes (id TEXT, time TEXT, previous TEXT, current TEXT);
    DELETE FROM changes;
    DELETE FROM records;
    DROP TABLE IF EXISTS original;
    DROP TABLE IF EXISTS sheets;
    DROP TABLE IF EXISTS sources;
  `);
  const insert = db.prepare(
    "INSERT INTO records(id, kind, body, rev) VALUES (?, ?, ?, ?)",
  );
  for (const row of records) {
    insert.run(row.id, row.kind, JSON.stringify(row), row.rev);
  }
  db.exec("COMMIT");
  db.exec("PRAGMA wal_checkpoint(TRUNCATE); VACUUM");
  if (db.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok") {
    throw new Error("La comprobación de integridad de SQLite falló.");
  }
} catch (error) {
  if (db.isTransaction) db.exec("ROLLBACK");
  throw error;
} finally {
  db.close();
}

const keyPath = join(dir, "Acceso.txt");
if (!existsSync(keyPath))
  writeFileSync(keyPath, randomBytes(18).toString("base64url"), { flag: "wx" });
console.log(
  `Prototipo inicializado con ${records.length} registros ficticios.`,
);
