import type { DatabaseSync } from "node:sqlite";
import { rows, reply, images } from "./storage";

export function toggleReservation(
  db: DatabaseSync,
  input: { id?: string; rev?: number },
) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const old = rows(db, "vehiculos").find((x) => x.id === input.id);
    if (!old || old.rev !== input.rev)
      throw Error("Actualizá el vehículo antes de continuar.");
    if (
      !["Disponible", "En preparación", "Reservado"].includes(
        String(old.v.state),
      )
    )
      throw Error("Esta unidad no se puede reservar.");
    const v = { ...old.v };
    if (v.state === "Reservado") {
      v.state =
        v.reservedFrom === "En preparación" || !images(old).photo
          ? "En preparación"
          : "Disponible";
      delete v.reservedFrom;
    } else {
      v.reservedFrom = v.state;
      v.state = "Reservado";
    }
    const row = { ...old, rev: old.rev + 1, v };
    const body = JSON.stringify(row);
    db.prepare("UPDATE records SET body=?,rev=? WHERE id=?").run(
      body,
      row.rev,
      row.id,
    );
    db.prepare("INSERT INTO changes VALUES(?,?,?,?)").run(
      row.id,
      new Date().toISOString(),
      JSON.stringify(old),
      body,
    );
    db.exec("COMMIT");
    return reply({ row });
  } catch (e) {
    db.exec("ROLLBACK");
    return reply(
      {
        error:
          e instanceof Error ? e.message : "No se pudo cambiar la reserva.",
      },
      409,
    );
  }
}
