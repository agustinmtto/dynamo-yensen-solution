import type { DatabaseSync } from "node:sqlite";
import { saleEconomics } from "../finance";
import type { Item } from "../business";

export function migrateSaleEconomics(db: DatabaseSync) {
  const candidates = db
    .prepare("SELECT body FROM records WHERE kind='ventas'")
    .all()
    .map((x) => JSON.parse(String(x.body)) as Item);
  if (!candidates.some((s) => s.v.ownRevenue == null)) return;
  db.exec("BEGIN IMMEDIATE");
  try {
    const all = db
      .prepare("SELECT body FROM records")
      .all()
      .map((x) => JSON.parse(String(x.body)) as Item);
    for (const sale of all.filter(
      (x) => x.kind === "ventas" && x.v.ownRevenue == null,
    )) {
      const e = saleEconomics(sale, all);
      if (e.revenue == null) continue;
      const v = {
        ...sale.v,
        entryType: e.isMandate ? "Mandato de venta" : "Propio",
        ownRevenue: e.revenue,
      };
      if (e.isMandate && e.mandate && e.commission != null)
        Object.assign(v, {
          mandateId: e.mandate.id,
          commissionType: e.mode,
          commissionValue: e.value,
          commissionAmount: e.commission,
          ownerAmount: e.owner,
        });
      const updated = { ...sale, v, rev: sale.rev + 1 };
      db.prepare("UPDATE records SET body=?,rev=? WHERE id=?").run(
        JSON.stringify(updated),
        updated.rev,
        sale.id,
      );
      db.prepare("INSERT INTO changes VALUES(?,?,?,?)").run(
        sale.id,
        new Date().toISOString(),
        JSON.stringify(sale),
        JSON.stringify(updated),
      );
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
