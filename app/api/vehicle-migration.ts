import type { DatabaseSync } from "node:sqlite";
import { clean } from "../model";
import { choices, type Item, type Fields } from "../business";

function identify(v: Fields): Fields {
  const label = String(v.name || "");
  const source = String(v.brand || label);
  const brand =
    choices.brand.find((b) => clean(source).includes(clean(b))) ||
    choices.brand.find((b) => clean(label).startsWith(clean(b))) ||
    (/F\s*-?100/i.test(label)
      ? "Ford"
      : /ECO\s*SPORT|RANGER|FOCUS/i.test(label)
        ? "Ford"
        : /SURAN|SAVEIRO|GOL/i.test(label)
          ? "Volkswagen"
          : undefined);
  if (!brand) return { model: label };
  const first = label.split(/\s+/)[0];
  const model =
    clean(first) === clean(brand) ? label.slice(first.length).trim() : label;
  return { brand, model };
}

export function migrateVehicles(db: DatabaseSync) {
  if (!db.prepare("SELECT 1 FROM records WHERE kind='fichas' LIMIT 1").get())
    return;
  const saved = db
    .prepare("SELECT body FROM records")
    .all()
    .map((x) => JSON.parse(String(x.body)) as Item);
  if (!saved.some((r) => r.kind === "fichas")) return;
  db.exec("BEGIN IMMEDIATE");
  try {
    if (
      !db
        .prepare("SELECT 1 FROM records WHERE kind=\u0027fichas\u0027 LIMIT 1")
        .get()
    ) {
      db.exec("COMMIT");
      return;
    }
    const cars = new Map(
      saved.filter((r) => r.kind === "vehiculos").map((r) => [r.id, r]),
    );
    const map = new Map<string, string>();
    for (const r of saved.filter((r) => r.kind === "fichas")) {
      const match = cars.get(String(r.v.car));
      if (match) {
        map.set(r.id, match.id);
        for (const key of ["plate", "opening"] as const)
          if (match.v[key] == null && r.v[key] != null) match.v[key] = r.v[key];
      } else {
        map.set(r.id, r.id);
        const { car, brand, body, yearText, ...rest } = r.v;
        const year = /^\d{4}$/.test(String(yearText))
          ? Number(yearText)
          : undefined;
        r.kind = "vehiculos";
        r.v = {
          ...rest,
          ...identify({ ...rest, brand }),
          state: "Fuera de stock",
          ...(year ? { year } : {}),
          ...(yearText ? { yearText } : {}),
          ...(body ? { historicalBody: body } : {}),
        };
      }
    }
    const upsert = db.prepare(
      "UPDATE records SET kind=?,body=?,rev=? WHERE id=?",
    );
    const drop = db.prepare("DELETE FROM records WHERE id=?");
    const history = db.prepare("INSERT INTO changes VALUES(?,?,?,?)");
    for (const r of saved) {
      const previous = String(
        db.prepare("SELECT body FROM records WHERE id=?").get(r.id)?.body,
      );
      if (r.kind === "fichas") {
        drop.run(r.id);
        history.run(
          r.id,
          new Date().toISOString(),
          previous,
          JSON.stringify({
            ...r,
            kind: "vehiculos",
            v: { ...r.v, mergedInto: map.get(r.id) },
          }),
        );
        continue;
      }
      if (r.kind === "vehiculos" && !r.v.model)
        Object.assign(r.v, identify(r.v));
      if (r.v.file) {
        const car = map.get(String(r.v.file));
        if (car && !r.v.car) r.v.car = car;
        delete r.v.file;
      }
      if (r.v.outFile) {
        const car = map.get(String(r.v.outFile));
        if (car) r.v.outCar = car;
        delete r.v.outFile;
      }
      if (r.kind === "mandatos" && !r.v.status) {
        r.v.status = "Por confirmar";
        if (r.v.date) {
          r.v.previousDate = r.v.date;
          delete r.v.date;
        }
        if (r.v.buyer) {
          r.v.previousBuyer = r.v.buyer;
          delete r.v.buyer;
        }
        r.issue = [
          r.issue,
          "Confirmar si el registro corresponde a un mandato de venta",
        ]
          .filter(Boolean)
          .join(" · ");
      }
      if (JSON.stringify(r) !== previous) {
        r.rev++;
        const body = JSON.stringify(r);
        upsert.run(r.kind, body, r.rev, r.id);
        history.run(r.id, new Date().toISOString(), previous, body);
      }
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
