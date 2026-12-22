import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import assert from "node:assert/strict";
import { balance, links, type Item } from "../../app/business";
import { migrateVehicles } from "../../app/api/vehicle-migration";
import { operationalItem, change, rows, stock } from "../../app/api/storage";
const source = new DatabaseSync(
  join(process.env.LOCALAPPDATA!, "YensenLocal", "archivo", "importacion-excel", "gestion.sqlite"),
  { readOnly: true },
);
const db = new DatabaseSync(":memory:");
db.exec(
  "create table records(id text primary key,kind text,body text,rev integer); create table changes(id text,time text,previous text,current text)",
);
for (const item of source.prepare("select body from original").all()) {
  const r: Item = JSON.parse(String(item.body));
  db.prepare("insert into records values(?,?,?,?)").run(
    r.id,
    r.kind,
    String(item.body),
    r.rev,
  );
}
source.close();
migrateVehicles(db);
const list = rows(db);
assert.equal(list.length, 508);
assert.equal(list.filter((r) => r.kind === "trabajos" && r.v.car).length, 59);
assert.equal(stock(db).length, 23);
let total = 0;
const errors: string[] = [];
for (const r of list) {
  for (const [f, kind] of Object.entries(links))
    if (r.v[f]) assert.ok(list.some((x) => x.id === r.v[f] && x.kind === kind));
  if (r.v.reported != null && r.kind !== "controles") {
    if (r.kind !== "vehiculos" || r.v.reported != null)
      assert.equal(balance(r, list), r.v.reported, r.id);
    total++;
  }
  if (r.kind === "controles") continue;
  const res = change(db, operationalItem(r));
  if (!res.ok) {
    errors.push(r.id);
    if (db.isTransaction) db.exec("rollback");
  }
}
console.log("balances", total, "rows", list.length, "errors", errors);
assert.equal(errors.length, 0);
const updated = rows(db);
for (const r of list) assert.equal(balance(r, list), balance(r, updated), r.id);
db.close();
